import { performance } from 'node:perf_hooks';
import { env } from '../../config/env.js';
import { nvidiaClient } from '../../providers/nvidia.provider.js';

import type { LanguagePair, TranslationInput, TranslationResult } from './translation.types.js';

export class TranslationService {
  async translate(input: TranslationInput): Promise<TranslationResult> {
    const { text, sourceLanguage, targetLanguage } = input;

    if (sourceLanguage === targetLanguage) {
      throw Object.assign(new Error('Source and target languages must be different'), {
        statusCode: 400,
        code: 'INVALID_LANGUAGE_PAIR',
      });
    }

    const languagePair: LanguagePair = sourceLanguage === 'en' ? 'en-id' : 'id-en';

    const startedAt = performance.now();

    let firstTokenAt: number | null = null;
    let lastTokenAt: number | null = null;

    let translated = '';
    let chunks = 0;

    let inputTokens: number | null = null;
    let outputTokens: number | null = null;
    let totalTokens: number | null = null;
    let finishReason: string | null = null;

    const stream = await nvidiaClient.chat.completions.create({
      model: env.NVIDIA_TRANSLATION_MODEL,

      messages: [
        {
          role: 'system',
          content: languagePair,
        },
        {
          role: 'user',
          content: text,
        },
      ],

      temperature: 0,
      max_tokens: 2048,
      stream: true,
    });

    for await (const chunk of stream) {
      const choice = chunk.choices?.[0];
      const content = choice?.delta?.content;

      if (choice?.finish_reason) {
        finishReason = choice.finish_reason;
      }

      if (content) {
        const now = performance.now();

        if (firstTokenAt === null) {
          firstTokenAt = now;
        }

        lastTokenAt = now;

        translated += content;
        chunks++;
      }

      if (chunk.usage) {
        inputTokens = chunk.usage.prompt_tokens;
        outputTokens = chunk.usage.completion_tokens;
        totalTokens = chunk.usage.total_tokens;
      }
    }

    const completedAt = performance.now();

    if (!translated.trim() || finishReason !== 'stop') {
      throw Object.assign(new Error('NVIDIA returned an empty or incomplete translation'), {
        statusCode: 502,
        code: 'INCOMPLETE_TRANSLATION',
      });
    }

    const ttftMs = firstTokenAt !== null ? firstTokenAt - startedAt : null;

    const totalTimeMs = completedAt - startedAt;

    const generationTimeMs =
      firstTokenAt !== null && lastTokenAt !== null ? lastTokenAt - firstTokenAt : null;

    const tokensPerSecond =
      outputTokens !== null && totalTimeMs > 0 ? outputTokens / (totalTimeMs / 1000) : null;

    return {
      model: env.NVIDIA_TRANSLATION_MODEL,

      original: text,
      translated: translated.trim(),

      sourceLanguage,
      targetLanguage,
      languagePair,

      metrics: {
        ttftMs: this.round(ttftMs),
        totalTimeMs: Math.round(totalTimeMs),
        generationTimeMs: this.round(generationTimeMs),

        inputTokens,
        outputTokens,
        totalTokens,

        tokensPerSecond: this.round(tokensPerSecond),

        chunks,
        characters: translated.trim().length,
      },
    };
  }

  private round(value: number | null): number | null {
    if (value === null) {
      return null;
    }

    return Math.round(value * 100) / 100;
  }
}

export const translationService = new TranslationService();
