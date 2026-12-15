import { performance } from 'node:perf_hooks';

import { LANGUAGE_CONFIG } from './language.config.js';

import {
  englishFunctionWords,
  englishVocabulary,
  indonesianFunctionWords,
  indonesianVocabulary,
  neutralVocabulary,
} from './language.lexicon.js';

import { languageNormalizer } from './language.normalizer.js';

import type {
  ConfidenceLevel,
  LanguageDetectionResult,
  LanguageEvidence,
  LanguageScores,
  SupportedLanguage,
} from './language.types.js';

const englishPatterns: RegExp[] = [
  /\b(?:i|you|we|they)\s+(?:am|are|have|do|did|will|can|would|need|want)\b/,
  /\b(?:he|she|it)\s+(?:is|was|has|does|will|can|have)\b/,
  /\b(?:what|where|why|when|how)\s+(?:is|are|do|does|did|can|should)\b/,
  /\b(?:there is|there are|there was|there were)\b/,
  /\b(?:did not|does not|do not|have not|has not)\b/,
  /\b(?:good morning|good afternoon|good evening|thank you)\b/,
];

const indonesianPatterns: RegExp[] = [
  /\b(?:saya|aku|kami|kita|gue)\s+(?:sedang|sudah|belum|mau|ingin|akan|lagi)\b/,
  /\b(?:apa|apakah)\s+(?:arti|maksud|beda|bedanya|perbedaan)\b/,
  /\b(?:kenapa|mengapa)\s+(?:harus|perlu|pakai|menggunakan)\b/,
  /\b(?:bagaimana|gimana)\s+cara\b/,
  /\b(?:bahasa inggrisnya|bahasa indonesianya)\b/,
  /\b(?:tolong terjemahkan|tolong jelaskan|terima kasih|selamat pagi)\b/,
];

const indonesianQuestionFrame =
  // eslint-disable-next-line max-len
  /^(?:apa (?:arti|maksud|beda|bedanya|perbedaan)|(?:kenapa|mengapa) harus|(?:bagaimana|gimana) cara|bahasa (?:inggrisnya|indonesianya)|tolong (?:terjemahkan|jelaskan)|terjemahkan)\b/;

const englishQuestionFrame =
  /^(?:what (?:does|is|are)|how (?:do|can|should) (?:i|we|you)|when should i)\b/;

const shortEnglish = new Set(['hello', 'hi', 'thanks', 'sorry', 'yes', 'no', 'goodbye']);

const shortIndonesian = new Set(['halo', 'hai', 'iya', 'tidak', 'maaf', 'makasih']);

interface Classification {
  language: SupportedLanguage;
  confidence: number;
}

export class LanguageDetector {
  detect(input: string): LanguageDetectionResult {
    const startedAt = performance.now();

    const normalized = languageNormalizer.normalize(input);

    const { tokens, text } = normalized;

    const evidence: LanguageEvidence[] = [];

    const scores: LanguageScores = {
      en: 0,
      id: 0,
    };

    const informativeTokens = new Set<string>();

    // Repeated words must not inflate confidence.
    for (const token of new Set(tokens)) {
      if (neutralVocabulary.has(token)) {
        continue;
      }

      const enFunction = englishFunctionWords.has(token);

      const idFunction = indonesianFunctionWords.has(token);

      const enVocabulary = englishVocabulary.has(token);

      const idVocabulary = indonesianVocabulary.has(token);

      const hasEnglishEvidence = enFunction || enVocabulary;

      const hasIndonesianEvidence = idFunction || idVocabulary;

      // Ignore shared lexical evidence.
      if (hasEnglishEvidence === hasIndonesianEvidence) {
        continue;
      }

      informativeTokens.add(token);

      const language = hasEnglishEvidence ? 'en' : 'id';

      const isFunctionWord = hasEnglishEvidence ? enFunction : idFunction;

      const weight = isFunctionWord
        ? LANGUAGE_CONFIG.FUNCTION_WORD_WEIGHT
        : LANGUAGE_CONFIG.VOCABULARY_WEIGHT;

      scores[language] += weight;

      evidence.push({
        language,
        source: isFunctionWord ? 'function_word' : 'vocabulary',
        value: token,
        weight,
      });
    }

    this.addPatternEvidence(text, 'en', englishPatterns, scores, evidence);

    this.addPatternEvidence(text, 'id', indonesianPatterns, scores, evidence);

    const classification = this.classify(text, tokens, scores);

    return {
      ...classification,

      confidenceLevel: this.getConfidenceLevel(classification.confidence),

      scores,
      evidence,

      tokenCount: tokens.length,

      informativeTokenCount: informativeTokens.size,

      processingTimeMs: Number((performance.now() - startedAt).toFixed(4)),
    };
  }

  private addPatternEvidence(
    text: string,
    language: 'en' | 'id',
    patterns: RegExp[],
    scores: LanguageScores,
    evidence: LanguageEvidence[],
  ): void {
    let matches = 0;

    for (const pattern of patterns) {
      const match = text.match(pattern);

      if (!match) {
        continue;
      }

      const weight = LANGUAGE_CONFIG.PATTERN_WEIGHT;

      scores[language] += weight;

      evidence.push({
        language,
        source: 'pattern',
        value: match[0],
        weight,
      });

      matches++;

      if (matches >= LANGUAGE_CONFIG.MAX_PATTERN_MATCHES) {
        break;
      }
    }
  }

  private classify(text: string, tokens: string[], scores: LanguageScores): Classification {
    if (tokens.length === 0) {
      return this.unknown();
    }

    if (tokens.length === 1) {
      if (shortEnglish.has(tokens[0])) {
        return {
          language: 'en',
          confidence: 0.7,
        };
      }

      if (shortIndonesian.has(tokens[0])) {
        return {
          language: 'id',
          confidence: 0.7,
        };
      }
    }

    const total = scores.en + scores.id;

    const strongest = Math.max(scores.en, scores.id);

    const weakest = Math.min(scores.en, scores.id);

    if (strongest < LANGUAGE_CONFIG.MIN_LANGUAGE_SCORE) {
      return this.unknown();
    }

    // Explicit Indonesian learning questions remain Indonesian
    // when English words are only the subject being discussed.
    if (indonesianQuestionFrame.test(text) && scores.id >= 6) {
      return {
        language: 'id',
        confidence: 0.9,
      };
    }

    // Treat simple English learning-question frames similarly.
    // Do not override a strongly Indonesian continuation.
    if (englishQuestionFrame.test(text) && scores.en >= 6 && scores.en >= scores.id) {
      return {
        language: 'en',
        confidence: 0.9,
      };
    }

    const minorityRatio = total > 0 ? weakest / total : 0;

    if (
      weakest >= LANGUAGE_CONFIG.MIN_MIXED_SCORE &&
      minorityRatio >= LANGUAGE_CONFIG.MIN_MIXED_RATIO
    ) {
      return {
        language: 'mixed',
        confidence: Number(Math.min(0.95, 0.6 + weakest / 40).toFixed(2)),
      };
    }

    const language = scores.en > scores.id ? 'en' : 'id';

    const dominance = strongest / total;

    const evidenceStrength = Math.min(1, strongest / 10);

    const confidence = Number((dominance * (0.5 + 0.5 * evidenceStrength)).toFixed(2));

    return {
      language,
      confidence,
    };
  }

  private unknown(): Classification {
    return {
      language: 'unknown',
      confidence: 0,
    };
  }

  private getConfidenceLevel(confidence: number): ConfidenceLevel {
    if (confidence >= LANGUAGE_CONFIG.HIGH_CONFIDENCE_THRESHOLD) {
      return 'high';
    }

    if (confidence >= LANGUAGE_CONFIG.MEDIUM_CONFIDENCE_THRESHOLD) {
      return 'medium';
    }

    return 'low';
  }
}

export const languageDetector = new LanguageDetector();
