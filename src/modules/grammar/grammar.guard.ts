import { GRAMMAR_CONFIG } from './grammar.config.js';

import type { CompactResponse } from '../conversation/conversation.compact.schema.js';

import type { GrammarDetectionResult } from './grammar.types.js';

export interface GrammarGuardResult {
  data: CompactResponse;

  status: 'unchanged' | 'protected' | 'conflict';

  warnings: string[];
}

function normalize(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?]+$/, '');
}

export class GrammarConsistencyGuard {
  apply(data: CompactResponse, detection?: GrammarDetectionResult): GrammarGuardResult {
    const unchanged: GrammarGuardResult = {
      data,
      status: 'unchanged',
      warnings: [],
    };

    if (!detection || data.lang !== 'en') {
      return unchanged;
    }

    // Strong local evidence conflicts with model acceptance.
    // Record the conflict without inventing a new correction.
    if (detection.status === 'incorrect' && data.correct === true) {
      const ruleIds = detection.errors
        .filter((error) => error.confidence >= GRAMMAR_CONFIG.MIN_RULE_CONFIDENCE)
        .map((error) => error.ruleId);

      return {
        data,

        status: 'conflict',

        warnings: [`Grammar conflict: local=incorrect, model=correct, rules=${ruleIds.join(',')}`],
      };
    }

    if (
      detection.status !== 'valid' ||
      detection.errors.length > 0 ||
      data.correct !== false ||
      data.edits.length !== 1 ||
      !data.fix
    ) {
      return unchanged;
    }

    const edit = data.edits[0];

    for (const protection of detection.protections) {
      if (
        !protection.coversEntireSentence ||
        protection.confidence < GRAMMAR_CONFIG.MIN_PROTECTION_CONFIDENCE
      ) {
        continue;
      }

      if (
        normalize(edit.from) !== normalize(protection.original) ||
        normalize(edit.to) !== normalize(protection.allowedAlternative)
      ) {
        continue;
      }

      const expectedFix =
        detection.original.slice(0, protection.startIndex) +
        protection.allowedAlternative +
        detection.original.slice(protection.endIndex);

      if (normalize(data.fix) !== normalize(expectedFix)) {
        continue;
      }

      return {
        data: {
          ...data,

          correct: true,

          fix: null,

          why: '',

          edits: [],

          // Use a neutral follow-up so an incorrect
          // grammar claim in the model reply is not retained.
          reply: 'Could you tell me more?',
        },

        status: 'protected',

        warnings: [`False correction prevented: ${protection.ruleId}`],
      };
    }

    return unchanged;
  }
}

export const grammarConsistencyGuard = new GrammarConsistencyGuard();
