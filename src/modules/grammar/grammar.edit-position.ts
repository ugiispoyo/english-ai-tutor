import { GRAMMAR_CONFIG } from './grammar.config.js';

import type { CompactResponse } from '../conversation/conversation.compact.schema.js';

type Edit = CompactResponse['edits'][number];

export interface PositionedEdit {
  start: number;

  end: number;

  edit: Edit;
}

export type PositionResult =
  | {
      status: 'verified';

      positions: PositionedEdit[];
    }
  | {
      status: 'unverified' | 'ambiguous' | 'limit';

      positions: null;
    };

// ==========================================
// 1. SAFETY LIMITS
// ==========================================

const MAX_EDITS = 32;

const MAX_CANDIDATES = 128;

const MAX_STATES = 4096;

// ==========================================
// 2. TEXT NORMALIZATION
// ==========================================

export function normalizeCorrectionText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

// ==========================================
// 3. WORD BOUNDARY
// ==========================================

function isWord(char: string): boolean {
  return /[\p{L}\p{N}_]/u.test(char);
}

// ==========================================
// 4. RECONSTRUCT CORRECTION
// ==========================================

export function reconstructCorrection(
  original: string,

  positions: readonly PositionedEdit[],
): string {
  let output = original;

  const ordered = [...positions].sort((a, b) => b.start - a.start);

  for (const item of ordered) {
    output = output.slice(0, item.start) + item.edit.to + output.slice(item.end);
  }

  return output;
}

// ==========================================
// 5. FIND CANDIDATE POSITIONS
// ==========================================

function candidates(
  original: string,

  edit: Edit,
): PositionedEdit[] {
  const found: PositionedEdit[] = [];

  let offset = 0;

  while (offset <= original.length) {
    const start = original.indexOf(edit.from, offset);

    if (start < 0) {
      break;
    }

    const end = start + edit.from.length;

    offset = start + 1;

    const firstCharacter = edit.from[0];

    const lastCharacter = edit.from[edit.from.length - 1];

    const previousCharacter = original[start - 1] ?? '';

    const nextCharacter = original[end] ?? '';

    // Prevent matching inside another word.

    if (
      (isWord(firstCharacter) && isWord(previousCharacter)) ||
      (isWord(lastCharacter) && isWord(nextCharacter))
    ) {
      continue;
    }

    found.push({
      start,

      end,

      edit,
    });

    if (found.length > MAX_CANDIDATES) {
      break;
    }
  }

  return found;
}

// ==========================================
// 6. RESOLVE EDIT POSITIONS
// ==========================================

export function resolveEditPositions(
  original: string,

  edits: readonly Edit[],

  fix: string,
): PositionResult {
  // ========================================
  // 6.1. INPUT SAFETY
  // ========================================

  if (
    original.length > GRAMMAR_CONFIG.MAX_INPUT_LENGTH ||
    fix.length > GRAMMAR_CONFIG.MAX_INPUT_LENGTH ||
    edits.length > MAX_EDITS
  ) {
    return {
      status: 'limit',

      positions: null,
    };
  }

  // ========================================
  // 6.2. VALIDATE EFFECTIVE EDITS
  // ========================================

  if (
    !edits.length ||
    edits.some(
      ({ from, to }) =>
        !from.trim() || !to.trim() || normalizeCorrectionText(from) === normalizeCorrectionText(to),
    )
  ) {
    return {
      status: 'unverified',

      positions: null,
    };
  }

  // ========================================
  // 6.3. GROUP IDENTICAL EDITS
  // ========================================

  const groups = new Map<
    string,
    {
      count: number;

      options: PositionedEdit[];
    }
  >();

  for (const edit of edits) {
    const key = JSON.stringify([edit.from, edit.to]);

    const group = groups.get(key);

    if (group) {
      group.count++;
    } else {
      groups.set(key, {
        count: 1,

        options: candidates(original, edit),
      });
    }
  }

  // Process the most restrictive edit
  // groups first.

  const ordered = [...groups.values()].sort((a, b) => a.options.length - b.options.length);

  // ========================================
  // 6.4. VALIDATE AVAILABLE POSITIONS
  // ========================================

  if (ordered.some((group) => group.options.length > MAX_CANDIDATES)) {
    return {
      status: 'limit',

      positions: null,
    };
  }

  if (ordered.some((group) => group.options.length < group.count)) {
    return {
      status: 'unverified',

      positions: null,
    };
  }

  // ========================================
  // 6.5. SEARCH STATE
  // ========================================

  const selected: PositionedEdit[] = [];

  const solutions: PositionedEdit[][] = [];

  let states = 0;

  let limit = false;

  const target = normalizeCorrectionText(fix);

  // ========================================
  // 6.6. BOUNDED POSITION SEARCH
  // ========================================

  function search(
    groupIndex: number,

    used: number,

    next: number,
  ): void {
    if (limit || solutions.length > 1) {
      return;
    }

    states++;

    if (states > MAX_STATES) {
      limit = true;

      return;
    }

    // All edit groups have been assigned.

    if (groupIndex === ordered.length) {
      const reconstructed = reconstructCorrection(original, selected);

      if (normalizeCorrectionText(reconstructed) === target) {
        solutions.push([...selected].sort((a, b) => a.start - b.start));
      }

      return;
    }

    const group = ordered[groupIndex];

    // Continue to the next group.

    if (used === group.count) {
      search(groupIndex + 1, 0, 0);

      return;
    }

    const needed = group.count - used;

    for (let i = next; i <= group.options.length - needed; i++) {
      if (limit || solutions.length > 1) {
        break;
      }

      const item = group.options[i];

      // Reject overlapping edit spans.

      const overlaps = selected.some((other) => item.start < other.end && item.end > other.start);

      if (overlaps) {
        continue;
      }

      selected.push(item);

      search(groupIndex, used + 1, i + 1);

      selected.pop();
    }
  }

  // ========================================
  // 6.7. EXECUTE SEARCH
  // ========================================

  search(0, 0, 0);

  // ========================================
  // 6.8. RESOLVE FINAL RESULT
  // ========================================

  if (limit) {
    return {
      status: 'limit',

      positions: null,
    };
  }

  if (solutions.length > 1) {
    return {
      status: 'ambiguous',

      positions: null,
    };
  }

  if (solutions.length === 0) {
    return {
      status: 'unverified',

      positions: null,
    };
  }

  return {
    status: 'verified',

    positions: solutions[0],
  };
}
