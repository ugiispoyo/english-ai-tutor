import { grammarBenchmarkDataset } from './grammar.dataset.js';

import { grammarDetector } from './grammar.detector.js';

import type { GrammarBenchmarkCase } from './grammar.types.js';

function percentage(passed: number, total: number): number | null {
  return total === 0 ? null : Number(((passed / total) * 100).toFixed(2));
}

function average(values: number[]): number | null {
  return values.length === 0
    ? null
    : Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(4));
}

function percentile(values: number[], quantile: number): number | null {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((a, b) => a - b);

  return sorted[Math.max(0, Math.ceil(sorted.length * quantile) - 1)];
}

function normalize(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?]+$/, '');
}

export class GrammarBenchmark {
  run(dataset: GrammarBenchmarkCase[] = grammarBenchmarkDataset) {
    const results = dataset.map((test) => {
      const detection = grammarDetector.detect(test.text, 'en');

      const predicted = detection.isCorrect;

      const decided = predicted !== null;

      const passed = decided && predicted === test.expectedCorrect;

      const falseCorrection = test.expectedCorrect && predicted === false;

      const missedDetection = !test.expectedCorrect && predicted !== false;

      const exactCorrection =
        test.expectedCorrection === undefined
          ? null
          : Boolean(
              detection.suggestedSentence &&
              normalize(detection.suggestedSentence) === normalize(test.expectedCorrection),
            );

      return {
        ...test,

        detection,

        predicted,

        decided,

        passed,

        falseCorrection,

        missedDetection,

        exactCorrection,
      };
    });

    const incorrect = results.filter((item) => !item.expectedCorrect);

    const correct = results.filter((item) => item.expectedCorrect);

    const decided = results.filter((item) => item.decided);

    const abstained = results.filter((item) => !item.decided);

    const tp = incorrect.filter((item) => item.predicted === false).length;

    const fp = correct.filter((item) => item.predicted === false).length;

    const fn = incorrect.length - tp;

    const confirmedCorrect = correct.filter((item) => item.predicted === true).length;

    const falseAcceptance = incorrect.filter((item) => item.predicted === true).length;

    const exact = incorrect.filter((item) => item.exactCorrection === true).length;

    const latencies = results.map((item) => item.detection.processingTimeMs);

    const categories = [...new Set(results.map((item) => item.category))];

    const perCategory = categories.map((category) => {
      const items = results.filter((item) => item.category === category);

      const errors = items.filter((item) => !item.expectedCorrect);

      const valid = items.filter((item) => item.expectedCorrect);

      const detectedErrors = errors.filter((item) => item.predicted === false).length;

      const falseCorrections = valid.filter((item) => item.falseCorrection).length;

      return {
        category,

        total: items.length,

        incorrectCases: errors.length,

        detectedErrors,

        errorRecall: percentage(detectedErrors, errors.length),

        falseCorrections,

        falseCorrectionRate: percentage(falseCorrections, valid.length),

        abstained: items.filter((item) => !item.decided).length,
      };
    });

    return {
      summary: {
        total: results.length,

        incorrectCases: incorrect.length,

        correctCases: correct.length,

        truePositive: tp,

        falsePositive: fp,

        falseNegative: fn,

        falseAcceptance,

        confirmedCorrect,

        errorPrecision: percentage(tp, tp + fp),

        errorRecall: percentage(tp, incorrect.length),

        errorF1: percentage(2 * tp, 2 * tp + fp + fn),

        falseCorrectionRate: percentage(fp, correct.length),

        correctSentenceProtection: percentage(correct.length - fp, correct.length),

        confirmedCorrectRecall: percentage(confirmedCorrect, correct.length),

        exactCorrectionRate: percentage(exact, incorrect.length),

        exactCorrectionAmongDetected: percentage(exact, tp),

        decisionCoverage: percentage(decided.length, results.length),

        selectiveAccuracy: percentage(decided.filter((item) => item.passed).length, decided.length),

        endToEndAccuracy: percentage(results.filter((item) => item.passed).length, results.length),

        abstained: abstained.length,

        latency: {
          averageMs: average(latencies),

          p95Ms: percentile(latencies, 0.95),

          maxMs: latencies.length > 0 ? Math.max(...latencies) : null,
        },
      },

      perCategory,

      falseCorrections: results.filter((item) => item.falseCorrection),

      missedDetections: results.filter((item) => item.missedDetection),

      incorrectSuggestions: incorrect.filter(
        (item) => item.predicted === false && item.exactCorrection === false,
      ),

      results,
    };
  }
}

export const grammarBenchmark = new GrammarBenchmark();
