import type { CompactResponse } from '../conversation/conversation.compact.schema.js';

export type CorrectionConsistencyStatus =
  'not_applicable' | 'consistent' | 'inconsistent' | 'unverified';

export interface CorrectionConsistencyResult {
  status: CorrectionConsistencyStatus;
  warnings: string[];
}

export function normalizeCorrectionText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

export function validateCorrectionConsistency(
  original: string,
  data: CompactResponse,
): CorrectionConsistencyResult {
  if (data.lang !== 'en' || data.correct !== false) {
    return {
      status: 'not_applicable',
      warnings: [],
    };
  }

  const source = normalizeCorrectionText(original);
  const fix = normalizeCorrectionText(data.fix ?? '');

  // 1. Corrected sentence must be different.

  if (!fix || source === fix) {
    return {
      status: 'inconsistent',
      warnings: ['Correction inconsistent: fix unchanged or empty'],
    };
  }

  // 2. At least one edit must change the text.

  if (
    data.edits.length === 0 ||
    data.edits.every(
      (edit) => normalizeCorrectionText(edit.from) === normalizeCorrectionText(edit.to),
    )
  ) {
    return {
      status: 'inconsistent',
      warnings: ['Correction inconsistent: no effective edits'],
    };
  }

  // 3. Attempt to reconstruct the corrected sentence.

  let reconstructed = source;

  for (const edit of data.edits) {
    const from = normalizeCorrectionText(edit.from);
    const to = normalizeCorrectionText(edit.to);

    const index = reconstructed.indexOf(from);

    if (!from || index < 0 || reconstructed.indexOf(from, index + 1) >= 0) {
      return {
        status: 'unverified',
        warnings: ['Correction unverified: edit span missing or repeated'],
      };
    }

    reconstructed = reconstructed.slice(0, index) + to + reconstructed.slice(index + from.length);
  }

  // 4. Compare the reconstruction with the model fix.

  if (normalizeCorrectionText(reconstructed) !== fix) {
    return {
      status: 'unverified',
      warnings: ['Correction unverified: edits do not reconstruct fix'],
    };
  }

  return {
    status: 'consistent',
    warnings: [],
  };
}
