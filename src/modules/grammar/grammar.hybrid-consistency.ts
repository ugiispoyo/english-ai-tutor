import { GRAMMAR_CONFIG } from './grammar.config.js';

import { grammarDetectorV11 } from './grammar.detector.js';

import { filterGrammarContext } from './grammar.context.js';

import { buildDeterministicCorrection } from './grammar.enforcement.js';

import {
  normalizeCorrectionText as normalize,
  validateCorrectionConsistency,
} from './grammar.correction-consistency.js';

import type { CompactResponse } from '../conversation/conversation.compact.schema.js';

import type { ConversationMode } from '../conversation/conversation.types.js';

import type { ContextualGrammarResult } from './grammar.context.js';

import type { GrammarEvidence } from './grammar.types.js';

// ==========================================
// 1. TYPES
// ==========================================

type Edit = CompactResponse['edits'][number];

interface PositionedEdit {
  start: number;

  end: number;

  edit: Edit;
}

export interface EvidenceCoverage {
  ruleId: string;

  startIndex: number;

  status: 'matched' | 'untouched' | 'changed' | 'unverified';
}

export interface HybridAnalysis {
  agreement: 'exact_local' | 'different_local' | 'no_local';

  replay: 'verified' | 'unverified';

  coverage: EvidenceCoverage[];

  remainingStrongRules: string[];

  partial: boolean;
}

export interface HybridResult {
  data: CompactResponse;

  status: 'unchanged' | 'consistent' | 'reconciled' | 'review';

  analysis: HybridAnalysis | null;

  warnings: string[];
}

// ==========================================
// 2. WORD BOUNDARY VALIDATION
// ==========================================

function isWord(char: string): boolean {
  return /[\p{L}\p{N}_]/u.test(char);
}

// ==========================================
// 3. ORIGINAL EDIT ALIGNMENT
// ==========================================

// All edit positions refer to the immutable
// original sentence.
//
// Never calculate positions based on text
// already modified by another edit.

function positionEdits(
  original: string,

  edits: Edit[],

  fix: string,
): PositionedEdit[] | null {
  if (!edits.length) {
    return null;
  }

  const positioned: PositionedEdit[] = [];

  for (const edit of edits) {
    const { from, to } = edit;

    if (!from.trim() || !to.trim() || normalize(from) === normalize(to)) {
      return null;
    }

    const start = original.indexOf(from);

    const end = start + from.length;

    // Reject unknown, repeated, or partial-word
    // matches because compact edits have no offsets.

    if (
      start < 0 ||
      original.indexOf(from, start + 1) >= 0 ||
      (isWord(from[0]) && isWord(original[start - 1] ?? '')) ||
      (isWord(from[from.length - 1]) && isWord(original[end] ?? ''))
    ) {
      return null;
    }

    positioned.push({
      start,

      end,

      edit,
    });
  }

  positioned.sort((a, b) => a.start - b.start);

  // Overlapping edits cannot be independently
  // verified.

  const overlapping = positioned.some((item, i) => i > 0 && item.start < positioned[i - 1].end);

  if (overlapping) {
    return null;
  }

  // Apply from right to left to preserve
  // original character positions.

  let output = original;

  for (const item of [...positioned].reverse()) {
    output = output.slice(0, item.start) + item.edit.to + output.slice(item.end);
  }

  if (normalize(output) !== normalize(fix)) {
    return null;
  }

  return positioned;
}

// ==========================================
// 4. STRONG EVIDENCE SELECTION
// ==========================================

function strongEvidence(context: ContextualGrammarResult): GrammarEvidence[] {
  return context.detection.errors.filter(
    (e) => Number.isFinite(e.confidence) && e.confidence >= GRAMMAR_CONFIG.MIN_RULE_CONFIDENCE,
  );
}

// ==========================================
// 5. EVIDENCE SPAN VALIDATION
// ==========================================

function validSpan(
  original: string,

  e: GrammarEvidence,
): boolean {
  return (
    Number.isInteger(e.startIndex) &&
    Number.isInteger(e.endIndex) &&
    e.startIndex >= 0 &&
    e.endIndex > e.startIndex &&
    e.endIndex <= original.length &&
    original.slice(
      e.startIndex,

      e.endIndex,
    ) === e.original &&
    e.original !== e.replacement
  );
}

function overlaps(
  e: GrammarEvidence,

  item: PositionedEdit,
): boolean {
  return e.startIndex < item.end && e.endIndex > item.start;
}

// ==========================================
// 6. EVIDENCE COVERAGE VALIDATION
// ==========================================

function coverageFor(
  original: string,

  errors: GrammarEvidence[],

  positioned: PositionedEdit[] | null,
): EvidenceCoverage[] {
  return errors.map((e) => {
    const base = {
      ruleId: e.ruleId,

      startIndex: e.startIndex,
    };

    if (!positioned || !validSpan(original, e)) {
      return {
        ...base,

        status: 'unverified',
      };
    }

    const touching = positioned.filter((item) => overlaps(e, item));

    // The model never edited this evidence span.

    if (!touching.length) {
      return {
        ...base,

        status: 'untouched',
      };
    }

    if (touching.length !== 1) {
      return {
        ...base,

        status: 'changed',
      };
    }

    const item = touching[0];

    // A model edit may cover multiple local
    // grammar errors at once.

    const group = errors
      .filter((other) => overlaps(other, item))
      .sort((a, b) => a.startIndex - b.startIndex);

    const invalidCoverage = group.some(
      (other, i) =>
        !validSpan(original, other) ||
        other.startIndex < item.start ||
        other.endIndex > item.end ||
        (i > 0 && other.startIndex < group[i - 1].endIndex),
    );

    if (invalidCoverage) {
      return {
        ...base,

        status: 'changed',
      };
    }

    // Reconstruct the model edit using local
    // evidence inside the same original span.

    let expected = item.edit.from;

    for (const other of [...group].reverse()) {
      expected =
        expected.slice(
          0,

          other.startIndex - item.start,
        ) +
        other.replacement +
        expected.slice(other.endIndex - item.start);
    }

    return {
      ...base,

      status: normalize(expected) === normalize(item.edit.to) ? 'matched' : 'changed',
    };
  });
}

// ==========================================
// 7. HYBRID CORRECTION ANALYSIS
// ==========================================

export function analyzeHybridCorrection(
  data: CompactResponse,

  context: ContextualGrammarResult,
): HybridAnalysis {
  const { original, suggestedSentence } = context.detection;

  const fix = data.fix ?? '';

  const errors = strongEvidence(context);

  const positioned = positionEdits(
    original,

    data.edits,

    fix,
  );

  const coverage = coverageFor(
    original,

    errors,

    positioned,
  );

  // Recheck the corrected sentence locally.
  // Contextual exceptions remain active.

  const remaining = strongEvidence(
    filterGrammarContext(
      grammarDetectorV11.detect(
        fix,

        'en',
      ),
    ),
  );

  const remainingStrongRules = [...new Set(remaining.map((e) => e.ruleId))];

  return {
    agreement: !suggestedSentence
      ? 'no_local'
      : normalize(suggestedSentence) === normalize(fix)
        ? 'exact_local'
        : 'different_local',

    replay: positioned ? 'verified' : 'unverified',

    coverage,

    remainingStrongRules,

    partial:
      coverage.some((e) => e.status === 'matched') &&
      coverage.some((e) => e.status === 'untouched'),
  };
}

// ==========================================
// 8. HYBRID CORRECTION RESOLVER
// ==========================================

export function resolveHybridCorrection(
  data: CompactResponse,

  mode: ConversationMode,

  context?: ContextualGrammarResult,

  hasIdiomHints = false,
): HybridResult {
  const unchanged: HybridResult = {
    data,

    status: 'unchanged',

    analysis: null,

    warnings: [],
  };

  // Only evaluate existing English corrections.
  // False acceptance remains the responsibility
  // of the existing enforcement module.

  if (
    !context ||
    data.lang !== 'en' ||
    data.correct !== false ||
    !data.fix?.trim() ||
    context.detection.status === 'skipped' ||
    data.fix.length > GRAMMAR_CONFIG.MAX_INPUT_LENGTH
  ) {
    return unchanged;
  }

  const analysis = analyzeHybridCorrection(
    data,

    context,
  );

  const warnings: string[] = [];

  if (analysis.agreement === 'different_local') {
    warnings.push('Hybrid correction: different local suggestion');
  }

  if (analysis.replay === 'unverified') {
    warnings.push('Hybrid correction: edit replay unverified');
  }

  if (analysis.partial) {
    warnings.push('Hybrid correction: partial evidence coverage');
  }

  if (analysis.coverage.some((e) => e.status === 'untouched')) {
    warnings.push('Hybrid correction: untouched strong evidence');
  }

  if (analysis.coverage.some((e) => e.status === 'changed' || e.status === 'unverified')) {
    warnings.push('Hybrid correction: evidence coverage unverified');
  }

  if (analysis.remainingStrongRules.length > 0) {
    warnings.push(
      'Hybrid correction: remaining strong rules=' + analysis.remainingStrongRules.join(','),
    );
  }

  // ========================================
  // 9. SAFE EDIT RECONCILIATION
  // ========================================

  // Repair metadata ONLY when the model fix
  // already matches a trusted local correction.
  //
  // Never replace a different model sentence.
  // Never drop additional independent edits.
  // Never automatically reconcile idiom conflicts.

  if (
    analysis.replay === 'unverified' &&
    analysis.agreement === 'exact_local' &&
    !hasIdiomHints &&
    data.idioms.length === 0 &&
    analysis.remainingStrongRules.length === 0
  ) {
    // Existing GR017/GR024 safety policy.

    const local = buildDeterministicCorrection(context);

    if (local && normalize(local.fix) === normalize(data.fix)) {
      const why = local.evidence.explanation[mode === 'bilingual' ? 'id' : 'en'].trim();

      const repaired: CompactResponse = {
        ...data,

        why,

        edits: [local.edit],

        reply: 'Could you tell me more?',
      };

      // Existing correction validator must agree.

      if (
        why &&
        validateCorrectionConsistency(
          context.detection.original,

          repaired,
        ).status === 'consistent'
      ) {
        const after = analyzeHybridCorrection(
          repaired,

          context,
        );

        if (
          after.replay === 'verified' &&
          after.coverage.every((e) => e.status === 'matched') &&
          !after.remainingStrongRules.length
        ) {
          return {
            data: repaired,

            status: 'reconciled',

            analysis: after,

            warnings: [...warnings, `Hybrid correction reconciled: ${local.evidence.ruleId}`],
          };
        }
      }
    }
  }

  // ========================================
  // 10. INDEPENDENT ERROR PRESERVATION
  // ========================================

  // A review status is diagnostic only.
  //
  // Do not automatically replace a model fix
  // with suggestedSentence because this may
  // remove independent corrections.
  //
  // Existing downstream validators still run.

  return {
    data,

    status: warnings.length > 0 ? 'review' : 'consistent',

    analysis,

    warnings,
  };
}
