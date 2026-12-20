import { compactResponseSchema } from '../conversation/conversation.compact.schema.js';

import { LANGUAGE_CONFIG } from './language.config.js';

import { isEnglishEligible } from './language.eligibility.js';

import type { LanguageConsistencyResult, LanguageDetectionResult } from './language.types.js';

export interface LanguageConsistencyOptions {
  allowStrongShortEnglish?: boolean;
}

export class LanguageConsistencyValidator {
  validate(
    input: unknown,
    detection: LanguageDetectionResult,
    options: LanguageConsistencyOptions = {},
  ): LanguageConsistencyResult {
    if (!this.isRecord(input)) {
      return this.unchanged(input);
    }

    const actualLanguage = input.lang;

    if (actualLanguage !== 'en' && actualLanguage !== 'id' && actualLanguage !== 'mixed') {
      return this.unchanged(input);
    }

    // 1. Preserve existing confidence requirements.

    if (detection.language === 'unknown' || detection.confidenceLevel !== 'high') {
      return this.unchanged(input);
    }

    // 2. Evaluate language evidence.

    const hasStandardEvidence =
      detection.informativeTokenCount >= LANGUAGE_CONFIG.MIN_REPAIR_EVIDENCE;

    const hasStrongShortEnglish =
      options.allowStrongShortEnglish === true && isEnglishEligible(detection);

    if (!hasStandardEvidence && !hasStrongShortEnglish) {
      return this.unchanged(input);
    }

    // 3. Language agreement.

    if (detection.language === actualLanguage) {
      return {
        data: input,
        status: 'agreement',
        warnings: [],
      };
    }

    // 4. Language conflict.

    const warning = `Language conflict: local=${detection.language}, ` + `model=${actualLanguage}`;

    // 5. Repair recoverable English classification.

    if (
      detection.language === 'en' &&
      actualLanguage === 'id' &&
      typeof input.correct === 'boolean' &&
      detection.scores.id === 0
    ) {
      const repaired = {
        ...input,
        lang: 'en',
      };

      const validation = compactResponseSchema.safeParse(repaired);

      if (validation.success) {
        return {
          data: repaired,
          status: 'repaired',
          warnings: [warning, 'Language repaired: id -> en'],
        };
      }
    }

    // 6. Preserve unresolved conflicts.

    return {
      data: input,
      status: 'conflict',
      warnings: [warning],
    };
  }

  private unchanged(data: unknown): LanguageConsistencyResult {
    return {
      data,
      status: 'unchanged',
      warnings: [],
    };
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }
}

export const languageConsistencyValidator = new LanguageConsistencyValidator();
