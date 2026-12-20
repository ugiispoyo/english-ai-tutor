import { GRAMMAR_CONFIG } from './grammar.config.js';

import { grammarDetectorV11 } from './grammar.detector.js';

import { validateCorrectionConsistency } from './grammar.correction-consistency.js';

import type { CompactResponse } from '../conversation/conversation.compact.schema.js';

import type { ConversationMode } from '../conversation/conversation.types.js';

import type { ContextualGrammarResult } from './grammar.context.js';

import type { GrammarEvidence } from './grammar.types.js';

type Edit = CompactResponse['edits'][number];

// ==========================================
// 1. TYPES
// ==========================================

export interface DeterministicCorrection {
  fix: string;

  edit: Edit;

  evidence: GrammarEvidence;
}

export interface GrammarEnforcementResult {
  data: CompactResponse;

  status: 'unchanged' | 'enforced' | 'abstained';

  warnings: string[];
}

// ==========================================
// 2. SAFE CONSTRUCTION PATTERNS
// ==========================================

const subjects = '(?:I|You|We|They)';

const singularSubjects = '(?:He|She)';

const topics =
  '(?:deployment strategy|issue|problem|plan|' +
  'project|proposal|report|requirements|' +
  'design|budget|results|contract)';

// GR017 — Discuss + direct object.
//
// Use full-sentence matching to avoid
// overriding independent grammar errors.

const discussPattern = new RegExp(
  '^ *(?:' +
    subjects +
    ' (?:(?:need|want|plan|intend|have) to discuss|' +
    'discuss|discussed)|' +
    singularSubjects +
    ' (?:discusses|discussed)) ' +
    '(about) the ' +
    topics +
    '[.!?]? *$',

  'd',
);

// GR024 — Want + object + infinitive.
//
// Restrict enforcement to simple constructions.

const wantPattern = new RegExp(
  '^ *(?:' +
    subjects +
    ' (?:want|wanted)|' +
    singularSubjects +
    ' (?:wants|wanted)) ' +
    '(that (I|you|he|she|we|they) ' +
    '(help|call|finish|start|come|stay|wait))' +
    '(?: (me|you|him|her|us|them|' +
    'early|today|here|there))?' +
    '[.!?]? *$',

  'd',
);

const objects: Readonly<Record<string, string>> = {
  i: 'me',

  you: 'you',

  he: 'him',

  she: 'her',

  we: 'us',

  they: 'them',
};

// ==========================================
// 3. CONSTRUCTION SAFETY VALIDATION
// ==========================================

function matchesSupportedConstruction(
  original: string,

  error: GrammarEvidence,
): boolean {
  // ========================================
  // GR017
  // ========================================

  if (error.ruleId === 'GR017') {
    const match = discussPattern.exec(original);

    const span = match?.indices?.[1];

    return (
      !!span &&
      span[0] === error.startIndex &&
      span[1] === error.endIndex &&
      error.original === 'about' &&
      error.replacement === ''
    );
  }

  // ========================================
  // GR024
  // ========================================

  if (error.ruleId === 'GR024') {
    const match = wantPattern.exec(original);

    const span = match?.indices?.[1];

    if (!match || !span || span[0] !== error.startIndex || span[1] !== error.endIndex) {
      return false;
    }

    const verb = match[3];

    const tail = match[4] ?? '';

    const transitive = verb === 'help' || verb === 'call';

    // Only enforce ordinary pronoun objects
    // or simple time/place adjuncts.

    if (
      transitive
        ? !/^(me|you|him|her|us|them)$/.test(tail)
        : !/^(|early|today|here|there)$/.test(tail)
    ) {
      return false;
    }

    // Avoid changing a construction that
    // may require a reflexive pronoun.

    if (transitive && objects[match[2].toLowerCase()] === tail) {
      return false;
    }

    // Independently verify the replacement.

    return error.replacement === objects[match[2].toLowerCase()] + ' to ' + verb;
  }

  // All other rules remain unsupported
  // for automatic enforcement.

  return false;
}

// ==========================================
// 4. STRONG EVIDENCE ELIGIBILITY
// ==========================================

export function selectEnforceableEvidence(
  context: ContextualGrammarResult,
): GrammarEvidence | null {
  const d = context.detection;

  // Only definite local errors are eligible.

  if (
    d.status !== 'incorrect' ||
    d.isCorrect !== false ||
    !Number.isFinite(d.confidence) ||
    d.confidence < GRAMMAR_CONFIG.MIN_RULE_CONFIDENCE ||
    d.errors.length !== 1 ||
    d.protections.length > 0 ||
    context.hints.length > 0 ||
    context.suppressed.length > 0 ||
    !d.suggestedSentence ||
    /[\r\n"'“”‘’`]/.test(d.original)
  ) {
    return null;
  }

  const error = d.errors[0];

  // Validate confidence, offsets,
  // replacement, and full construction.

  if (
    !Number.isFinite(error.confidence) ||
    error.confidence < GRAMMAR_CONFIG.MIN_RULE_CONFIDENCE ||
    !Number.isInteger(error.startIndex) ||
    !Number.isInteger(error.endIndex) ||
    error.startIndex < 0 ||
    error.endIndex <= error.startIndex ||
    error.endIndex > d.original.length ||
    d.original.slice(
      error.startIndex,

      error.endIndex,
    ) !== error.original ||
    error.original === error.replacement ||
    !matchesSupportedConstruction(
      d.original,

      error,
    )
  ) {
    return null;
  }

  return error;
}

// ==========================================
// 5. DETERMINISTIC CORRECTION BUILDER
// ==========================================

export function buildDeterministicCorrection(
  context: ContextualGrammarResult,
): DeterministicCorrection | null {
  const evidence = selectEnforceableEvidence(context);

  if (!evidence) {
    return null;
  }

  const { original, suggestedSentence } = context.detection;

  const { startIndex, endIndex, replacement } = evidence;

  let editEnd = endIndex;

  let to = replacement;

  // Existing compact schema requires
  // a non-empty edit.to.
  //
  // Convert deletion:
  //
  // about -> ""
  //
  // Into a schema-compatible edit:
  //
  // about the -> the

  if (replacement === '') {
    const following = /^ +(the)\b/.exec(original.slice(endIndex));

    if (!following) {
      return null;
    }

    editEnd += following[0].length;

    to = following[1];
  }

  const from = original.slice(
    startIndex,

    editEnd,
  );

  const fix = original.slice(0, startIndex) + to + original.slice(editEnd);

  // Reconstructed correction must match
  // the original local suggested sentence.

  if (!from.trim() || !to.trim() || from === to || fix === original || fix !== suggestedSentence) {
    return null;
  }

  // Run a second LOCAL grammar scan.
  // No additional NVIDIA inference.

  const checked = grammarDetectorV11.detect(
    fix,

    'en',
  );

  if (checked.status === 'skipped' || checked.errors.length > 0) {
    return null;
  }

  return {
    fix,

    edit: {
      from,

      to,
    },

    evidence,
  };
}

// ==========================================
// 6. STRONG GRAMMAR CONFLICT RESOLVER
// ==========================================

export function applyStrongGrammarEnforcement(
  data: CompactResponse,

  mode: ConversationMode,

  context?: ContextualGrammarResult,
): GrammarEnforcementResult {
  const unchanged: GrammarEnforcementResult = {
    data,

    status: 'unchanged',

    warnings: [],
  };

  // Only resolve false acceptance:
  //
  // Local = incorrect
  // Model = correct
  //
  // Existing model corrections remain untouched.

  if (
    !context ||
    data.lang !== 'en' ||
    data.correct !== true ||
    context.detection.status !== 'incorrect'
  ) {
    return unchanged;
  }

  const abstained: GrammarEnforcementResult = {
    data,

    status: 'abstained',

    warnings: ['Strong grammar enforcement abstained: ' + 'unsafe or unsupported evidence'],
  };

  const correction = buildDeterministicCorrection(context);

  if (!correction) {
    return abstained;
  }

  // Use explanations from the local rule.
  // No additional model-generated explanation.

  const why = correction.evidence.explanation[mode === 'bilingual' ? 'id' : 'en'].trim();

  if (!why) {
    return abstained;
  }

  // ========================================
  // 7. BUILD VERIFIED RESPONSE
  // ========================================

  const repaired: CompactResponse = {
    ...data,

    correct: false,

    fix: correction.fix,

    why,

    edits: [correction.edit],

    // Avoid keeping a model reply that
    // might contain an incorrect grammar claim.

    reply: 'Could you tell me more?',
  };

  // ========================================
  // 8. FINAL CORRECTION SAFETY CHECK
  // ========================================

  const consistency = validateCorrectionConsistency(
    context.detection.original,

    repaired,
  );

  if (consistency.status !== 'consistent') {
    return abstained;
  }

  return {
    data: repaired,

    status: 'enforced',

    warnings: [`Strong grammar evidence enforced: ${correction.evidence.ruleId}`],
  };
}
