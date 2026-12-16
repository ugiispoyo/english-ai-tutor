import test from 'node:test';

import assert from 'node:assert/strict';

import { grammarBenchmarkDataset } from '../grammar.dataset.js';

import { grammarBenchmark } from '../grammar.benchmark.js';

test('contains exactly 150 grammar cases', () => {
  assert.equal(grammarBenchmarkDataset.length, 150);
});

test('contains 75 incorrect sentences', () => {
  assert.equal(
    grammarBenchmarkDataset.filter((item) => !item.expectedCorrect).length,

    75,
  );
});

test('contains 75 correct sentences', () => {
  assert.equal(
    grammarBenchmarkDataset.filter((item) => item.expectedCorrect).length,

    75,
  );
});

test('contains unique case IDs', () => {
  const ids = grammarBenchmarkDataset.map((item) => item.id);

  assert.equal(new Set(ids).size, 150);
});

test('every incorrect sentence has a reference correction', () => {
  const incorrect = grammarBenchmarkDataset.filter((item) => !item.expectedCorrect);

  assert.ok(incorrect.every((item) => Boolean(item.expectedCorrection?.trim())));
});

test('preserves abstentions in benchmark denominator', () => {
  const report = grammarBenchmark.run();

  assert.equal(report.summary.total, 150);

  assert.equal(
    report.summary.truePositive + report.summary.falseNegative,

    report.summary.incorrectCases,
  );

  assert.equal(
    report.falseCorrections.length,

    report.summary.falsePositive,
  );
});

test('handles empty benchmark data', () => {
  const report = grammarBenchmark.run([]);

  assert.equal(report.summary.total, 0);

  assert.equal(report.summary.errorRecall, null);

  assert.equal(report.summary.decisionCoverage, null);
});
