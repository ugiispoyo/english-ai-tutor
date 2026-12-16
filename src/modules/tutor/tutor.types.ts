import type { ConversationInput, ConversationMetrics } from '../conversation/conversation.types.js';

import type { ConversationResult } from '../conversation/conversation.service.js';

import type { TutorResponse } from '../conversation/conversation.schema.js';

import type { TutorRequest } from './tutor.schema.js';

import type { LanguageDetectionResult } from '../language/language.types.js';

import type { ConversationRoutingVersion } from '../conversation/conversation.routing.js';

import type { GrammarDetectionResult } from '../grammar/grammar.types.js';

export type TutorIntent = 'conversation' | 'translation' | 'language_question';

export type TutorStatus = 'completed' | 'degraded';

export type TutorFallbackReason =
  | 'DEADLINE_EXCEEDED'
  | 'PROVIDER_TIMEOUT'
  | 'PROVIDER_RATE_LIMIT'
  | 'PROVIDER_ERROR'
  | 'INVALID_JSON'
  | 'INVALID_SCHEMA'
  | 'INCOMPLETE_RESPONSE';

export interface TutorData extends Omit<TutorResponse, 'detectedLanguage'> {
  detectedLanguage: 'en' | 'id' | 'mixed' | null;
}

export interface TutorMetrics {
  totalTimeMs: number;
  deadlineMs: number;
  inferenceAttempts: number;

  inference?: ConversationMetrics;
}

export interface TutorMeta {
  status: TutorStatus;

  engine: 'conversation';

  model: string;

  engineVersion: string;

  intent: TutorIntent;

  fallback: boolean;

  fallbackReason: TutorFallbackReason | null;

  metrics: TutorMetrics;
}

export interface TutorApiResponse {
  success: true;

  requestId: string;

  data: TutorData;

  meta: TutorMeta;
}

export interface TutorExecutionInput {
  requestId: string;

  body: TutorRequest;

  signal?: AbortSignal;
}

export interface TutorInferenceEngine {
  generate(
    input: ConversationInput,

    signal?: AbortSignal,

    languageDetection?: LanguageDetectionResult,

    routingVersion?: ConversationRoutingVersion,

    grammarDetection?: GrammarDetectionResult,
  ): Promise<ConversationResult>;
}
