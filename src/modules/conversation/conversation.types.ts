import type { ConversationModelId } from './conversation.models.js';

import type { PromptModule } from './conversation.prompt.js';

export type ConversationMode = 'english' | 'bilingual';

export type EnglishLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ConversationInput {
  model: ConversationModelId;
  message: string;
  mode: ConversationMode;
  level: EnglishLevel;
  history?: ConversationMessage[];
}

export interface ConversationMetrics {
  ttftMs: number | null;
  totalTimeMs: number;
  generationTimeMs: number | null;

  inputTokens: number | null;
  outputTokens: number | null;
  tokensPerSecond: number | null;

  chunks: number;
  responseCharacters: number;
  speechWords: number | null;

  promptCharacters: number;
  promptModules: PromptModule[];
  normalizedFields: string[];
  processingTimeMs: number;
}
