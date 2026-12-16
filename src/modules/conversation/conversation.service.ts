import { performance } from 'node:perf_hooks';

import { nvidiaClient } from '../../providers/nvidia.provider.js';

import { conversationModels } from './conversation.models.js';

import { conversationContextBuilder } from './conversation.context.js';

import { resolveConversationRoute } from './conversation.routing.js';

import { buildLanguageAwarePrompt } from './prompts/language-aware.prompt.js';

import { parseConversationResponse } from './conversation.response.js';

import type { ConversationRoutingVersion } from './conversation.routing.js';

import type { LanguageDetectionResult } from '../language/language.types.js';

import type { TutorResponse } from './conversation.schema.js';

import type { ConversationInput, ConversationMetrics } from './conversation.types.js';

import { buildGrammarEvidencePrompt } from '../grammar/grammar.prompt.js';

import type { GrammarDetectionResult } from '../grammar/grammar.types.js';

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

    // ==========================================
    // 1. MODEL CONFIGURATION
    // ==========================================

    const model = conversationModels.find((item) => item.id === input.model);

    if (!model) {
      throw new Error(`Unsupported conversation model: ${input.model}`);
    }

    // ==========================================
    // 2. CONVERSATION CONTEXT
    // ==========================================

    const context = conversationContextBuilder.build(
      input.message,

      input.mode,

      input.history ?? [],
    );

    // ==========================================
    // 3. LANGUAGE-AWARE ROUTING
    // ==========================================

    const routing = resolveConversationRoute(
      context,

      languageDetection,

      routingVersion,
    );

    // ==========================================
    // 4. PROMPT GENERATION
    // ==========================================

    const basePrompt = buildLanguageAwarePrompt(
      input.mode,

      input.level,

      context,

      routing,
    );

    const grammarGuidance =
      routingVersion === 'V7.3' && routing.route === 'english' && grammarDetection
        ? buildGrammarEvidencePrompt(grammarDetection)
        : '';

    const promptText = grammarGuidance
      ? [basePrompt.prompt, grammarGuidance].join('\n\n')
      : basePrompt.prompt;

    const prompt = {
      ...basePrompt,

      prompt: promptText,

      characters: promptText.length,
    };

    // ==========================================
    // 5. PROVIDER OPTIONS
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
    // 6. STREAMING STATE
    // ==========================================

    let raw = '';

    let chunks = 0;

    let firstTokenAt: number | null = null;

    let lastTokenAt: number | null = null;

    let finishReason: string | null = null;

    let inputTokens: number | null = null;

    let outputTokens: number | null = null;

    // ==========================================
    // 7. NVIDIA INFERENCE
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
    // 8. PROCESS STREAM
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
    // 9. RESPONSE PROCESSOR
    // ==========================================

    const parsed = parseConversationResponse({
      raw,

      mode: input.mode,

      context,

      routing,

      languageDetection,

      grammarDetection:
        routingVersion === 'V7.3' && routing.route === 'english' ? grammarDetection : undefined,
    });

    // ==========================================
    // 10. COMPLETENESS
    // ==========================================

    const complete = finishReason === 'stop';

    const data = complete ? parsed.data : null;

    const validationError =
      parsed.validationError ??
      (complete ? null : `Incomplete response: ${finishReason ?? 'unknown'}`);

    // ==========================================
    // 11. PERFORMANCE METRICS
    // ==========================================

    const completedAt = performance.now();

    const totalTimeMs = completedAt - startedAt;

    const inferenceTimeMs = inferenceCompletedAt - inferenceStartedAt;

    const ttftMs = firstTokenAt === null ? null : firstTokenAt - inferenceStartedAt;

    const generationTimeMs =
      firstTokenAt !== null && lastTokenAt !== null ? lastTokenAt - firstTokenAt : null;

    const tokensPerSecond =
      outputTokens !== null && inferenceTimeMs > 0 ? outputTokens / (inferenceTimeMs / 1000) : null;

    const processingTimeMs = Math.max(
      0,

      totalTimeMs - inferenceTimeMs,
    );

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
    // 12. FINAL RESULT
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
