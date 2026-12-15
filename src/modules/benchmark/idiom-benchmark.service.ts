import { performance } from 'node:perf_hooks';

import { idiomService } from '../idiom/idiom.service.js';
import { idiomBenchmarkDataset } from './idiom-benchmark.dataset.js';

export class IdiomBenchmarkService {
  run() {
    const startedAt = performance.now();

    let truePositive = 0;
    let falsePositive = 0;
    let falseNegative = 0;

    let correctContexts = 0;
    let totalMatchedContexts = 0;
    let ambiguousPredictions = 0;

    const results = idiomBenchmarkDataset.map((item) => {
      const result = idiomService.detect(item.text);

      const actual = result.idioms.map((match) => ({
        id: match.id,
        context: match.context,
      }));

      const usedIndexes = new Set<number>();

      for (const expected of item.expected) {
        const index = actual.findIndex(
          (match, index) => match.id === expected.id && !usedIndexes.has(index),
        );

        if (index === -1) {
          falseNegative++;
          continue;
        }

        usedIndexes.add(index);
        truePositive++;
        totalMatchedContexts++;

        if (actual[index].context === expected.context) {
          correctContexts++;
        }
      }

      falsePositive += actual.length - usedIndexes.size;

      ambiguousPredictions += actual.filter((match) => match.context === 'ambiguous').length;

      const detectionPassed =
        actual.length === item.expected.length &&
        actual.every((match, index) => match.id === item.expected[index]?.id);

      const contextPassed =
        detectionPassed &&
        actual.every((match, index) => match.context === item.expected[index]?.context);

      return {
        id: item.id,
        text: item.text,
        expected: item.expected,
        actual,
        detectionPassed,
        contextPassed,
        metrics: result.metrics,
      };
    });

    const precision = this.divide(truePositive, truePositive + falsePositive);

    const recall = this.divide(truePositive, truePositive + falseNegative);

    const f1 = this.divide(2 * precision * recall, precision + recall);

    const latencies = results.map((item) => item.metrics.processingTimeMs).sort((a, b) => a - b);

    const totalLatency = latencies.reduce((sum, value) => sum + value, 0);

    return {
      summary: {
        total: results.length,

        detectionPassed: results.filter((item) => item.detectionPassed).length,

        contextPassed: results.filter((item) => item.contextPassed).length,

        truePositive,
        falsePositive,
        falseNegative,

        precision: this.round(precision * 100),

        recall: this.round(recall * 100),

        f1Score: this.round(f1 * 100),

        contextAccuracy:
          totalMatchedContexts > 0
            ? this.round((correctContexts / totalMatchedContexts) * 100)
            : null,

        ambiguousPredictions,

        averageLatencyMs: this.round(totalLatency / results.length),

        minLatencyMs: latencies[0],

        maxLatencyMs: latencies[latencies.length - 1],

        p95LatencyMs: latencies[Math.ceil(latencies.length * 0.95) - 1],

        totalBenchmarkTimeMs: this.round(performance.now() - startedAt),
      },

      results,
    };
  }

  private divide(numerator: number, denominator: number): number {
    return denominator > 0 ? numerator / denominator : 0;
  }

  private round(value: number): number {
    return Math.round(value * 10000) / 10000;
  }
}

export const idiomBenchmarkService = new IdiomBenchmarkService();
