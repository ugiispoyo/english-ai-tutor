import { LANGUAGE_CONFIG } from './language.config.js';

import type { LanguageDetectionResult } from './language.types.js';

export type EnglishEligibilityReason =
  'STANDARD' | 'STRONG_SHORT_SENTENCE' | 'NOT_ENGLISH' | 'LOW_CONFIDENCE' | 'INSUFFICIENT_EVIDENCE';

export interface EnglishEligibilityDecision {
  eligible: boolean;

  reason: EnglishEligibilityReason;
}

export const ENGLISH_ELIGIBILITY_CONFIG = {
  MIN_STANDARD_EVIDENCE: LANGUAGE_CONFIG.MIN_REPAIR_EVIDENCE,

  MIN_SHORT_TOKENS: 4,

  MIN_SHORT_EVIDENCE: 2,

  MIN_SHORT_CONFIDENCE: 0.95,

  MIN_SHORT_ENGLISH_SCORE: 10,

  MAX_SHORT_INDONESIAN_SCORE: 0,
} as const;

function hasStrongEnglishPattern(detection: LanguageDetectionResult): boolean {
  return detection.evidence.some(
    (evidence) =>
      evidence.language === 'en' &&
      evidence.source === 'pattern' &&
      evidence.weight >= LANGUAGE_CONFIG.PATTERN_WEIGHT,
  );
}

function hasStrongShortEvidence(detection: LanguageDetectionResult): boolean {
  const config = ENGLISH_ELIGIBILITY_CONFIG;

  return (
    detection.tokenCount >= config.MIN_SHORT_TOKENS &&
    detection.informativeTokenCount >= config.MIN_SHORT_EVIDENCE &&
    detection.confidence >= config.MIN_SHORT_CONFIDENCE &&
    detection.scores.en >= config.MIN_SHORT_ENGLISH_SCORE &&
    detection.scores.id <= config.MAX_SHORT_INDONESIAN_SCORE &&
    hasStrongEnglishPattern(detection)
  );
}

export function evaluateEnglishEligibility(
  detection: LanguageDetectionResult,
): EnglishEligibilityDecision {
  if (detection.language !== 'en') {
    return {
      eligible: false,
      reason: 'NOT_ENGLISH',
    };
  }

  if (detection.confidenceLevel !== 'high') {
    return {
      eligible: false,
      reason: 'LOW_CONFIDENCE',
    };
  }

  if (detection.informativeTokenCount >= ENGLISH_ELIGIBILITY_CONFIG.MIN_STANDARD_EVIDENCE) {
    return {
      eligible: true,
      reason: 'STANDARD',
    };
  }

  if (hasStrongShortEvidence(detection)) {
    return {
      eligible: true,
      reason: 'STRONG_SHORT_SENTENCE',
    };
  }

  return {
    eligible: false,
    reason: 'INSUFFICIENT_EVIDENCE',
  };
}

export function isEnglishEligible(detection: LanguageDetectionResult): boolean {
  return evaluateEnglishEligibility(detection).eligible;
}
