import { GRAMMAR_CONFIG } from './grammar.config.js';

import { grammarDetectorV11 } from './grammar.detector.js';

import { filterGrammarContext } from './grammar.context.js';

import { buildDeterministicCorrection } from './grammar.enforcement.js';

import { resolveEditPositions } from './grammar.edit-position.js';

import {
  normalizeCorrectionText as normalize,
  validateCorrectionConsistency,
} from './grammar.correction-consistency.js';

import { reconcileMissingArticleMetadata } from './grammar.article-reconciliation.js';

import type { PositionedEdit } from './grammar.edit-position.js';

import type { CompactResponse } from '../conversation/conversation.compact.schema.js';

import type { ConversationMode } from '../conversation/conversation.types.js';

import type { ContextualGrammarResult } from './grammar.context.js';

import type { GrammarEvidence } from './grammar.types.js';

// ==========================================
// 1. TYPES
// ==========================================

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
// 2. STRONG GRAMMAR EVIDENCE
// ==========================================

function strongEvidence(context: ContextualGrammarResult): GrammarEvidence[] {
  return context.detection.errors.filter(
    (evidence) =>
      Number.isFinite(evidence.confidence) &&
      evidence.confidence >= GRAMMAR_CONFIG.MIN_RULE_CONFIDENCE,
  );
}

// ==========================================
// 3. VALIDATE EVIDENCE SPAN
// ==========================================

function validSpan(
  original: string,

  evidence: GrammarEvidence,
): boolean {
  return (
    Number.isInteger(evidence.startIndex) &&
    Number.isInteger(evidence.endIndex) &&
    evidence.startIndex >= 0 &&
    evidence.endIndex > evidence.startIndex &&
    evidence.endIndex <= original.length &&
    original.slice(evidence.startIndex, evidence.endIndex) === evidence.original &&
    evidence.original !== evidence.replacement
  );
}

// ==========================================
// 4. CHECK SPAN OVERLAP
// ==========================================

function overlaps(
  evidence: GrammarEvidence,

  item: PositionedEdit,
): boolean {
  return evidence.startIndex < item.end && evidence.endIndex > item.start;
}

// ==========================================
// 5. POSITION-BASED EVIDENCE COVERAGE
// ==========================================

function coverageFor(
  original: string,

  errors: GrammarEvidence[],

  positioned: PositionedEdit[] | null,
): EvidenceCoverage[] {
  return errors.map((evidence) => {
    const base = {
      ruleId: evidence.ruleId,

      startIndex: evidence.startIndex,
    };

    // ======================================
    // 5.1. VALIDATE POSITION
    // ======================================

    if (!positioned || !validSpan(original, evidence)) {
      return {
        ...base,

        status: 'unverified',
      };
    }

    // ======================================
    // 5.2. FIND OVERLAPPING EDITS
    // ======================================

    const touching = positioned.filter((item) => overlaps(evidence, item));

    // ======================================
    // 5.3. UNTOUCHED EVIDENCE
    // ======================================

    if (!touching.length) {
      return {
        ...base,

        status: 'untouched',
      };
    }

    // More than one overlapping edit means
    // that the expected evidence replacement
    // cannot be verified directly.

    if (touching.length !== 1) {
      return {
        ...base,

        status: 'changed',
      };
    }

    // ======================================
    // 5.4. GROUP COVERED EVIDENCE
    // ======================================

    const item = touching[0];

    const group = errors
      .filter((other) => overlaps(other, item))
      .sort((a, b) => a.startIndex - b.startIndex);

    // ======================================
    // 5.5. VALIDATE COVERED SPANS
    // ======================================

    const invalidGroup = group.some(
      (other, index) =>
        !validSpan(original, other) ||
        other.startIndex < item.start ||
        other.endIndex > item.end ||
        (index > 0 && other.startIndex < group[index - 1].endIndex),
    );

    if (invalidGroup) {
      return {
        ...base,

        status: 'changed',
      };
    }

    // ======================================
    // 5.6. RECONSTRUCT EXPECTED EDIT
    // ======================================

    let expected = item.edit.from;

    for (const other of [...group].reverse()) {
      const start = other.startIndex - item.start;

      const end = other.endIndex - item.start;

      expected = expected.slice(0, start) + other.replacement + expected.slice(end);
    }

    // Normalize whitespace to support
    // equivalent replacement forms,
    // including deletion-based corrections.

    const matched = normalize(expected) === normalize(item.edit.to);

    // ======================================
    // 5.7. FINAL COVERAGE STATUS
    // ======================================

    return {
      ...base,

      status: matched ? 'matched' : 'changed',
    };
  });
}

// ==========================================
// 6. ANALYZE HYBRID CORRECTION
// ==========================================

export function analyzeHybridCorrection(
  data: CompactResponse,

  context: ContextualGrammarResult,
): HybridAnalysis {
  const { original, suggestedSentence } = context.detection;

  const fix = data.fix ?? '';

  // ========================================
  // 6.1. COLLECT STRONG EVIDENCE
  // ========================================

  const errors = strongEvidence(context);

  // ========================================
  // 6.2. POSITION-AWARE EDIT MATCHING
  // ========================================

  const positionResult = resolveEditPositions(
    original,

    data.edits,

    fix,
  );

  const positioned = positionResult.positions;

  // ========================================
  // 6.3. EVIDENCE COVERAGE
  // ========================================

  const coverage = coverageFor(
    original,

    errors,

    positioned,
  );

  // ========================================
  // 6.4. RE-SCAN CORRECTED SENTENCE
  // ========================================

  const correctedDetection = grammarDetectorV11.detect(fix, 'en');

  const correctedContext = filterGrammarContext(correctedDetection);

  const remaining = strongEvidence(correctedContext);

  const remainingStrongRules = [...new Set(remaining.map((evidence) => evidence.ruleId))];

  // ========================================
  // 6.5. CORRECTION AGREEMENT
  // ========================================

  const agreement: HybridAnalysis['agreement'] = !suggestedSentence
    ? 'no_local'
    : normalize(suggestedSentence) === normalize(fix)
      ? 'exact_local'
      : 'different_local';

  // ========================================
  // 6.6. PARTIAL CORRECTION DETECTION
  // ========================================

  const hasMatchedEvidence = coverage.some((evidence) => evidence.status === 'matched');

  const hasUntouchedEvidence = coverage.some((evidence) => evidence.status === 'untouched');

  // ========================================
  // 6.7. FINAL ANALYSIS
  // ========================================

  return {
    agreement,

    replay: positioned ? 'verified' : 'unverified',

    coverage,

    remainingStrongRules,

    partial: hasMatchedEvidence && hasUntouchedEvidence,
  };
}

// ==========================================
// 7. HYBRID CORRECTION RESOLVER
// ==========================================

export function resolveHybridCorrection(
  data: CompactResponse,

  mode: ConversationMode,

  context?: ContextualGrammarResult,

  hasIdiomHints = false,
): HybridResult {
  // ========================================
  // 7.1. DEFAULT RESULT
  // ========================================

  const unchanged: HybridResult = {
    data,

    status: 'unchanged',

    analysis: null,

    warnings: [],
  };

  // ========================================
  // 7.2. ELIGIBILITY VALIDATION
  // ========================================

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

  // ========================================
  // 7.3. ANALYZE MODEL CORRECTION
  // ========================================

  const analysis = analyzeHybridCorrection(data, context);

  const warnings: string[] = [];

  // ========================================
  // 7.4. CORRECTION AGREEMENT WARNING
  // ========================================

  if (analysis.agreement === 'different_local') {
    warnings.push('Hybrid correction: different local suggestion');
  }

  // ========================================
  // 7.5. EDIT REPLAY WARNING
  // ========================================

  if (analysis.replay === 'unverified') {
    warnings.push('Hybrid correction: edit replay unverified');
  }

  // ========================================
  // 7.6. PARTIAL CORRECTION WARNING
  // ========================================

  if (analysis.partial) {
    warnings.push('Hybrid correction: partial evidence coverage');
  }

  // ========================================
  // 7.7. UNTOUCHED EVIDENCE WARNING
  // ========================================

  if (analysis.coverage.some((evidence) => evidence.status === 'untouched')) {
    warnings.push('Hybrid correction: untouched strong evidence');
  }

  // ========================================
  // 7.8. UNVERIFIED COVERAGE WARNING
  // ========================================

  if (
    analysis.coverage.some(
      (evidence) => evidence.status === 'changed' || evidence.status === 'unverified',
    )
  ) {
    warnings.push('Hybrid correction: evidence coverage unverified');
  }

  // ========================================
  // 7.9. REMAINING GRAMMAR WARNING
  // ========================================

  if (analysis.remainingStrongRules.length) {
    warnings.push(
      `Hybrid correction: remaining strong rules=${analysis.remainingStrongRules.join(',')}`,
    );
  }

  // ==========================================
  // MISSING ARTICLE METADATA RECONCILIATION
  // ==========================================

  if (analysis.replay === 'unverified') {
    const repaired = reconcileMissingArticleMetadata(data, mode, context, hasIdiomHints);

    if (repaired) {
      const after = analyzeHybridCorrection(repaired, context);

      if (
        after.replay === 'verified' &&
        after.coverage.length > 0 &&
        after.coverage.every((e) => e.status === 'matched') &&
        after.remainingStrongRules.length === 0
      ) {
        return {
          data: repaired,

          status: 'reconciled',

          analysis: after,

          warnings: [...warnings, 'Hybrid correction reconciled: missing article metadata'],
        };
      }
    }
  }

  // ========================================
  // 7.10. SAFE METADATA RECONCILIATION
  // ========================================

  // Only reconcile metadata when:
  //
  // - Model correction exactly matches
  //   the trusted local suggestion.
  //
  // - Edit replay is unverified.
  //
  // - No idiom hints are present.
  //
  // - No remaining strong grammar rules.
  //
  // - Existing deterministic correction
  //   builder confirms eligibility.
  //
  // Never overwrite a different model
  // corrected sentence.
  
  if (
    analysis.replay === 'unverified' &&
    analysis.agreement === 'exact_local' &&
    !hasIdiomHints &&
    data.idioms.length === 0 &&
    !analysis.remainingStrongRules.length
  ) {
    const local = buildDeterministicCorrection(context);

    if (local && normalize(local.fix) === normalize(data.fix)) {
      const why = local.evidence.explanation[mode === 'bilingual' ? 'id' : 'en'].trim();

      const repaired: CompactResponse = {
        ...data,

        why,

        edits: [local.edit],

        reply: 'Could you tell me more?',
      };

      const consistency = validateCorrectionConsistency(
        context.detection.original,

        repaired,
      );

      if (why && consistency.status === 'consistent') {
        // Re-analyze repaired metadata.

        const after = analyzeHybridCorrection(
          repaired,

          context,
        );

        if (
          after.replay === 'verified' &&
          after.coverage.every((evidence) => evidence.status === 'matched') &&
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
  // 7.11. FINAL RESULT
  // ========================================

  // Do not remove independent model edits.
  // Do not replace a different corrected
  // sentence using unverified local evidence.
  //
  // Partial correction is diagnostic at
  // this stage and will be handled by the
  // dedicated partial correction resolver.

  return {
    data,

    status: warnings.length ? 'review' : 'consistent',

    analysis,

    warnings,
  };
}
