import { performance } from 'node:perf_hooks';

import { conversationService } from '../conversation/conversation.service.js';

import type { ConversationResult } from '../conversation/conversation.service.js';

import { TUTOR_CONFIG } from './tutor.config.js';

import { tutorIntentDetector } from './tutor.intent.js';

import { tutorFallbackBuilder } from './tutor.fallback.js';

import { executeWithDeadline } from './tutor.deadline.js';

import { TutorCancelledError, TutorDeadlineError } from './tutor.errors.js';

import { languageDetector } from '../language/language.detector.js';

import { detectGrammarForConversation } from '../grammar/grammar.selector.js';

import type {
  TutorApiResponse,
  TutorExecutionInput,
  TutorFallbackReason,
  TutorInferenceEngine,
  TutorIntent,
} from './tutor.types.js';

export class TutorOrchestrator {
  constructor(
    private readonly inferenceEngine: TutorInferenceEngine,
    private readonly deadlineMs: number = TUTOR_CONFIG.DEADLINE_MS,
  ) {}

  async execute(input: TutorExecutionInput): Promise<TutorApiResponse> {
    const startedAt = performance.now();

    const { body, requestId, signal } = input;

    if (signal?.aborted) {
      throw new TutorCancelledError();
    }

    const intent = tutorIntentDetector.detect(body.message);

    const languageDetection = TUTOR_CONFIG.LANGUAGE_CONSISTENCY_ENABLED
      ? languageDetector.detect(body.message)
      : undefined;

    const grammarDetection = detectGrammarForConversation(
      body.message,

      TUTOR_CONFIG.GRAMMAR_ENGINE_MODE,

      languageDetection,
    );

    let inferenceAttempts = 0;

    try {
      const result = await executeWithDeadline(
        (inferenceSignal) => {
          inferenceAttempts++;

          return this.inferenceEngine.generate(
            {
              model: TUTOR_CONFIG.MODEL,

              message: body.message,

              mode: body.mode,

              level: body.level,

              history: body.history,
            },

            inferenceSignal,

            languageDetection,

            TUTOR_CONFIG.ENGINE_VERSION,

            grammarDetection,
          );
        },
        this.deadlineMs,
        signal,
      );

      if (signal?.aborted) {
        throw new TutorCancelledError();
      }

      const reason = this.getInvalidReason(result);

      if (reason !== null || result.data === null) {
        if (process.env.TUTOR_DEBUG_VALIDATION === 'true') {
          console.warn(
            JSON.stringify(
              {
                event: 'tutor.validation_diagnostics',

                requestId,

                fallbackReason: reason ?? 'INVALID_SCHEMA',

                languageDetection: languageDetection
                  ? {
                      language: languageDetection.language,

                      confidence: languageDetection.confidence,

                      confidenceLevel: languageDetection.confidenceLevel,

                      scores: languageDetection.scores,
                    }
                  : null,

                validJson: result.validJson,

                validSchema: result.validSchema,

                complete: result.complete,

                finishReason: result.finishReason,

                validationError: result.validationError,

                normalizedFields: result.metrics.normalizedFields,

                raw: result.raw,

                // grammarDetection: grammarDetection
                //   ? {
                //       status: grammarDetection.status,

                //       confidence: grammarDetection.confidence,

                //       rules: grammarDetection.errors.map((error) => error.ruleId),

                //       protections: grammarDetection.protections.map((item) => item.ruleId),

                //       processingTimeMs: grammarDetection.processingTimeMs,
                //     }
                //   : null,
                grammarEngineMode: TUTOR_CONFIG.GRAMMAR_ENGINE_MODE,

                grammarDetection: grammarDetection
                  ? {
                      status: grammarDetection.status,

                      confidence: grammarDetection.confidence,

                      ruleIds: grammarDetection.errors.map((item) => item.ruleId),

                      protectionIds: grammarDetection.protections.map((item) => item.ruleId),
                    }
                  : null,
              },
              null,
              4,
            ),
          );
        }

        return this.createFallback(
          input,
          intent,
          reason ?? 'INVALID_SCHEMA',
          startedAt,
          inferenceAttempts,
          result,
        );
      }

      return {
        success: true,

        requestId,

        data: result.data,

        meta: {
          status: 'completed',

          engine: 'conversation',

          model: TUTOR_CONFIG.MODEL,

          engineVersion: TUTOR_CONFIG.ENGINE_VERSION,

          intent,

          fallback: false,

          fallbackReason: null,

          metrics: {
            totalTimeMs: this.elapsed(startedAt),

            deadlineMs: this.deadlineMs,

            inferenceAttempts,

            inference: result.metrics,
          },
        },
      };
    } catch (error: unknown) {
      if (error instanceof TutorCancelledError || signal?.aborted) {
        throw new TutorCancelledError();
      }

      const reason = this.classifyError(error);

      if (reason === null) {
        throw error;
      }

      return this.createFallback(input, intent, reason, startedAt, inferenceAttempts);
    }
  }

  private getInvalidReason(result: ConversationResult): TutorFallbackReason | null {
    if (!result.complete) {
      return 'INCOMPLETE_RESPONSE';
    }

    if (!result.validJson) {
      return 'INVALID_JSON';
    }

    if (!result.validSchema || result.data === null) {
      return 'INVALID_SCHEMA';
    }

    return null;
  }

  private classifyError(error: unknown): TutorFallbackReason | null {
    if (error instanceof TutorDeadlineError) {
      return 'DEADLINE_EXCEEDED';
    }

    if (!(error instanceof Error)) {
      return null;
    }

    const status = 'status' in error && typeof error.status === 'number' ? error.status : null;

    if (status === 429) {
      return 'PROVIDER_RATE_LIMIT';
    }

    if (status === 408 || status === 504 || error.name === 'APIConnectionTimeoutError') {
      return 'PROVIDER_TIMEOUT';
    }

    if (
      error.name === 'APIConnectionError' ||
      error.name === 'APIUserAbortError' ||
      (status !== null && status >= 400 && status <= 599)
    ) {
      return 'PROVIDER_ERROR';
    }

    if (error.message === 'Request timed out.') {
      return 'PROVIDER_TIMEOUT';
    }

    // Do not hide unexpected programming errors.
    return null;
  }

  private createFallback(
    input: TutorExecutionInput,
    intent: TutorIntent,
    reason: TutorFallbackReason,
    startedAt: number,
    inferenceAttempts: number,
    result?: ConversationResult,
  ): TutorApiResponse {
    return {
      success: true,

      requestId: input.requestId,

      data: tutorFallbackBuilder.build(input.body.mode, reason),

      meta: {
        status: 'degraded',

        engine: 'conversation',

        model: TUTOR_CONFIG.MODEL,

        engineVersion: TUTOR_CONFIG.ENGINE_VERSION,

        intent,

        fallback: true,

        fallbackReason: reason,

        metrics: {
          totalTimeMs: this.elapsed(startedAt),

          deadlineMs: this.deadlineMs,

          inferenceAttempts,

          ...(result ? { inference: result.metrics } : {}),
        },
      },
    };
  }

  private elapsed(startedAt: number): number {
    return Math.round(performance.now() - startedAt);
  }
}

export const tutorOrchestrator = new TutorOrchestrator(conversationService);
