import { GRAMMAR_CONFIG } from './grammar.config.js';

import { grammarDetectorV11 } from './grammar.detector.js';

import { filterGrammarContext } from './grammar.context.js';

import { analyzeHybridCorrection } from './grammar.hybrid-consistency.js';

import { reconstructCorrection, resolveEditPositions } from './grammar.edit-position.js';

import { resolveContextualGrammarConflict } from './grammar.context-resolution.js';

import type { PositionedEdit } from './grammar.edit-position.js';

import type { HybridResult } from './grammar.hybrid-consistency.js';

import type { ContextualGrammarResult } from './grammar.context.js';

import type { GrammarEvidence } from './grammar.types.js';

import type { CompactResponse } from '../conversation/conversation.compact.schema.js';

import type { ConversationMode } from '../conversation/conversation.types.js';

// ==========================================
// 1. TYPES
// ==========================================

export interface PartialResolutionResult {
  data: CompactResponse;

  status: 'unchanged' | 'completed' | 'blocked';

  warnings: string[];
}

// ==========================================
// 2. SUPPORTED PARTIAL REPAIR RULES
// ==========================================

// This allowlist is only used to complete
// an already verified partial correction.
//
// It does not enable standalone enforcement
// for GR001 or GR005.

const safeRules = [
  {
    id: 'GR001',

    from: 'understood',

    to: 'understand',

    clause:
      // eslint-disable-next-line max-len
      /(?:^| and )(?:i|you|he|she|we|they) did not (understood) (?:the|a|this|that) (?:question|message|instruction|report|explanation)(?= and |[.!?]?\s*$)/dgi,
  },

  {
    id: 'GR005',

    from: 'saw',

    to: 'seen',

    clause:
      // eslint-disable-next-line max-len
      /(?:^| and )(?:(?:i|you|we|they) have|(?:he|she|it) has|(?:i|you|he|she|we|they) had) (saw) (?:birds|fish|animals|trees|flowers)(?= and |[.!?]?\s*$)/dgi,
  },
] as const;

// ==========================================
// 3. STRONG EVIDENCE VALIDATION
// ==========================================

function isStrong(evidence: GrammarEvidence): boolean {
  return (
    Number.isFinite(evidence.confidence) &&
    evidence.confidence >= GRAMMAR_CONFIG.MIN_RULE_CONFIDENCE
  );
}

// ==========================================
// 4. SUPPORTED CONSTRUCTION VALIDATION
// ==========================================

function matchesSafeRule(
  text: string,

  error: GrammarEvidence,
): boolean {
  return safeRules.some(
    (rule) =>
      rule.id === error.ruleId &&
      rule.from === error.original &&
      rule.to === error.replacement &&
      [...text.matchAll(rule.clause)].some(
        (match) =>
          match.indices?.[1]?.[0] === error.startIndex &&
          match.indices?.[1]?.[1] === error.endIndex,
      ),
  );
}

// ==========================================
// 5. POSITION OVERLAP VALIDATION
// ==========================================

function touches(
  span: {
    startIndex: number;

    endIndex: number;
  },

  positions: readonly PositionedEdit[],
): boolean {
  return positions.some(
    (position) => position.start < span.endIndex && position.end > span.startIndex,
  );
}

// ==========================================
// 6. PARTIAL CORRECTION RESOLVER
// ==========================================

export function resolvePartialCorrection(
  hybrid: HybridResult,

  mode: ConversationMode,

  context?: ContextualGrammarResult,

  hasIdiomHints = false,
): PartialResolutionResult {
  const { data, analysis } = hybrid;

  // ==========================================
  // CONTEXTUAL CONFLICT RESOLUTION
  // ==========================================

  // Handle narrowly supported contextual
  // conflicts before checking whether the
  // model already returned a correction.

  const contextualResolution = resolveContextualGrammarConflict(
    data,

    mode,

    context,

    hasIdiomHints,
  );

  if (contextualResolution) {
    return {
      data: contextualResolution.data,

      status: 'completed',

      warnings: contextualResolution.warnings,
    };
  }

  // ========================================
  // 6.1. DEFAULT RESULT
  // ========================================

  const unchanged: PartialResolutionResult = {
    data,

    status: 'unchanged',

    warnings: [],
  };

  const blocked = (reason: string): PartialResolutionResult => ({
    data,

    status: 'blocked',

    warnings: [`Partial correction blocked: ${reason}`],
  });

  // ========================================
  // 6.2. BASIC ELIGIBILITY
  // ========================================

  if (!context || data.lang !== 'en' || data.correct !== false || !data.fix?.trim()) {
    return unchanged;
  }

  const detection = context.detection;

  if (detection.status === 'skipped') {
    return unchanged;
  }

  // ========================================
  // 6.3. COLLECT PROTECTED SPANS
  // ========================================

  const protectedSpans = [...context.hints, ...detection.protections];

  const originalStrong = detection.errors.filter(isStrong);

  // Missing analysis is unsafe when
  // there is strong or protected evidence.

  if (!analysis) {
    return originalStrong.length || protectedSpans.length
      ? blocked('missing bounded analysis')
      : unchanged;
  }

  // ========================================
  // 6.4. RESOLVE ORIGINAL MODEL EDITS
  // ========================================

  const assignment = resolveEditPositions(
    detection.original,

    data.edits,

    data.fix,
  );

  const positions = assignment.positions;

  // ========================================
  // 6.5. PROTECTED CONTEXT SAFETY
  // ========================================

  // Never silently change a contextual
  // protected span.
  //
  // An independent correction can still
  // proceed when the protected span is
  // verified to remain untouched.

  if (
    protectedSpans.length &&
    (!positions || protectedSpans.some((span) => touches(span, positions)))
  ) {
    return blocked('protected span changed or unverified');
  }

  // ========================================
  // 6.6. STRONG REPLAY SAFETY
  // ========================================

  if (!positions && originalStrong.length) {
    return blocked('strong evidence replay unverified');
  }

  // ========================================
  // 6.7. COLLECT UNTOUCHED EVIDENCE
  // ========================================

  const untouched = analysis.coverage.filter((evidence) => evidence.status === 'untouched');

  // No known remaining strong evidence.
  //
  // Do not force the model to use a local
  // correction when another valid wording
  // may exist.

  if (!untouched.length && !analysis.remainingStrongRules.length) {
    return unchanged;
  }

  // ========================================
  // 6.8. PARTIAL REPAIR ELIGIBILITY
  // ========================================

  if (
    !analysis.partial ||
    !positions ||
    analysis.replay !== 'verified' ||
    hasIdiomHints ||
    data.idioms.length > 0 ||
    protectedSpans.length > 0 ||
    context.suppressed.length > 0 ||
    detection.status !== 'incorrect' ||
    detection.isCorrect !== false ||
    detection.errors.some((evidence) => !isStrong(evidence)) ||
    analysis.coverage.some(
      (evidence) => evidence.status !== 'matched' && evidence.status !== 'untouched',
    ) ||
    /[\r\n"'“”‘’`]/.test(detection.original + data.fix)
  ) {
    return blocked('unsafe or unsupported partial evidence');
  }

  // ========================================
  // 6.9. EXACT RECONSTRUCTION VALIDATION
  // ========================================

  // Offset mapping requires exact string
  // reconstruction, not only whitespace
  // normalization.

  const reconstructed = reconstructCorrection(
    detection.original,

    positions,
  );

  if (reconstructed !== data.fix) {
    return blocked('non-exact replay');
  }

  // ========================================
  // 6.10. RE-SCAN MODEL CORRECTION
  // ========================================

  const freshDetection = grammarDetectorV11.detect(
    data.fix,

    'en',
  );

  const fresh = filterGrammarContext(freshDetection);

  // Remaining errors should correspond to
  // untouched original grammar evidence.

  if (
    fresh.hints.length > 0 ||
    fresh.suppressed.length > 0 ||
    fresh.detection.protections.length > 0 ||
    fresh.detection.errors.length !== untouched.length ||
    fresh.detection.errors.some((evidence) => !isStrong(evidence))
  ) {
    return blocked('remaining evidence changed');
  }

  // ========================================
  // 6.11. BUILD MISSING CORRECTIONS
  // ========================================

  const missing: PositionedEdit[] = [];

  const reasons = new Set<string>();

  for (const item of untouched) {
    // ======================================
    // Find original evidence by rule
    // and original source position.
    // ======================================

    const evidence = originalStrong.find(
      (error) => error.ruleId === item.ruleId && error.startIndex === item.startIndex,
    );

    if (
      !evidence ||
      !matchesSafeRule(
        detection.original,

        evidence,
      ) ||
      detection.original.slice(
        evidence.startIndex,

        evidence.endIndex,
      ) !== evidence.original ||
      touches(
        evidence,

        positions,
      )
    ) {
      return blocked('unsupported original construction');
    }

    // ======================================
    // Calculate position changes caused
    // by existing model edits.
    // ======================================

    const delta = positions
      .filter((position) => position.end <= evidence.startIndex)
      .reduce(
        (total, position) => total + position.edit.to.length - (position.end - position.start),

        0,
      );

    const expectedStart = evidence.startIndex + delta;

    const expectedEnd = evidence.endIndex + delta;

    // ======================================
    // Verify remaining evidence in the
    // model corrected sentence.
    // ======================================

    const current = fresh.detection.errors.find(
      (error) =>
        error.ruleId === evidence.ruleId &&
        error.startIndex === expectedStart &&
        error.endIndex === expectedEnd &&
        error.original === evidence.original &&
        error.replacement === evidence.replacement,
    );

    if (
      !current ||
      !matchesSafeRule(
        data.fix,

        current,
      )
    ) {
      return blocked('remaining construction not confirmed');
    }

    // ======================================
    // Build local explanation.
    // ======================================

    const reason = evidence.explanation[mode === 'bilingual' ? 'id' : 'en'].trim();

    if (!reason) {
      return blocked('missing local explanation');
    }

    reasons.add(reason);

    // ======================================
    // Append missing positioned correction.
    // ======================================

    missing.push({
      start: evidence.startIndex,

      end: evidence.endIndex,

      edit: {
        from: evidence.original,

        to: evidence.replacement,
      },
    });
  }

  // ========================================
  // 6.12. MERGE MODEL AND LOCAL EDITS
  // ========================================

  const combined = [...positions, ...missing].sort((a, b) => a.start - b.start);

  // ========================================
  // 6.13. VALIDATE OVERLAPPING EDITS
  // ========================================

  const hasOverlap = combined.some(
    (position, index) => index > 0 && position.start < combined[index - 1].end,
  );

  if (hasOverlap) {
    return blocked('overlapping repair');
  }

  // ========================================
  // 6.14. RECONSTRUCT COMPLETE SENTENCE
  // ========================================

  const fix = reconstructCorrection(
    detection.original,

    combined,
  );

  if (fix.length > GRAMMAR_CONFIG.MAX_INPUT_LENGTH) {
    return blocked('output limit');
  }

  // ========================================
  // 6.15. BUILD REPAIRED RESPONSE
  // ========================================

  const why = [...new Set([data.why.trim(), ...reasons])].filter(Boolean).join(' ');

  const repaired: CompactResponse = {
    ...data,

    fix,

    edits: combined.map((position) => position.edit),

    why,

    reply: 'Could you tell me more?',
  };

  // ========================================
  // 6.16. FINAL HYBRID VERIFICATION
  // ========================================

  const after = analyzeHybridCorrection(
    repaired,

    context,
  );

  // ========================================
  // 6.17. FINAL GRAMMAR RE-SCAN
  // ========================================

  const checked = filterGrammarContext(
    grammarDetectorV11.detect(
      fix,

      'en',
    ),
  );

  // ========================================
  // 6.18. FINAL SAFETY GUARD
  // ========================================

  if (
    after.replay !== 'verified' ||
    after.coverage.some((evidence) => evidence.status !== 'matched') ||
    after.remainingStrongRules.length > 0 ||
    checked.detection.status === 'skipped' ||
    checked.detection.errors.length > 0 ||
    checked.hints.length > 0 ||
    checked.detection.protections.length > 0
  ) {
    return blocked('final verification failed');
  }

  // ========================================
  // 6.19. COMPLETED CORRECTION
  // ========================================

  const repairedRules = [...new Set(untouched.map((evidence) => evidence.ruleId))];

  return {
    data: repaired,

    status: 'completed',

    warnings: [`Partial correction completed: ${repairedRules.join(',')}`],
  };
}
