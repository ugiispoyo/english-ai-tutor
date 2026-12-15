import { performance } from 'node:perf_hooks';

import { nvidiaClient } from '../../providers/nvidia.provider.js';

import { conversationModels } from './conversation.models.js';

import { buildTutorPrompt } from './conversation.prompt.js';

import { conversationContextBuilder } from './conversation.context.js';

import { conversationValidator } from './conversation.validator.js';

import { conversationIdiomGuard } from './conversation.idiom-guard.js';

import { conversationComposer } from './conversation.composer.js';

import { tutorResponseSchema } from './conversation.schema.js';

import { languageConsistencyValidator } from '../language/language.consistency.js';

import type { LanguageDetectionResult } from '../language/language.types.js';

import type { ConversationContext } from './conversation.context.js';

import type { TutorResponse } from './conversation.schema.js';

import type {
  ConversationInput,
  ConversationMetrics,
  ConversationMode,
} from './conversation.types.js';

export interface ConversationResult {
  model: string;

  raw: string;

  data: TutorResponse | null;

  validJson: boolean;

  validSchema: boolean;

  finishReason: string | null;

  complete: boolean;

  validationError: string | null;

  metrics: ConversationMetrics;
}

interface ParsedResponse {
  data: TutorResponse | null;

  validJson: boolean;

  validSchema: boolean;

  validationError: string | null;

  normalizedFields: string[];
}

export class ConversationService {
  async generate(
    input: ConversationInput,
    signal?: AbortSignal,
    languageDetection?: LanguageDetectionResult,
  ): Promise<ConversationResult> {
    signal?.throwIfAborted();

    const startedAt = performance.now();

    // ==========================================
    // 1. MODEL CONFIGURATION
    // ==========================================

    const model = conversationModels.find((item) => item.id === input.model);

    if (!model) {
      throw new Error(`Unsupported conversation model: ${input.model}`);
    }

    // ==========================================
    // 2. BUILD CONVERSATION CONTEXT
    // ==========================================

    const context = conversationContextBuilder.build(
      input.message,
      input.mode,
      input.history ?? [],
    );

    // ==========================================
    // 3. BUILD MODULAR PROMPT
    // ==========================================

    const prompt = buildTutorPrompt(input.mode, input.level, context);

    // ==========================================
    // 4. PROVIDER OPTIONS
    // ==========================================

    const providerOptions =
      model.enableThinking === false
        ? {
            chat_template_kwargs: {
              enable_thinking: false,
            },
          }
        : {};

    signal?.throwIfAborted();

    // ==========================================
    // 5. STREAMING STATE
    // ==========================================

    let raw = '';

    let chunks = 0;

    let firstTokenAt: number | null = null;

    let lastTokenAt: number | null = null;

    let finishReason: string | null = null;

    let inputTokens: number | null = null;

    let outputTokens: number | null = null;

    // ==========================================
    // 6. NVIDIA INFERENCE
    // ==========================================

    const inferenceStartedAt = performance.now();

    const stream = await nvidiaClient.chat.completions.create(
      {
        model: model.id,

        messages: [
          {
            role: 'system',
            content: prompt.prompt,
          },

          ...(input.history ?? []),

          {
            role: 'user',
            content: input.message,
          },
        ],

        temperature: 0,

        max_tokens: 512,

        stream: true,

        response_format: {
          type: 'json_object',
        },

        ...providerOptions,
      },

      signal
        ? {
            signal,
          }
        : undefined,
    );

    // ==========================================
    // 7. PROCESS STREAM
    // ==========================================

    for await (const chunk of stream) {
      signal?.throwIfAborted();

      if (chunk.usage) {
        inputTokens = chunk.usage.prompt_tokens ?? inputTokens;

        outputTokens = chunk.usage.completion_tokens ?? outputTokens;
      }

      const choice = chunk.choices[0];

      if (!choice) {
        continue;
      }

      if (choice.finish_reason) {
        finishReason = choice.finish_reason;
      }

      const content = choice.delta?.content;

      if (typeof content !== 'string' || content.length === 0) {
        continue;
      }

      const receivedAt = performance.now();

      if (firstTokenAt === null) {
        firstTokenAt = receivedAt;
      }

      lastTokenAt = receivedAt;

      raw += content;

      chunks++;
    }

    const inferenceCompletedAt = performance.now();

    signal?.throwIfAborted();

    // ==========================================
    // 8. PARSE AND VALIDATE RESPONSE
    // ==========================================

    const parsed = this.parseResponse(raw, input.mode, context, languageDetection);

    // ==========================================
    // 9. CHECK RESPONSE COMPLETENESS
    // ==========================================

    const complete = finishReason === 'stop';

    const data = complete ? parsed.data : null;

    const validationError =
      parsed.validationError ??
      (complete ? null : `Incomplete response: ${finishReason ?? 'unknown'}`);

    // ==========================================
    // 10. PERFORMANCE METRICS
    // ==========================================

    const completedAt = performance.now();

    const totalTimeMs = completedAt - startedAt;

    const inferenceTimeMs = inferenceCompletedAt - inferenceStartedAt;

    const ttftMs = firstTokenAt === null ? null : firstTokenAt - inferenceStartedAt;

    const generationTimeMs =
      firstTokenAt !== null && lastTokenAt !== null ? lastTokenAt - firstTokenAt : null;

    const tokensPerSecond =
      outputTokens !== null && inferenceTimeMs > 0 ? outputTokens / (inferenceTimeMs / 1000) : null;

    const processingTimeMs = Math.max(0, totalTimeMs - inferenceTimeMs);

    const speechWords = data ? this.countWords(data.speech) : null;

    const metrics: ConversationMetrics = {
      ttftMs: this.roundNullable(ttftMs),

      totalTimeMs: Math.round(totalTimeMs),

      generationTimeMs: this.roundNullable(generationTimeMs),

      inputTokens,

      outputTokens,

      tokensPerSecond: this.roundNullable(tokensPerSecond),

      chunks,

      responseCharacters: raw.length,

      speechWords,

      promptCharacters: prompt.characters,

      promptModules: prompt.modules,

      normalizedFields: parsed.normalizedFields,

      processingTimeMs: this.round(processingTimeMs),
    };

    signal?.throwIfAborted();

    // ==========================================
    // 11. FINAL RESULT
    // ==========================================

    return {
      model: model.id,

      raw,

      data,

      validJson: parsed.validJson,

      validSchema: parsed.validSchema,

      finishReason,

      complete,

      validationError,

      metrics,
    };
  }

  // ==========================================
  // RESPONSE PARSER
  // ==========================================

  private parseResponse(
    raw: string,
    mode: ConversationMode,
    context: ConversationContext,
    languageDetection?: LanguageDetectionResult,
  ): ParsedResponse {
    let parsed: unknown;

    // ==========================================
    // 1. JSON PARSING
    // ==========================================

    try {
      parsed = JSON.parse(raw.trim()) as unknown;
    } catch (error: unknown) {
      return {
        data: null,

        validJson: false,

        validSchema: false,

        validationError: error instanceof Error ? error.message : 'Invalid JSON response',

        normalizedFields: [],
      };
    }

    // ==========================================
    // 2. LANGUAGE CONSISTENCY VALIDATION
    // Step 5.1
    // ==========================================

    const languageConsistency = languageDetection
      ? languageConsistencyValidator.validate(parsed, languageDetection)
      : {
          data: parsed,
          warnings: [],
        };

    // ==========================================
    // 3. COMPACT SCHEMA VALIDATION
    // ==========================================

    const compactValidation = conversationValidator.validate(languageConsistency.data, context);

    const normalizedFields = [
      ...languageConsistency.warnings,

      ...compactValidation.normalizedFields,
    ];

    if (!compactValidation.validSchema || compactValidation.data === null) {
      return {
        data: null,

        validJson: true,

        validSchema: false,

        validationError: compactValidation.validationError ?? 'Invalid compact response schema',

        normalizedFields,
      };
    }

    // ==========================================
    // 4. IDIOM CONTEXT GUARD
    // ==========================================

    const guarded = conversationIdiomGuard.apply(compactValidation.data, context, mode);

    normalizedFields.push(...guarded.warnings);

    // ==========================================
    // 5. COMPOSE FULL TUTOR RESPONSE
    // ==========================================

    const composed = conversationComposer.compose(guarded.data, mode);

    // ==========================================
    // 6. FINAL SCHEMA VALIDATION
    // ==========================================

    const validation = tutorResponseSchema.safeParse(composed);

    if (!validation.success) {
      return {
        data: null,

        validJson: true,

        validSchema: false,

        validationError: JSON.stringify(validation.error.issues),

        normalizedFields,
      };
    }

    // ==========================================
    // 7. RETURN VALID TUTOR RESPONSE
    // ==========================================

    return {
      data: validation.data,

      validJson: true,

      validSchema: true,

      validationError: null,

      normalizedFields,
    };
  }

  // ==========================================
  // UTILITIES
  // ==========================================

  private countWords(value: string): number {
    const text = value.trim();

    if (!text) {
      return 0;
    }

    return text.split(/\s+/).length;
  }

  private round(value: number): number {
    return Number(value.toFixed(2));
  }

  private roundNullable(value: number | null): number | null {
    return value === null ? null : this.round(value);
  }
}

export const conversationService = new ConversationService();
