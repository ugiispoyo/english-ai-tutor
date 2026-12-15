import { performance } from 'node:perf_hooks';

import { translationService } from '../translation/translation.service.js';
import type { TranslationMetrics } from '../translation/translation.types.js';
import { benchmarkDataset } from './benchmark.dataset.js';

interface BenchmarkResult {
  id: string;
  category: string;
  status: 'success' | 'failed';
  original: string;
  expected: string;
  actual: string | null;
  languagePair: string;
  metrics: TranslationMetrics | null;
  error: string | null;
}

export class BenchmarkService {
  async run() {
    const startedAt = performance.now();

    const results: BenchmarkResult[] = [];

    for (const item of benchmarkDataset) {
      try {
        const result = await translationService.translate({
          text: item.text,
          sourceLanguage: item.sourceLanguage,
          targetLanguage: item.targetLanguage,
        });

        results.push({
          id: item.id,
          category: item.category,
          status: 'success',
          original: item.text,
          expected: item.expected,
          actual: result.translated,
          languagePair: result.languagePair,
          metrics: result.metrics,
          error: null,
        });
      } catch (error) {
        results.push({
          id: item.id,
          category: item.category,
          status: 'failed',
          original: item.text,
          expected: item.expected,
          actual: null,
          languagePair: `${item.sourceLanguage}-${item.targetLanguage}`,
          metrics: null,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    const successful = results.filter((item) => item.status === 'success');

    const failed = results.filter((item) => item.status === 'failed');

    const latencies = successful.flatMap((item) =>
      item.metrics ? [item.metrics.totalTimeMs] : [],
    );

    const ttftValues = successful.flatMap((item) =>
      item.metrics?.ttftMs != null ? [item.metrics.ttftMs] : [],
    );

    const tokenSpeeds = successful.flatMap((item) =>
      item.metrics?.tokensPerSecond != null ? [item.metrics.tokensPerSecond] : [],
    );

    return {
      summary: {
        total: results.length,
        successful: successful.length,
        failed: failed.length,

        successRate: this.round((successful.length / results.length) * 100),

        averageLatencyMs: this.average(latencies),

        minLatencyMs: latencies.length > 0 ? Math.min(...latencies) : null,

        maxLatencyMs: latencies.length > 0 ? Math.max(...latencies) : null,

        p95LatencyMs: this.percentile(latencies, 0.95),

        averageTtftMs: this.average(ttftValues),

        averageTokensPerSecond: this.average(tokenSpeeds),

        totalBenchmarkTimeMs: Math.round(performance.now() - startedAt),
      },

      results,
    };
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

    const index = Math.ceil(percentile * sorted.length) - 1;

    return sorted[Math.max(0, index)];
  }

  private round(value: number): number {
    return Math.round(value * 100) / 100;
  }
}

export const benchmarkService = new BenchmarkService();
