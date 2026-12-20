import type { ConversationModelId } from '../conversation/conversation.models.js';

import type { ConversationRoutingVersion } from '../conversation/conversation.routing.js';

import { parseGrammarEngineMode } from '../grammar/grammar.version.js';

const engineVersion: ConversationRoutingVersion = 'V7.3';

const grammarEngineMode = parseGrammarEngineMode(process.env.GRAMMAR_ENGINE_MODE);

export const TUTOR_CONFIG = {
  ENGINE_VERSION: engineVersion,

  MODEL: 'nvidia/nemotron-3.5-lightning-30b-a3b' satisfies ConversationModelId,

  DEFAULT_MODE: 'bilingual',

  DEFAULT_LEVEL: 'B1',

  DEADLINE_MS: 8000,

  MAX_MESSAGE_LENGTH: 2000,

  MAX_HISTORY_MESSAGES: 12,

  MAX_HISTORY_MESSAGE_LENGTH: 2000,

  MAX_CONTEXT_CHARACTERS: 12000,

  MAX_INFERENCE_ATTEMPTS: 1,

  LANGUAGE_CONSISTENCY_ENABLED: true,

  GRAMMAR_ENGINE_MODE: grammarEngineMode,

  // Backward compatibility with previous tests.
  GRAMMAR_ENGINE_ENABLED: grammarEngineMode !== 'off',
} as const;
