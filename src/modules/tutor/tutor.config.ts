import type { ConversationModelId } from '../conversation/conversation.models.js';

export const TUTOR_CONFIG = {
  ENGINE_VERSION: 'V7.2.1',

  LANGUAGE_CONSISTENCY_ENABLED: true,

  MODEL: 'nvidia/nemotron-3.5-lightning-30b-a3b' satisfies ConversationModelId,

  DEFAULT_MODE: 'bilingual',

  DEFAULT_LEVEL: 'B1',

  DEADLINE_MS: 8000,

  MAX_MESSAGE_LENGTH: 2000,

  MAX_HISTORY_MESSAGES: 12,

  MAX_HISTORY_MESSAGE_LENGTH: 2000,

  MAX_CONTEXT_CHARACTERS: 12000,

  MAX_INFERENCE_ATTEMPTS: 1,
} as const;
