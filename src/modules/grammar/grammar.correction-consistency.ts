import { normalizeCorrectionText, resolveEditPositions } from './grammar.edit-position.js';

import type { CompactResponse } from '../conversation/conversation.compact.schema.js';

// ==========================================
// 1. BACKWARD COMPATIBILITY
// ==========================================

// Keep the existing export available
// for Grammar Context Protection,
// Hybrid Consistency and other modules.

export { normalizeCorrectionText } from './grammar.edit-position.js';

// ==========================================
// 2. TYPES
// ==========================================

export type CorrectionConsistencyStatus =
  'not_applicable' | 'consistent' | 'inconsistent' | 'unverified';

export interface CorrectionConsistencyResult {
  status: CorrectionConsistencyStatus;

  warnings: string[];
}

// ==========================================
// 3. CORRECTION CONSISTENCY VALIDATOR
// ==========================================

export function validateCorrectionConsistency(
  original: string,

  data: CompactResponse,
): CorrectionConsistencyResult {
  // ========================================
  // 3.1. APPLICABILITY
  // ========================================

  if (data.lang !== 'en' || data.correct !== false) {
    return {
      status: 'not_applicable',

      warnings: [],
    };
  }

  // ========================================
  // 3.2. NORMALIZE INPUT
  // ========================================

  const source = normalizeCorrectionText(original);

  const fix = normalizeCorrectionText(data.fix ?? '');

  // ========================================
  // 3.3. VALIDATE CORRECTED SENTENCE
  // ========================================

  if (!fix || source === fix) {
    return {
      status: 'inconsistent',

      warnings: ['Correction inconsistent: fix unchanged or empty'],
    };
  }

  // ========================================
  // 3.4. VALIDATE EFFECTIVE EDITS
  // ========================================

  const hasEffectiveEdits = data.edits.some(
    (edit) => normalizeCorrectionText(edit.from) !== normalizeCorrectionText(edit.to),
  );

  if (data.edits.length === 0 || !hasEffectiveEdits) {
    return {
      status: 'inconsistent',

      warnings: ['Correction inconsistent: no effective edits'],
    };
  }

  // ========================================
  // 3.5. POSITION-AWARE EDIT RESOLUTION
  // ========================================

  const result = resolveEditPositions(
    original,

    data.edits,

    data.fix ?? '',
  );

  // ========================================
  // 3.6. UNVERIFIED CORRECTION
  // ========================================

  if (result.status !== 'verified') {
    return {
      status: 'unverified',

      warnings: [`Correction unverified: position replay ${result.status}`],
    };
  }

  // ========================================
  // 3.7. VERIFIED CORRECTION
  // ========================================

  return {
    status: 'consistent',

    warnings: [],
  };
}
