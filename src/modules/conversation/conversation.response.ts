import { languageConsistencyValidator } from '../language/language.consistency.js';

import type { LanguageDetectionResult } from '../language/language.types.js';

import {
  compactResponseSchema,
  compactConversationResponseSchema,
} from './conversation.compact.schema.js';

import { conversationValidator } from './conversation.validator.js';

import { conversationIdiomGuard } from './conversation.idiom-guard.js';

import { conversationComposer } from './conversation.composer.js';

import { tutorResponseSchema } from './conversation.schema.js';

import type { TutorResponse } from './conversation.schema.js';

import type { ConversationMode } from './conversation.types.js';

import type { ConversationContext } from './conversation.context.js';

import type { ConversationRoutingDecision } from './conversation.routing.js';

import { grammarConsistencyGuard } from '../grammar/grammar.guard.js';

import type { GrammarDetectionResult } from '../grammar/grammar.types.js';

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
}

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

export function parseConversationResponse(
  input: ConversationResponseInput,
): ParsedConversationResponse {
  const { raw, mode, context, routing, languageDetection, grammarDetection } = input;

  const normalizedFields: string[] = [];

  if (routing.version === 'V7.3') {
    normalizedFields.push(`Language route: ${routing.route}`);
  }

  // 1. Parse raw JSON.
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

  // 2. Existing conservative language repair.
  const consistency = languageDetection
    ? languageConsistencyValidator.validate(
        parsed,

        languageDetection,
      )
    : {
        data: parsed,

        status: 'unchanged' as const,

        warnings: [],
      };

  normalizedFields.push(...consistency.warnings);

  // 3. V7.3 strict conflict protection.
  // Do not pass a strongly conflicting response to the user.
  if (routing.version === 'V7.3' && routing.enforceLanguage && consistency.status === 'conflict') {
    return invalidResponse(
      'Unresolved high-confidence language conflict',

      true,

      normalizedFields,
    );
  }

  // 4. Select context-specific compact schema.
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

  // 5. Preserve V7.2.1 idiom context protection.
  const grammarGuarded = grammarConsistencyGuard.apply(
    compactValidation.data,

    routing.version === 'V7.3' && routing.route === 'english' ? grammarDetection : undefined,
  );

  normalizedFields.push(...grammarGuarded.warnings);

  const guarded = conversationIdiomGuard.apply(
    grammarGuarded.data,

    context,

    mode,
  );

  normalizedFields.push(...guarded.warnings);

  normalizedFields.push(...guarded.warnings);

  // 6. Build public tutor response.
  const composed = conversationComposer.compose(
    guarded.data,

    mode,
  );

  // 7. Final public schema validation.
  const validation = tutorResponseSchema.safeParse(composed);

  if (!validation.success) {
    return invalidResponse(
      JSON.stringify(validation.error.issues),

      true,

      normalizedFields,
    );
  }

  return {
    data: validation.data,

    validJson: true,

    validSchema: true,

    validationError: null,

    normalizedFields,
  };
}
