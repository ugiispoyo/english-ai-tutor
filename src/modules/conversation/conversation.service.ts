import { performance } from 'node:perf_hooks';

import { nvidiaClient } from '../../providers/nvidia.provider.js';

import { conversationModels } from './conversation.models.js';

import { conversationContextBuilder } from './conversation.context.js';

import { resolveConversationRoute } from './conversation.routing.js';

import { buildLanguageAwarePrompt } from './prompts/language-aware.prompt.js';

import { parseConversationResponse } from './conversation.response.js';

import { buildGrammarEvidencePrompt } from '../grammar/grammar.prompt.js';

import type { ConversationRoutingVersion } from './conversation.routing.js';

import type { LanguageDetectionResult } from '../language/language.types.js';

import type { GrammarDetectionResult } from '../grammar/grammar.types.js';

import type { TutorResponse } from './conversation.schema.js';

import type { ConversationInput, ConversationMetrics } from './conversation.types.js';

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

export class ConversationService {
  async generate(
    input: ConversationInput,

    signal?: AbortSignal,

    languageDetection?: LanguageDetectionResult,

    routingVersion: ConversationRoutingVersion = 'V7.2.1',

    grammarDetection?: GrammarDetectionResult,
  ): Promise<ConversationResult> {
    signal?.throwIfAborted();

    const startedAt = performance.now();

    // 1. Model configuration.

    const model = conversationModels.find((item) => item.id === input.model);

    if (!model) {
      throw new Error(`Unsupported conversation model: ${input.model}`);
    }

    // 2. Context and routing.

    const context = conversationContextBuilder.build(
      input.message,
      input.mode,
      input.history ?? [],
    );

    const routing = resolveConversationRoute(context, languageDetection, routingVersion);

    const activeGrammarDetection =
      routingVersion === 'V7.3' && routing.route === 'english' ? grammarDetection : undefined;

    // 3. Prompt construction.

    const basePrompt = buildLanguageAwarePrompt(input.mode, input.level, context, routing);

    const grammarGuidance = activeGrammarDetection
      ? buildGrammarEvidencePrompt(activeGrammarDetection)
      : '';

    const promptText = grammarGuidance
      ? `${basePrompt.prompt}\n\n${grammarGuidance}`
      : basePrompt.prompt;

    // 4. Provider configuration.

    const providerOptions =
      model.enableThinking === false
        ? {
            chat_template_kwargs: {
              enable_thinking: false,
            },
          }
        : {};

    signal?.throwIfAborted();

    // 5. Streaming state.

    let raw = '';
    let chunks = 0;

    let firstTokenAt: number | null = null;
    let lastTokenAt: number | null = null;

    let finishReason: string | null = null;

    let inputTokens: number | null = null;
    let outputTokens: number | null = null;

    // 6. Single NVIDIA inference.

    const inferenceStartedAt = performance.now();

    const stream = await nvidiaClient.chat.completions.create(
      {
        model: model.id,

        messages: [
          {
            role: 'system',
            content: promptText,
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

    // 7. Process streaming response.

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

    // 8. Response processor.

    const parsed = parseConversationResponse({
      raw,

      mode: input.mode,

      context,

      routing,

      languageDetection,

      grammarDetection: activeGrammarDetection,
    });

    const normalizedFields = [...parsed.normalizedFields];

    if (activeGrammarDetection) {
      normalizedFields.push(`Grammar status: ${activeGrammarDetection.status}`);
    }

    if (grammarGuidance) {
      normalizedFields.push('Grammar evidence injected');
    }

    // 9. Completeness.

    const complete = finishReason === 'stop';

    const data = complete ? parsed.data : null;

    const validationError =
      parsed.validationError ??
      (complete ? null : `Incomplete response: ${finishReason ?? 'unknown'}`);

    // 10. Metrics.

    const completedAt = performance.now();

    const totalTimeMs = completedAt - startedAt;

    const inferenceTimeMs = inferenceCompletedAt - inferenceStartedAt;

    const ttftMs = firstTokenAt === null ? null : firstTokenAt - inferenceStartedAt;

    const generationTimeMs =
      firstTokenAt !== null && lastTokenAt !== null ? lastTokenAt - firstTokenAt : null;

    const tokensPerSecond =
      outputTokens !== null && inferenceTimeMs > 0 ? outputTokens / (inferenceTimeMs / 1000) : null;

    const processingTimeMs = Math.max(0, totalTimeMs - inferenceTimeMs);

    const metrics: ConversationMetrics = {
      ttftMs: this.roundNullable(ttftMs),

      totalTimeMs: Math.round(totalTimeMs),

      generationTimeMs: this.roundNullable(generationTimeMs),

      inputTokens,

      outputTokens,

      tokensPerSecond: this.roundNullable(tokensPerSecond),

      chunks,

      responseCharacters: raw.length,

      speechWords: data ? this.countWords(data.speech) : null,

      promptCharacters: promptText.length,

      promptModules: basePrompt.modules,

      normalizedFields,

      processingTimeMs: this.round(processingTimeMs),
    };

    signal?.throwIfAborted();

    // 11. Final response.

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

  private countWords(value: string): number {
    const text = value.trim();

    return text.length === 0 ? 0 : text.split(/\s+/).length;
  }

  private round(value: number): number {
    return Number(value.toFixed(2));
  }

  private roundNullable(value: number | null): number | null {
    return value === null ? null : this.round(value);
  }
}

export const conversationService = new ConversationService();
