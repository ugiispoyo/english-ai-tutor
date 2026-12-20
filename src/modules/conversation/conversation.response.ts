import { languageConsistencyValidator } from '../language/language.consistency.js';

import { grammarConsistencyGuard } from '../grammar/grammar.guard.js';

import {
  compactResponseSchema,
  compactConversationResponseSchema,
} from './conversation.compact.schema.js';

import { applyContextualGrammarProtection } from '../grammar/grammar.context-protection.js';

import { validateCorrectionConsistency } from '../grammar/grammar.correction-consistency.js';

import { applyStrongGrammarEnforcement } from '../grammar/grammar.enforcement.js';

import { resolveHybridCorrection } from '../grammar/grammar.hybrid-consistency.js';

import { resolvePartialCorrection } from '../grammar/grammar.partial-resolution.js';

import { conversationValidator } from './conversation.validator.js';

import { conversationIdiomGuard } from './conversation.idiom-guard.js';

import { conversationComposer } from './conversation.composer.js';

import { tutorResponseSchema } from './conversation.schema.js';

import type { TutorResponse } from './conversation.schema.js';

import type { ConversationMode } from './conversation.types.js';

import type { ConversationContext } from './conversation.context.js';

import type { ConversationRoutingDecision } from './conversation.routing.js';

import type { ContextualGrammarResult } from '../grammar/grammar.context.js';

import type { LanguageDetectionResult } from '../language/language.types.js';

import type { GrammarDetectionResult } from '../grammar/grammar.types.js';

// ==========================================
// RESPONSE TYPES
// ==========================================

export interface ParsedConversationResponse {
  data: TutorResponse | null;

  validJson: boolean;

  validSchema: boolean;

  validationError: string | null;

  normalizedFields: string[];
}

export interface ConversationResponseInput {
  raw: string;

  mode: ConversationMode;

  context: ConversationContext;

  routing: ConversationRoutingDecision;

  languageDetection?: LanguageDetectionResult;

  grammarDetection?: GrammarDetectionResult;

  contextualGrammar?: ContextualGrammarResult;
}

// ==========================================
// INVALID RESPONSE BUILDER
// ==========================================

function invalidResponse(
  error: string,

  validJson: boolean,

  normalizedFields: string[],
): ParsedConversationResponse {
  return {
    data: null,

    validJson,

    validSchema: false,

    validationError: error,

    normalizedFields,
  };
}

// ==========================================
// CONVERSATION RESPONSE PARSER
// ==========================================

export function parseConversationResponse(
  input: ConversationResponseInput,
): ParsedConversationResponse {
  const { raw, mode, context, routing, languageDetection, grammarDetection, contextualGrammar } =
    input;

  const normalizedFields: string[] = [];

  // ==========================================
  // ROUTING DIAGNOSTICS
  // ==========================================

  if (routing.version === 'V7.3') {
    normalizedFields.push(`Language route: ${routing.route}`);
  }

  // ==========================================
  // 1. JSON PARSING
  // ==========================================

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw.trim()) as unknown;
  } catch (error: unknown) {
    return invalidResponse(
      error instanceof Error ? error.message : 'Invalid JSON response',

      false,

      normalizedFields,
    );
  }

  // ==========================================
  // 2. LANGUAGE CONSISTENCY
  // ==========================================

  const consistency = languageDetection
    ? languageConsistencyValidator.validate(
        parsed,

        languageDetection,

        {
          allowStrongShortEnglish: routing.version === 'V7.3' && routing.route === 'english',
        },
      )
    : {
        data: parsed,

        status: 'unchanged' as const,

        warnings: [],
      };

  normalizedFields.push(...consistency.warnings);

  // ==========================================
  // 2.1. LANGUAGE CONFLICT VALIDATION
  // ==========================================

  if (routing.version === 'V7.3' && routing.enforceLanguage && consistency.status === 'conflict') {
    return invalidResponse(
      'Unresolved high-confidence language conflict',

      true,

      normalizedFields,
    );
  }

  // ==========================================
  // 3. CONTEXT-AWARE COMPACT SCHEMA
  // ==========================================

  const schema = routing.allowEmptyIndonesianExplanation
    ? compactConversationResponseSchema
    : compactResponseSchema;

  const compactValidation = conversationValidator.validate(
    consistency.data,

    context,

    schema,
  );

  normalizedFields.push(...compactValidation.normalizedFields);

  if (!compactValidation.validSchema || compactValidation.data === null) {
    return invalidResponse(
      compactValidation.validationError ?? 'Invalid compact response schema',

      true,

      normalizedFields,
    );
  }

  // ==========================================
  // 4. EXISTING GRAMMAR GUARD
  // ==========================================

  const activeGrammarDetection =
    routing.version === 'V7.3' && routing.route === 'english' ? grammarDetection : undefined;

  const grammarGuarded = grammarConsistencyGuard.apply(
    compactValidation.data,

    activeGrammarDetection,
  );

  normalizedFields.push(...grammarGuarded.warnings);

  // ==========================================
  // 4.1. CONTEXTUAL GRAMMAR PROTECTION
  // ==========================================

  const activeContextualGrammar =
    activeGrammarDetection && contextualGrammar?.detection === activeGrammarDetection
      ? contextualGrammar
      : undefined;

  const contextualGuarded = applyContextualGrammarProtection(
    grammarGuarded.data,

    activeContextualGrammar,
  );

  // ==========================================
  // 4.2. STRONG GRAMMAR EVIDENCE ENFORCEMENT
  // ==========================================

  // Enforcement is only allowed when:
  //
  // 1. Existing guard reports a conflict.
  // 2. Contextual protection has not repaired it.
  // 3. Active contextual grammar is available.

  const enforcementContext =
    grammarGuarded.status === 'conflict' && contextualGuarded.status === 'unchanged'
      ? activeContextualGrammar
      : undefined;

  const grammarEnforced = applyStrongGrammarEnforcement(
    contextualGuarded.data,

    mode,

    enforcementContext,
  );

  normalizedFields.push(...grammarEnforced.warnings);

  // ==========================================
  // 4.2.1. ENFORCED RESPONSE REVALIDATION
  // ==========================================

  if (grammarEnforced.status === 'enforced') {
    const enforcedValidation = schema.safeParse(grammarEnforced.data);

    if (!enforcedValidation.success) {
      return invalidResponse(
        JSON.stringify(enforcedValidation.error.issues),

        true,

        normalizedFields,
      );
    }
  }

  // ==========================================
  // 4.3. HYBRID GRAMMAR RESPONSE CONSISTENCY
  // ==========================================

  // Do not modify responses already repaired
  // by grammar protection or standalone
  // deterministic enforcement.

  const hybridContext =
    grammarGuarded.status !== 'protected' &&
    contextualGuarded.status !== 'protected' &&
    grammarEnforced.status !== 'enforced'
      ? activeContextualGrammar
      : undefined;

  const hybridResolved = resolveHybridCorrection(
    grammarEnforced.data,

    mode,

    hybridContext,

    context.idiomHints.length > 0,
  );

  normalizedFields.push(...hybridResolved.warnings);

  // ==========================================
  // 4.3.1. HYBRID RESPONSE REVALIDATION
  // ==========================================

  if (hybridResolved.status === 'reconciled') {
    const hybridValidation = schema.safeParse(hybridResolved.data);

    if (!hybridValidation.success) {
      return invalidResponse(
        JSON.stringify(hybridValidation.error.issues),

        true,

        normalizedFields,
      );
    }
  }

  // ==========================================
  // 4.4. PARTIAL CORRECTION RESOLUTION
  // ==========================================

  const partialResolved = resolvePartialCorrection(
    hybridResolved,

    mode,

    hybridContext,

    context.idiomHints.length > 0,
  );

  // ==========================================
  // 4.4.1. PARTIAL RESOLUTION DIAGNOSTICS
  // ==========================================

  normalizedFields.push(...partialResolved.warnings);

  // ==========================================
  // 4.4.2. BLOCK UNSAFE CORRECTIONS
  // ==========================================

  // An unsafe or incomplete correction must
  // not reach the final response composer.
  //
  // Reuse the existing invalid-response path
  // without adding another inference attempt.

  if (partialResolved.status === 'blocked') {
    return invalidResponse(
      'Unsafe or incomplete grammar correction',

      true,

      normalizedFields,
    );
  }

  // ==========================================
  // 4.4.3. COMPLETED RESPONSE REVALIDATION
  // ==========================================

  // Partial repair may change:
  //
  // - Corrected sentence
  // - Correction edits
  // - Explanation
  // - Conversation reply
  //
  // Validate the repaired response using
  // the existing compact response schema.

  if (partialResolved.status === 'completed') {
    const partialValidation = schema.safeParse(partialResolved.data);

    if (!partialValidation.success) {
      return invalidResponse(
        JSON.stringify(partialValidation.error.issues),

        true,

        normalizedFields,
      );
    }
  }

  // ==========================================
  // 4.5. CORRECTION CONSISTENCY VALIDATION
  // ==========================================

  if (activeContextualGrammar) {
    const original = activeContextualGrammar.detection.original;

    // ========================================
    // 4.5.1. PRESERVE PREVIOUS PROTECTION
    //        CONSISTENCY WARNINGS
    // ========================================

    if (contextualGuarded.status === 'protected') {
      const previousConsistency = validateCorrectionConsistency(
        original,

        grammarGuarded.data,
      );

      normalizedFields.push(...previousConsistency.warnings);
    }

    // ========================================
    // 4.5.2. FINAL CORRECTION VALIDATION
    // ========================================

    // Validate AFTER:
    //
    // 1. Grammar protection
    // 2. Strong evidence enforcement
    // 3. Hybrid correction reconciliation
    // 4. Partial correction resolution

    const correctionConsistency = validateCorrectionConsistency(
      original,

      partialResolved.data,
    );

    normalizedFields.push(...correctionConsistency.warnings);

    if (correctionConsistency.status === 'inconsistent') {
      return invalidResponse(
        'Inconsistent grammar correction',

        true,

        normalizedFields,
      );
    }
  }

  // Preserve contextual grammar diagnostics.

  normalizedFields.push(...contextualGuarded.warnings);

  // ==========================================
  // 5. EXISTING IDIOM GUARD
  // ==========================================

  // Always use the latest grammar response
  // after partial correction resolution.

  const idiomGuarded = conversationIdiomGuard.apply(
    partialResolved.data,

    context,

    mode,
  );

  normalizedFields.push(...idiomGuarded.warnings);

  // ==========================================
  // 6. FINAL RESPONSE COMPOSER
  // ==========================================

  const composed = {
    ...conversationComposer.compose(
      idiomGuarded.data,

      mode,
    ),

    naturalAlternative:
      grammarEnforced.status === 'enforced' ? null : contextualGuarded.naturalAlternative,
  };

  // ==========================================
  // 7. FINAL RESPONSE SCHEMA
  // ==========================================

  const validation = tutorResponseSchema.safeParse(composed);

  if (!validation.success) {
    return invalidResponse(
      JSON.stringify(validation.error.issues),

      true,

      normalizedFields,
    );
  }

  // ==========================================
  // 8. FINAL PARSED RESPONSE
  // ==========================================

  return {
    data: validation.data,

    validJson: true,

    validSchema: true,

    validationError: null,

    normalizedFields,
  };
}
