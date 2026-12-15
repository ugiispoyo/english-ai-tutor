import { performance } from 'node:perf_hooks';

import { nvidiaClient } from '../../providers/nvidia.provider.js';

import { conversationModels } from './conversation.models.js';
import { buildTutorPrompt } from './conversation.prompt.js';
import { conversationComposer } from './conversation.composer.js';
import { conversationContextBuilder } from './conversation.context.js';
import { conversationValidator } from './conversation.validator.js';
import { tutorResponseSchema } from './conversation.schema.js';

import type { ConversationContext } from './conversation.context.js';

import type { TutorResponse } from './conversation.schema.js';

import { conversationIdiomGuard } from './conversation.idiom-guard.js';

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
  async generate(input: ConversationInput, signal?: AbortSignal): Promise<ConversationResult> {
    signal?.throwIfAborted();
    const config = conversationModels.find((item) => item.id === input.model);

    if (!config) {
      throw new Error('Unsupported conversation model');
    }

    const startedAt = performance.now();

    const context = conversationContextBuilder.build(
      input.message,
      input.mode,
      input.history ?? [],
    );

    const prompt = buildTutorPrompt(input.mode, input.level, context);

    const inferenceStartedAt = performance.now();

    let firstTokenAt: number | null = null;
    let lastTokenAt: number | null = null;

    let raw = '';
    let chunks = 0;

    let inputTokens: number | null = null;
    let outputTokens: number | null = null;

    let finishReason: string | null = null;

    const providerOptions =
      config.enableThinking === null
        ? {}
        : {
            chat_template_kwargs: {
              enable_thinking: config.enableThinking,
            },
          };

    const stream = await nvidiaClient.chat.completions.create(
      {
        model: config.id,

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
      signal ? { signal } : undefined,
    );

    for await (const chunk of stream) {
      signal?.throwIfAborted();
      const choice = chunk.choices?.[0];

      if (choice?.finish_reason) {
        finishReason = choice.finish_reason;
      }

      const content = choice?.delta?.content;

      if (content) {
        const now = performance.now();

        if (firstTokenAt === null) {
          firstTokenAt = now;
        }

        lastTokenAt = now;
        raw += content;
        chunks++;
      }

      if (chunk.usage) {
        inputTokens = chunk.usage.prompt_tokens;
        outputTokens = chunk.usage.completion_tokens;
      }
    }
    signal?.throwIfAborted();

    const inferenceCompletedAt = performance.now();

    const parsed = this.parseResponse(raw, input.mode, context);

    const completedAt = performance.now();

    const totalTimeMs = completedAt - startedAt;

    const inferenceTimeMs = inferenceCompletedAt - inferenceStartedAt;

    const processingTimeMs = totalTimeMs - inferenceTimeMs;

    const ttftMs = firstTokenAt !== null ? firstTokenAt - startedAt : null;

    const generationTimeMs =
      firstTokenAt !== null && lastTokenAt !== null ? lastTokenAt - firstTokenAt : null;

    const complete = finishReason === 'stop';

    return {
      model: config.id,

      raw,

      data: complete ? parsed.data : null,

      validJson: parsed.validJson,

      validSchema: parsed.validSchema,

      validationError:
        parsed.validationError ??
        (complete ? null : `Incomplete response: ${finishReason ?? 'unknown'}`),

      finishReason,

      complete,

      metrics: {
        ttftMs: this.round(ttftMs),

        totalTimeMs: Math.round(totalTimeMs),

        generationTimeMs: this.round(generationTimeMs),

        inputTokens,
        outputTokens,

        tokensPerSecond:
          outputTokens !== null && inferenceTimeMs > 0
            ? this.round(outputTokens / (inferenceTimeMs / 1000))
            : null,

        chunks,

        responseCharacters: raw.length,

        speechWords: complete && parsed.data ? parsed.data.speech.trim().split(/\s+/).length : null,

        promptCharacters: prompt.characters,

        promptModules: prompt.modules,

        normalizedFields: parsed.normalizedFields,

        processingTimeMs: Math.round(processingTimeMs * 100) / 100,
      },
    };
  }

  private parseResponse(
    raw: string,
    mode: ConversationMode,
    context: ConversationContext,
  ): ParsedResponse {
    let value: unknown;

    try {
      value = JSON.parse(raw.trim());
    } catch {
      return {
        data: null,
        validJson: false,
        validSchema: false,
        validationError: 'Invalid JSON response',
        normalizedFields: [],
      };
    }

    const compactValidation = conversationValidator.validate(value, context);

    if (!compactValidation.data) {
      return {
        data: null,
        validJson: true,
        validSchema: false,
        validationError: compactValidation.validationError,
        normalizedFields: compactValidation.normalizedFields,
      };
    }

    const guarded = conversationIdiomGuard.apply(compactValidation.data, context, mode);

    const composed = conversationComposer.compose(guarded.data, mode);

    const validation = tutorResponseSchema.safeParse(composed);

    if (!validation.success) {
      return {
        data: null,
        validJson: true,
        validSchema: false,
        validationError: JSON.stringify(validation.error.issues),
        normalizedFields: compactValidation.normalizedFields,
      };
    }

    return {
      data: validation.data,
      validJson: true,
      validSchema: true,
      validationError: null,
      normalizedFields: [...compactValidation.normalizedFields, ...guarded.warnings],
    };
  }

  private round(value: number | null): number | null {
    return value === null ? null : Math.round(value * 100) / 100;
  }
}

export const conversationService = new ConversationService();
