import { GrammarDetector } from './grammar.detector.js';

import { GRAMMAR_CONFIG } from './grammar.config.js';

import { grammarBenchmarkDataset } from './grammar.dataset.js';

import {
  negativeRegressionDataset,
  positiveRegressionDataset,
  safetyRegressionDataset,
} from './grammar.regression.dataset.js';

import type { GrammarBenchmarkCase, GrammarDetectionResult } from './grammar.types.js';

import type { GrammarEngineVersion } from './grammar.version.js';

export interface ComparisonCaseResult {
  test: GrammarBenchmarkCase;

  detection: GrammarDetectionResult;

  correctDecision: boolean;

  errorDetected: boolean;

  evidencePresent: boolean;

  falseCorrection: boolean;

  falseAcceptance: boolean;

  exactCorrection: boolean | null;
}

function percent(numerator: number, denominator: number): number | null {
  if (denominator === 0) {
    return null;
  }

  return Number(((numerator / denominator) * 100).toFixed(2));
}

function average(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  const sum = values.reduce((total, value) => total + value, 0);

  return Number((sum / values.length).toFixed(4));
}

function percentile(values: number[], quantile: number): number | null {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((a, b) => a - b);

  const index = Math.max(
    0,

    Math.ceil(sorted.length * quantile) - 1,
  );

  return sorted[index] ?? null;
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

function evaluateCase(
  detector: GrammarDetector,

  test: GrammarBenchmarkCase,
): ComparisonCaseResult {
  const detection = detector.detect(test.text, 'en');

  const predicted = detection.isCorrect;

  const errorDetected = !test.expectedCorrect && predicted === false;

  const falseCorrection = test.expectedCorrect && predicted === false;

  const falseAcceptance = !test.expectedCorrect && predicted === true;

  const exactCorrection =
    test.expectedCorrection === undefined
      ? null
      : Boolean(
          detection.suggestedSentence &&
          normalize(detection.suggestedSentence) === normalize(test.expectedCorrection),
        );

  return {
    test,

    detection,

    correctDecision: predicted !== null && predicted === test.expectedCorrect,

    errorDetected,

    evidencePresent: detection.errors.length > 0,

    falseCorrection,

    falseAcceptance,

    exactCorrection,
  };
}

function summarize(
  version: GrammarEngineVersion,

  results: ComparisonCaseResult[],
) {
  const incorrect = results.filter((item) => !item.test.expectedCorrect);

  const correct = results.filter((item) => item.test.expectedCorrect);

  const tp = incorrect.filter((item) => item.errorDetected).length;

  const fp = correct.filter((item) => item.falseCorrection).length;

  const fn = incorrect.length - tp;

  const confirmedCorrect = correct.filter((item) => item.detection.isCorrect === true).length;

  const falseAcceptance = incorrect.filter((item) => item.falseAcceptance).length;

  const withEvidence = incorrect.filter((item) => item.evidencePresent).length;

  const correctWithEvidence = correct.filter((item) => item.evidencePresent).length;

  const advisoryOnly = incorrect.filter(
    (item) => item.detection.isCorrect === null && item.evidencePresent,
  ).length;

  const noEvidence = incorrect.filter((item) => !item.evidencePresent).length;

  const decided = results.filter((item) => item.detection.isCorrect !== null);

  const correctDecisions = results.filter((item) => item.correctDecision).length;

  const detectedWithExactCorrection = incorrect.filter(
    (item) => item.errorDetected && item.exactCorrection === true,
  ).length;

  const detectedWithReference = incorrect.filter(
    (item) => item.errorDetected && item.test.expectedCorrection !== undefined,
  ).length;

  const incorrectWithReference = incorrect.filter(
    (item) => item.test.expectedCorrection !== undefined,
  ).length;

  const latencies = results.map((item) => item.detection.processingTimeMs);

  return {
    version,

    total: results.length,

    incorrectCases: incorrect.length,

    correctCases: correct.length,

    truePositive: tp,

    falsePositive: fp,

    falseNegative: fn,

    falseAcceptance,

    confirmedCorrect,

    errorPrecision: percent(tp, tp + fp),

    errorRecall: percent(tp, incorrect.length),

    errorF1: percent(2 * tp, 2 * tp + fp + fn),

    evidenceRecall: percent(withEvidence, incorrect.length),

    advisoryOnly,

    incorrectWithoutEvidence: noEvidence,

    correctWithEvidence,

    correctWithEvidenceRate: percent(correctWithEvidence, correct.length),

    falseCorrectionRate: percent(fp, correct.length),

    correctSentenceProtection: percent(correct.length - fp, correct.length),

    confirmedCorrectRecall: percent(confirmedCorrect, correct.length),

    exactCorrectionRate: percent(detectedWithExactCorrection, incorrectWithReference),

    exactCorrectionAmongDetected: percent(detectedWithExactCorrection, detectedWithReference),

    decisionCoverage: percent(decided.length, results.length),

    selectiveAccuracy: percent(correctDecisions, decided.length),

    endToEndAccuracy: percent(correctDecisions, results.length),

    abstained: results.length - decided.length,

    averageLatencyMs: average(latencies),

    p95LatencyMs: percentile(latencies, 0.95),

    maxLatencyMs: latencies.length > 0 ? Math.max(...latencies) : null,
  };
}

function evaluateDataset(
  detector: GrammarDetector,

  dataset: GrammarBenchmarkCase[],
) {
  const results = dataset.map((test) => evaluateCase(detector, test));

  return {
    summary: summarize(detector.getVersion(), results),

    results,

    falseCorrections: results.filter((item) => item.falseCorrection),

    falseAcceptances: results.filter((item) => item.falseAcceptance),

    missedDetections: results.filter((item) => !item.test.expectedCorrect && !item.errorDetected),

    incorrectSuggestions: results.filter(
      (item) => item.errorDetected && item.exactCorrection === false,
    ),
  };
}

function compareDecisions(
  baseline: ComparisonCaseResult[],

  expansion: ComparisonCaseResult[],
) {
  const previousById = new Map(baseline.map((item) => [item.test.id, item] as const));

  const recovered: string[] = [];

  const decisionRegressions: string[] = [];

  const correctionRegressions: string[] = [];

  const newEvidence: string[] = [];

  const preventedFalseCorrections: string[] = [];

  const newFalseCorrections: string[] = [];

  for (const current of expansion) {
    const previous = previousById.get(current.test.id);

    if (!previous) {
      continue;
    }

    if (!previous.correctDecision && current.correctDecision) {
      recovered.push(current.test.id);
    }

    if (previous.correctDecision && !current.correctDecision) {
      decisionRegressions.push(current.test.id);
    }

    if (previous.exactCorrection === true && current.exactCorrection !== true) {
      correctionRegressions.push(current.test.id);
    }

    if (!previous.evidencePresent && current.evidencePresent) {
      newEvidence.push(current.test.id);
    }

    if (previous.falseCorrection && !current.falseCorrection) {
      preventedFalseCorrections.push(current.test.id);
    }

    if (!previous.falseCorrection && current.falseCorrection) {
      newFalseCorrections.push(current.test.id);
    }
  }

  return {
    recovered,

    decisionRegressions,

    correctionRegressions,

    newEvidence,

    preventedFalseCorrections,

    newFalseCorrections,
  };
}

function evaluateRuleCoverage(results: ComparisonCaseResult[]) {
  const resultById = new Map(results.map((item) => [item.test.id, item] as const));

  const ruleIds = [...new Set(positiveRegressionDataset.map((item) => item.ruleId))];

  return ruleIds.map((ruleId) => {
    const positive = positiveRegressionDataset.filter((item) => item.ruleId === ruleId);

    const negative = negativeRegressionDataset.filter((item) => item.ruleId === ruleId);

    const evidenceFound = positive.filter((item) => {
      const result = resultById.get(item.id);

      return result?.detection.errors.some((error) => error.ruleId === ruleId) ?? false;
    }).length;

    const falseCorrections = negative.filter(
      (item) => resultById.get(item.id)?.falseCorrection === true,
    ).length;

    const exactCorrections = positive.filter(
      (item) => resultById.get(item.id)?.exactCorrection === true,
    ).length;

    const expectedBehaviorPassed = positive.filter((item) => {
      const result = resultById.get(item.id);

      if (!result) {
        return false;
      }

      const evidence = result.detection.errors.find((error) => error.ruleId === ruleId);

      if (!evidence) {
        return false;
      }

      if (item.advisory) {
        return (
          result.detection.isCorrect === null &&
          evidence.confidence < GRAMMAR_CONFIG.MIN_RULE_CONFIDENCE
        );
      }

      return result.errorDetected && result.exactCorrection === true;
    }).length;

    return {
      ruleId,

      type: positive[0]?.advisory ? 'advisory' : 'strong',

      positiveCases: positive.length,

      evidenceFound,

      evidenceRecall: percent(evidenceFound, positive.length),

      exactCorrections,

      expectedBehaviorPassed,

      expectedBehaviorRate: percent(expectedBehaviorPassed, positive.length),

      negativeCases: negative.length,

      falseCorrections,
    };
  });
}

function compareDataset(dataset: GrammarBenchmarkCase[]) {
  const baseline = evaluateDataset(
    new GrammarDetector('V1'),

    dataset,
  );

  const expansion = evaluateDataset(
    new GrammarDetector('V1.1'),

    dataset,
  );

  return {
    baseline,

    expansion,

    changes: compareDecisions(
      baseline.results,

      expansion.results,
    ),
  };
}

export function runGrammarComparison() {
  const original = compareDataset(grammarBenchmarkDataset);

  const negative = compareDataset(negativeRegressionDataset);

  const positive = compareDataset(positiveRegressionDataset);

  const safety = compareDataset(safetyRegressionDataset);

  const ruleCoverage = evaluateRuleCoverage([
    ...positive.expansion.results,

    ...negative.expansion.results,
  ]);

  return {
    generatedAt: new Date().toISOString(),

    versions: ['V1', 'V1.1'] as const,

    minRuleConfidence: GRAMMAR_CONFIG.MIN_RULE_CONFIDENCE,

    additionalNvidiaCalls: 0,

    suites: {
      original,
      negative,
      positive,
      safety,
    },

    ruleCoverage,
  };
}
