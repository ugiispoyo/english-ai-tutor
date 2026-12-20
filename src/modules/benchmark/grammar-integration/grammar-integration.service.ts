import { performance } from 'node:perf_hooks';

import { conversationService } from '../../conversation/conversation.service.js';

import type { ConversationResult } from '../../conversation/conversation.service.js';

import { languageDetector } from '../../language/language.detector.js';

import { detectGrammarForConversation } from '../../grammar/grammar.selector.js';

import type { GrammarDetectionResult } from '../../grammar/grammar.types.js';

import type { GrammarEngineMode } from '../../grammar/grammar.version.js';

import { executeWithDeadline } from '../../tutor/tutor.deadline.js';

import { evaluateIntegration, summarizeIntegration } from './grammar-integration.evaluator.js';

import type { IntegrationResult } from './grammar-integration.evaluator.js';

import type { GrammarIntegrationCase } from './grammar-integration.dataset.js';

export const INTEGRATION_MODEL = 'nvidia/nemotron-3.5-lightning-30b-a3b' as const;

export const INTEGRATION_DEADLINE_MS = 8000;

export const INTEGRATION_CONFIGURATIONS: GrammarEngineMode[] = ['off', 'V1', 'V1.1'];

export interface IntegrationRunOptions {
  onProgress?: (results: IntegrationResult[], latest: IntegrationResult) => Promise<void> | void;
}

export class GrammarIntegrationService {
  async runCase(
    test: GrammarIntegrationCase,

    configuration: GrammarEngineMode,
  ): Promise<IntegrationResult> {
    const startedAt = performance.now();

    let response: ConversationResult | null = null;

    let grammarDetection: GrammarDetectionResult | null = null;

    let localLanguage = 'unknown';

    let inferenceAttempts = 0;

    let error: string | null = null;

    try {
      const language = languageDetector.detect(test.message);

      localLanguage = language.language;

      grammarDetection =
        detectGrammarForConversation(
          test.message,

          configuration,

          language,
        ) ?? null;

      response = await executeWithDeadline(
        (signal) => {
          inferenceAttempts++;

          return conversationService.generate(
            {
              model: INTEGRATION_MODEL,

              message: test.message,

              mode: 'bilingual',

              level: 'B1',

              history: [],
            },

            signal,

            language,

            'V7.3',

            grammarDetection ?? undefined,
          );
        },

        INTEGRATION_DEADLINE_MS,
      );
    } catch (caught: unknown) {
      error = caught instanceof Error ? caught.message : 'Unknown integration error';
    }

    const wallTimeMs = Math.round(performance.now() - startedAt);

    return evaluateIntegration({
      configuration,

      test,

      response,

      grammarDetection,

      localLanguage,

      wallTimeMs,

      inferenceAttempts,

      error,
    });
  }

  async run(
    dataset: GrammarIntegrationCase[],

    options: IntegrationRunOptions = {},
  ) {
    const results: IntegrationResult[] = [];

    const startedAt = new Date().toISOString();

    let consecutiveProviderFailures = 0;

    let stoppedReason: string | null = null;

    for (let caseIndex = 0; caseIndex < dataset.length; caseIndex++) {
      const test = dataset[caseIndex];

      const offset = caseIndex % INTEGRATION_CONFIGURATIONS.length;

      const order = [
        ...INTEGRATION_CONFIGURATIONS.slice(offset),

        ...INTEGRATION_CONFIGURATIONS.slice(0, offset),
      ];

      for (const configuration of order) {
        const result = await this.runCase(test, configuration);

        results.push(result);

        if (result.response === null) {
          consecutiveProviderFailures++;
        } else {
          consecutiveProviderFailures = 0;
        }

        await options.onProgress?.(results, result);

        if (consecutiveProviderFailures >= 3) {
          stoppedReason = 'Three consecutive provider or execution failures';

          break;
        }
      }

      if (stoppedReason !== null) {
        break;
      }
    }

    const expectedTotal = dataset.length * INTEGRATION_CONFIGURATIONS.length;

    const complete = results.length === expectedTotal;

    const summary = INTEGRATION_CONFIGURATIONS.map((configuration) =>
      summarizeIntegration(configuration, results, dataset.length),
    );

    const failedCases = results.filter(
      (item) => !item.passed || item.exactCorrection === false || !item.speechLengthPassed,
    );

    return {
      startedAt,

      finishedAt: new Date().toISOString(),

      model: INTEGRATION_MODEL,

      routingVersion: 'V7.3' as const,

      configurations: INTEGRATION_CONFIGURATIONS,

      deadlineMs: INTEGRATION_DEADLINE_MS,

      casesPerConfiguration: dataset.length,

      expectedTotal,

      completedTotal: results.length,

      complete,

      stoppedReason,

      summary,

      failedCases,

      results,
    };
  }
}

export const grammarIntegrationService = new GrammarIntegrationService();
