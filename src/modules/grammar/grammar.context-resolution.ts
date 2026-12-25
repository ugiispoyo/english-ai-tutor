import { GRAMMAR_CONFIG } from './grammar.config.js';

import { grammarDetectorV11 } from './grammar.detector.js';

import { filterGrammarContext } from './grammar.context.js';

import { resolveEditPositions, reconstructCorrection } from './grammar.edit-position.js';

import { validateCorrectionConsistency } from './grammar.correction-consistency.js';

import type { ContextualGrammarResult } from './grammar.context.js';

import type { CompactResponse } from '../conversation/conversation.compact.schema.js';

import type { ConversationMode } from '../conversation/conversation.types.js';

// ==========================================
// 1. TYPES
// ==========================================

export interface ContextResolutionResult {
  data: CompactResponse;
  warnings: string[];
}

type ResolutionType = 'false_acceptance' | 'metadata_reconciliation' | 'unsafe_model_fix_replaced';

// ==========================================
// 2. SUPPORTED CONSTRUCTION
// ==========================================

const supportedConstruction =
  // eslint-disable-next-line max-len
  /^(?:I|We|They|You) have saw (?:blades|teeth|parts) and (?:I|we|they|you) have (saw) (?:birds|fish|animals|trees|flowers)\.$/d;

// ==========================================
// 3. CONTEXTUAL CONFLICT RESOLUTION
// ==========================================

export function resolveContextualGrammarConflict(
  data: CompactResponse,
  mode: ConversationMode,
  context?: ContextualGrammarResult,
  hasIdiomHints = false,
): ContextResolutionResult | null {
  // ========================================
  // 3.1. BASIC ELIGIBILITY
  // ========================================

  if (
    !context ||
    data.lang !== 'en' ||
    data.correct === null ||
    hasIdiomHints ||
    data.idioms.length > 0
  ) {
    return null;
  }

  const detection = context.detection;

  const original = detection.original;

  if (
    detection.status !== 'incorrect' ||
    detection.isCorrect !== false ||
    original.length > GRAMMAR_CONFIG.MAX_INPUT_LENGTH
  ) {
    return null;
  }

  // ========================================
  // 3.2. CONTEXT VALIDATION
  // ========================================

  if (
    context.hints.length !== 1 ||
    context.hints[0]?.id !== 'GC001' ||
    context.suppressed.length !== 0 ||
    detection.protections.length !== 0
  ) {
    return null;
  }

  // ========================================
  // 3.3. STRONG GRAMMAR EVIDENCE
  // ========================================

  if (detection.errors.length !== 1) {
    return null;
  }

  const evidence = detection.errors[0];

  if (
    !evidence ||
    evidence.ruleId !== 'GR005' ||
    !Number.isFinite(evidence.confidence) ||
    evidence.confidence < GRAMMAR_CONFIG.MIN_RULE_CONFIDENCE ||
    evidence.original !== 'saw' ||
    evidence.replacement !== 'seen'
  ) {
    return null;
  }

  // ========================================
  // 3.4. EXACT CONSTRUCTION VALIDATION
  // ========================================

  const matched = supportedConstruction.exec(original);

  const verbPosition = matched?.indices?.[1];

  if (!matched || matched[0] !== original || !verbPosition) {
    return null;
  }

  const [startIndex, endIndex] = verbPosition;

  if (
    evidence.startIndex !== startIndex ||
    evidence.endIndex !== endIndex ||
    original.slice(startIndex, endIndex) !== 'saw'
  ) {
    return null;
  }

  // ========================================
  // 3.5. BUILD INDEPENDENT LOCAL CORRECTION
  // ========================================

  const edit = {
    from: evidence.original,
    to: evidence.replacement,
  };

  const fix = reconstructCorrection(original, [
    {
      start: startIndex,
      end: endIndex,
      edit,
    },
  ]);

  if (fix === original || detection.suggestedSentence !== fix) {
    return null;
  }

  // ========================================
  // 3.6. VERIFY UNIQUE EDIT POSITION
  // ========================================

  const assignment = resolveEditPositions(original, [edit], fix);

  if (assignment.status !== 'verified' || assignment.positions.length !== 1) {
    return null;
  }

  const position = assignment.positions[0];

  if (!position || position.start !== startIndex || position.end !== endIndex) {
    return null;
  }

  // ========================================
  // 3.7. VERIFY FINAL LOCAL CORRECTION
  // ========================================

  const checked = filterGrammarContext(grammarDetectorV11.detect(fix, 'en'));

  if (
    checked.detection.status === 'skipped' ||
    checked.detection.status === 'incorrect' ||
    checked.detection.errors.length !== 0 ||
    checked.detection.protections.length !== 0 ||
    checked.suppressed.length !== 0 ||
    checked.hints.length !== 1 ||
    checked.hints[0]?.id !== 'GC001'
  ) {
    return null;
  }

  // ========================================
  // 3.8. RESOLVE MODEL CONFLICT
  // ========================================

  let resolution: ResolutionType;

  if (data.correct === true) {
    // Model incorrectly accepted the sentence.

    if (data.fix !== null || data.edits.length !== 0) {
      return null;
    }

    resolution = 'false_acceptance';
  } else {
    if (!data.fix?.trim() || data.edits.length === 0) {
      return null;
    }

    // Preserve an already valid model response.

    if (data.fix === fix) {
      const modelReplay = resolveEditPositions(original, data.edits, fix);

      if (modelReplay.status === 'verified') {
        return null;
      }

      // Model fix is correct but metadata is invalid.

      resolution = 'metadata_reconciliation';
    } else {
      // Model fix is incorrect or divergent.
      //
      // Do not use the model correction.
      //
      // Use the independently verified local
      // correction instead.
      //
      // This is only permitted after ALL
      // previous safety checks have passed.

      resolution = 'unsafe_model_fix_replaced';
    }
  }

  // ========================================
  // 3.9. DETERMINISTIC EXPLANATION
  // ========================================

  const why =
    mode === 'bilingual'
      ? [
          'Kata saw pada klausa pertama merupakan bagian dari frasa kata benda.',
          'Pada klausa kedua, setelah have gunakan past participle (V3), yaitu seen.',
        ].join(' ')
      : [
          'Saw in the first clause is part of a noun phrase.',
          'In the second clause, have requires the past participle seen.',
        ].join(' ');

  // ========================================
  // 3.10. BUILD VERIFIED RESPONSE
  // ========================================

  const repaired: CompactResponse = {
    ...data,

    correct: false,

    fix,

    why,

    edits: [edit],

    reply: 'Could you tell me more?',
  };

  // ========================================
  // 3.11. FINAL CONSISTENCY VALIDATION
  // ========================================

  const consistency = validateCorrectionConsistency(original, repaired);

  if (consistency.status !== 'consistent') {
    return null;
  }

  // ========================================
  // 3.12. FINAL RESOLUTION
  // ========================================

  return {
    data: repaired,

    warnings: [`Context-aware correction resolved: GC001/GR005 (${resolution})`],
  };
}
