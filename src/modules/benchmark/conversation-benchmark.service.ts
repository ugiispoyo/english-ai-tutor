import { performance } from 'node:perf_hooks';

import { conversationService } from '../conversation/conversation.service.js';

import type { ConversationResult } from '../conversation/conversation.service.js';

import type { ConversationModelId } from '../conversation/conversation.models.js';

import { conversationBenchmarkDataset } from './conversation-benchmark.dataset.js';

interface CaseResult {
  id: string;
  category: string;
  message: string;
  reference: string;
  expectedCorrect: boolean | null;
  classificationPassed: boolean;
  idiomPassed: boolean | null;
  response: ConversationResult | null;
  error: string | null;
}

export class ConversationBenchmarkService {
  async run(model: ConversationModelId, limit = 40, caseIds?: string[]) {
    const startedAt = performance.now();

    const selectedDataset = caseIds?.length
      ? conversationBenchmarkDataset.filter((item) => caseIds.includes(item.id))
      : conversationBenchmarkDataset;

    const dataset = selectedDataset.slice(0, limit);

    const results: CaseResult[] = [];

    for (const item of dataset) {
      try {
        const response = await conversationService.generate({
          model,
          message: item.message,
          mode: 'bilingual',
          level: 'B1',
          history: item.history,
        });

        const usable = response.complete && response.validSchema;

        const classificationPassed = usable && response.data?.isCorrect === item.expectedCorrect;

        const idiomPassed =
          item.expectedIdiomContext !== undefined
            ? usable &&
              response.data?.idioms.some((idiom) => idiom.context === item.expectedIdiomContext) ===
                true
            : null;

        results.push({
          id: item.id,
          category: item.category,
          message: item.message,
          reference: item.reference,
          expectedCorrect: item.expectedCorrect,
          classificationPassed,
          idiomPassed,
          response,
          error: null,
        });
      } catch (error) {
        results.push({
          id: item.id,
          category: item.category,
          message: item.message,
          reference: item.reference,
          expectedCorrect: item.expectedCorrect,
          classificationPassed: false,
          idiomPassed: item.expectedIdiomContext !== undefined ? false : null,
          response: null,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    const successful = results.filter((item) => item.response !== null);

    const usable = results.filter((item) => item.response?.complete && item.response.validSchema);

    const grammarCases = results.filter((item) => item.expectedCorrect === false);

    const correctSentenceCases = results.filter((item) => item.expectedCorrect === true);

    const idiomCases = results.filter((item) => item.idiomPassed !== null);

    const latencies = successful.flatMap((item) =>
      item.response ? [item.response.metrics.totalTimeMs] : [],
    );

    const ttftValues = successful.flatMap((item) =>
      item.response?.metrics.ttftMs != null ? [item.response.metrics.ttftMs] : [],
    );

    const speechWords = usable.flatMap((item) =>
      item.response?.metrics.speechWords != null ? [item.response.metrics.speechWords] : [],
    );

    return {
      model,

      summary: {
        total: results.length,

        successful: successful.length,

        failed: results.length - successful.length,

        usableResponses: usable.length,

        successRate: this.percent(successful.length, results.length),

        validJsonRate: this.percent(
          results.filter((item) => item.response?.validJson).length,
          results.length,
        ),

        validSchemaRate: this.percent(
          results.filter((item) => item.response?.validSchema).length,
          results.length,
        ),

        usableResponseRate: this.percent(usable.length, results.length),

        grammarDetectionRate: this.percent(
          grammarCases.filter((item) => item.classificationPassed).length,
          grammarCases.length,
        ),

        correctSentenceRate: this.percent(
          correctSentenceCases.filter((item) => item.classificationPassed).length,
          correctSentenceCases.length,
        ),

        idiomContextRate: this.percent(
          idiomCases.filter((item) => item.idiomPassed).length,
          idiomCases.length,
        ),

        averageLatencyMs: this.average(latencies),

        p95LatencyMs: this.percentile(latencies, 0.95),

        averageTtftMs: this.average(ttftValues),

        averageSpeechWords: this.average(speechWords),

        voiceLengthPassRate: this.percent(
          speechWords.filter((value) => value <= 45).length,
          results.length,
        ),

        totalBenchmarkTimeMs: Math.round(performance.now() - startedAt),
      },

      results,
    };
  }

  private percent(numerator: number, denominator: number): number | null {
    return denominator > 0 ? this.round((numerator / denominator) * 100) : null;
  }

  private average(values: number[]): number | null {
    if (!values.length) {
      return null;
    }

    const total = values.reduce((sum, value) => sum + value, 0);

    return this.round(total / values.length);
  }

  private percentile(values: number[], percentile: number): number | null {
    if (!values.length) {
      return null;
    }

    const sorted = [...values].sort((a, b) => a - b);

    const index = Math.ceil(sorted.length * percentile) - 1;

    return sorted[Math.max(0, index)];
  }

  private round(value: number): number {
    return Math.round(value * 100) / 100;
  }
}

export const conversationBenchmarkService = new ConversationBenchmarkService();
