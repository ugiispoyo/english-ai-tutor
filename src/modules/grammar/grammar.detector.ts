import { performance } from 'node:perf_hooks';

import { GRAMMAR_CONFIG } from './grammar.config.js';

import { tokenizeGrammar } from './grammar.tokenizer.js';

import { collectGrammarEvidence, collectGrammarProtections } from './grammar.rules.js';

import { collectExpansionEvidence, filterLegacyAmbiguities } from './grammar.rules-v1.1.js';

import type { GrammarEngineVersion } from './grammar.version.js';

import type {
  GrammarDetectionResult,
  GrammarEvidence,
  GrammarProtection,
  GrammarStatus,
} from './grammar.types.js';

export class GrammarDetector {
  constructor(private readonly version: GrammarEngineVersion = 'V1') {}

  getVersion(): GrammarEngineVersion {
    return this.version;
  }

  detect(
    input: string,
    language: 'en' | 'id' | 'mixed' | 'unknown' = 'en',
  ): GrammarDetectionResult {
    const startedAt = performance.now();

    if (
      language !== 'en' ||
      input.trim().length === 0 ||
      input.length > GRAMMAR_CONFIG.MAX_INPUT_LENGTH
    ) {
      return this.emptyResult(
        input,

        'skipped',

        0,

        startedAt,
      );
    }

    const tokens = tokenizeGrammar(input);

    const containsQuotedExample =
      /["“”`]/.test(input) || /(?:^|\s)['‘][^'’]+['’](?=\s|[?.!,;:]|$)/.test(input);

    if (containsQuotedExample) {
      return this.emptyResult(
        input,

        'uncertain',

        tokens.length,

        startedAt,
      );
    }

    // ==========================================
    // 1. COLLECT BASELINE EVIDENCE
    // ==========================================

    const baselineEvidence = collectGrammarEvidence(tokens);

    // ==========================================
    // 2. VERSION-SPECIFIC EXPANSION
    // ==========================================

    const evidence =
      this.version === 'V1.1'
        ? [
            ...filterLegacyAmbiguities(
              baselineEvidence,

              tokens,
            ),

            ...collectExpansionEvidence(input),
          ]
        : baselineEvidence;

    // ==========================================
    // 3. RESOLVE OVERLAPPING EVIDENCE
    // ==========================================

    const errors = this.removeOverlappingEvidence(evidence);

    const protections = collectGrammarProtections(input);

    const strongErrors = errors.filter(
      (error) => error.confidence >= GRAMMAR_CONFIG.MIN_RULE_CONFIDENCE,
    );

    // ==========================================
    // 4. CLASSIFICATION
    // ==========================================

    const status = this.resolveStatus(
      errors,

      strongErrors,

      protections,
    );

    const isCorrect = status === 'incorrect' ? false : status === 'valid' ? true : null;

    // ==========================================
    // 5. CONFIDENCE
    // ==========================================

    const confidence =
      status === 'incorrect'
        ? Math.max(...strongErrors.map((item) => item.confidence))
        : status === 'valid'
          ? Math.max(...protections.map((item) => item.confidence))
          : Math.max(
              0,

              ...errors.map((item) => item.confidence),
            );

    // ==========================================
    // 6. GENERATE LOCAL SUGGESTION
    // ==========================================

    const suggestedSentence =
      status === 'incorrect'
        ? this.applyCorrections(
            input,

            strongErrors,
          )
        : null;

    // ==========================================
    // 7. RETURN RESULT
    // ==========================================

    return {
      original: input,

      status,

      confidence,

      isCorrect,

      errors,

      protections,

      suggestedSentence,

      tokenCount: tokens.length,

      processingTimeMs: this.elapsed(startedAt),
    };
  }

  private resolveStatus(
    errors: GrammarEvidence[],

    strongErrors: GrammarEvidence[],

    protections: GrammarProtection[],
  ): GrammarStatus {
    if (strongErrors.length > 0) {
      return 'incorrect';
    }

    if (
      errors.length === 0 &&
      protections.some(
        (item) =>
          item.coversEntireSentence && item.confidence >= GRAMMAR_CONFIG.MIN_PROTECTION_CONFIDENCE,
      )
    ) {
      return 'valid';
    }

    return 'uncertain';
  }

  private removeOverlappingEvidence(items: GrammarEvidence[]): GrammarEvidence[] {
    const sorted = [...items].sort(
      (a, b) => b.confidence - a.confidence || a.startIndex - b.startIndex,
    );

    const selected: GrammarEvidence[] = [];

    for (const item of sorted) {
      const overlaps = selected.some(
        (existing) => item.startIndex < existing.endIndex && item.endIndex > existing.startIndex,
      );

      if (!overlaps) {
        selected.push(item);
      }
    }

    return selected.sort((a, b) => a.startIndex - b.startIndex);
  }

  private applyCorrections(
    input: string,

    errors: GrammarEvidence[],
  ): string {
    let output = input;

    const sorted = [...errors].sort((a, b) => b.startIndex - a.startIndex);

    for (const error of sorted) {
      let endIndex = error.endIndex;

      if (error.replacement === '') {
        while (endIndex < output.length && /[ \t]/.test(output[endIndex])) {
          endIndex++;
        }
      }

      output = output.slice(0, error.startIndex) + error.replacement + output.slice(endIndex);
    }

    return output;
  }

  private emptyResult(
    input: string,

    status: GrammarStatus,

    tokenCount: number,

    startedAt: number,
  ): GrammarDetectionResult {
    return {
      original: input,

      status,

      confidence: 0,

      isCorrect: null,

      errors: [],

      protections: [],

      suggestedSentence: null,

      tokenCount,

      processingTimeMs: this.elapsed(startedAt),
    };
  }

  private elapsed(startedAt: number): number {
    return Number((performance.now() - startedAt).toFixed(4));
  }
}

// Preserve existing V1 behavior.
export const grammarDetector = new GrammarDetector('V1');

// Explicit expansion version for local testing.
export const grammarDetectorV11 = new GrammarDetector('V1.1');
