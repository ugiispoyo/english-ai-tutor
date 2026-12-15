import { languageDetector } from './language.detector.js';

import { languageBenchmarkDataset } from './language.dataset.js';

import type { SupportedLanguage, LanguageBenchmarkCase } from './language.types.js';

const languages: SupportedLanguage[] = ['en', 'id', 'mixed', 'unknown'];

function percent(numerator: number, denominator: number): number | null {
  return denominator === 0 ? null : Number(((numerator / denominator) * 100).toFixed(2));
}

function average(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  return Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(4));
}

function percentile(values: number[], quantile: number): number | null {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((a, b) => a - b);

  const index = Math.max(0, Math.ceil(sorted.length * quantile) - 1);

  return sorted[index] ?? null;
}

export class LanguageBenchmark {
  run(dataset: LanguageBenchmarkCase[] = languageBenchmarkDataset) {
    const results = dataset.map((test) => {
      const detection = languageDetector.detect(test.text);

      return {
        ...test,

        actual: detection.language,

        passed: detection.language === test.expected,

        detection,
      };
    });

    const confusionMatrix: Record<SupportedLanguage, Record<SupportedLanguage, number>> = {
      en: { en: 0, id: 0, mixed: 0, unknown: 0 },
      id: { en: 0, id: 0, mixed: 0, unknown: 0 },
      mixed: { en: 0, id: 0, mixed: 0, unknown: 0 },
      unknown: { en: 0, id: 0, mixed: 0, unknown: 0 },
    };

    for (const result of results) {
      confusionMatrix[result.expected][result.actual]++;
    }

    const perLanguage = languages.map((language) => {
      const tp = results.filter(
        (item) => item.expected === language && item.actual === language,
      ).length;

      const fp = results.filter(
        (item) => item.expected !== language && item.actual === language,
      ).length;

      const fn = results.filter(
        (item) => item.expected === language && item.actual !== language,
      ).length;

      return {
        language,

        support: tp + fn,

        truePositive: tp,

        falsePositive: fp,

        falseNegative: fn,

        precision: percent(tp, tp + fp),

        recall: percent(tp, tp + fn),

        f1Score: percent(2 * tp, 2 * tp + fp + fn),
      };
    });

    const categories = [...new Set(results.map((item) => item.category))];

    const perCategory = categories.map((category) => {
      const items = results.filter((item) => item.category === category);

      const passed = items.filter((item) => item.passed).length;

      return {
        category,
        total: items.length,
        passed,
        accuracy: percent(passed, items.length),
      };
    });

    const highConfidence = results.filter((item) => item.detection.confidenceLevel === 'high');

    const highConfidenceCorrect = highConfidence.filter((item) => item.passed);

    const latencies = results.map((item) => item.detection.processingTimeMs);

    const passed = results.filter((item) => item.passed).length;

    const f1Scores = perLanguage
      .map((item) => item.f1Score)
      .filter((score): score is number => score !== null);

    return {
      summary: {
        total: results.length,
        passed,

        failed: results.length - passed,

        accuracy: percent(passed, results.length),

        macroF1: average(f1Scores),

        highConfidence: {
          total: highConfidence.length,

          correct: highConfidenceCorrect.length,

          incorrect: highConfidence.length - highConfidenceCorrect.length,

          accuracy: percent(highConfidenceCorrect.length, highConfidence.length),

          coverage: percent(highConfidence.length, results.length),
        },

        latency: {
          averageMs: average(latencies),

          p50Ms: percentile(latencies, 0.5),

          p95Ms: percentile(latencies, 0.95),

          maxMs: latencies.length > 0 ? Math.max(...latencies) : null,
        },
      },

      perLanguage,
      perCategory,
      confusionMatrix,

      failedCases: results.filter((item) => !item.passed),

      results,
    };
  }
}

export const languageBenchmark = new LanguageBenchmark();
