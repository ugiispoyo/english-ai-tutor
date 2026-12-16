import test from 'node:test';
import assert from 'node:assert/strict';

import { runGrammarComparison } from '../grammar.comparison.js';

const report = runGrammarComparison();

test('evaluates both versions', () => {
  assert.deepEqual(
    report.versions,

    ['V1', 'V1.1'],
  );
});

test('preserves original benchmark size', () => {
  assert.equal(report.suites.original.baseline.summary.total, 150);

  assert.equal(report.suites.original.expansion.summary.total, 150);
});

test('preserves historical V1 decision metrics', () => {
  const baseline = report.suites.original.baseline.summary;

  assert.equal(baseline.truePositive, 53);

  assert.equal(baseline.falsePositive, 0);

  assert.equal(baseline.falseNegative, 22);

  assert.equal(baseline.confirmedCorrect, 5);

  assert.equal(baseline.abstained, 92);
});

test('evaluates all negative regression cases', () => {
  const result = report.suites.negative.expansion.summary;

  assert.equal(result.total, 36);

  assert.equal(result.correctCases, 36);

  assert.equal(result.incorrectCases, 0);

  assert.equal(result.errorRecall, null);
});

test('evaluates all positive regression cases', () => {
  const result = report.suites.positive.expansion.summary;

  assert.equal(result.total, 24);

  assert.equal(result.incorrectCases, 24);

  assert.equal(result.correctCases, 0);

  assert.equal(result.falseCorrectionRate, null);
});

test('preserves missed detections in recall denominator', () => {
  const result = report.suites.original.expansion.summary;

  assert.equal(
    result.truePositive + result.falseNegative,

    result.incorrectCases,
  );
});

test('does not count advisory evidence as definite detection', () => {
  const result = report.suites.positive.expansion.summary;

  assert.ok(result.advisoryOnly > 0);

  assert.ok(result.evidenceRecall !== null && result.errorRecall !== null);

  assert.ok(result.evidenceRecall > result.errorRecall);
});

test('does not regress previously correct decisions', () => {
  assert.deepEqual(
    report.suites.original.changes.decisionRegressions,

    [],
  );
});

test('does not regress existing reference corrections', () => {
  assert.deepEqual(
    report.suites.original.changes.correctionRegressions,

    [],
  );
});

test('evaluates all twelve expansion rules', () => {
  assert.equal(
    report.ruleCoverage.length,

    12,
  );
});

test('preserves the original confidence threshold', () => {
  assert.equal(
    report.minRuleConfidence,

    0.85,
  );
});

test('runs without additional NVIDIA requests', () => {
  assert.equal(
    report.additionalNvidiaCalls,

    0,
  );
});
