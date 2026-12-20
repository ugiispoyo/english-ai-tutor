import { GRAMMAR_CONFIG } from './grammar.config.js';

import { compactResponseSchema } from '../conversation/conversation.compact.schema.js';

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

    if (!detection || detection.status === 'skipped' || data.lang !== 'en') {
      return unchanged;
    }

    // ==========================================
    // 1. STRONG EVIDENCE CONFLICT
    // ==========================================

    if (detection.status === 'incorrect' && data.correct === true) {
      const ruleIds = [
        ...new Set(
          detection.errors
            .filter((item) => item.confidence >= GRAMMAR_CONFIG.MIN_RULE_CONFIDENCE)
            .map((item) => item.ruleId),
        ),
      ];

      return {
        data,

        status: 'conflict',

        warnings: [
          'Grammar conflict: local=incorrect, ' + 'model=correct, ' + `rules=${ruleIds.join(',')}`,
        ],
      };
    }

    // ==========================================
    // 2. ADVISORY EVIDENCE
    // ==========================================

    // Advisory candidates must never force
    // grammar classification or correction.

    if (detection.status !== 'valid' || detection.errors.length > 0) {
      return unchanged;
    }

    // ==========================================
    // 3. FALSE CORRECTION PROTECTION
    // ==========================================

    if (data.correct !== false || data.edits.length !== 1 || !data.fix) {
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

      const originalSpan = detection.original.slice(protection.startIndex, protection.endIndex);

      if (originalSpan !== protection.original) {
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

      const repaired: CompactResponse = {
        ...data,

        correct: true,

        fix: null,

        why: '',

        edits: [],

        // Avoid retaining a reply that might
        // repeat the false grammatical claim.
        reply: 'Could you tell me more?',
      };

      const validation = compactResponseSchema.safeParse(repaired);

      if (!validation.success) {
        return unchanged;
      }

      return {
        data: validation.data,

        status: 'protected',

        warnings: [`False correction prevented: ${protection.ruleId}`],
      };
    }

    return unchanged;
  }
}

export const grammarConsistencyGuard = new GrammarConsistencyGuard();
