import test from 'node:test';
import assert from 'node:assert/strict';

import { languageBenchmarkDataset } from '../language.dataset.js';

import { languageBenchmark } from '../language.benchmark.js';

test('contains exactly 100 benchmark cases', () => {
  assert.equal(languageBenchmarkDataset.length, 100);
});

test('contains unique benchmark IDs', () => {
  const ids = languageBenchmarkDataset.map((item) => item.id);

  assert.equal(new Set(ids).size, 100);
});

test('contains the expected category distribution', () => {
  const categories = {
    english: 25,
    indonesian: 25,
    mixed: 20,
    unknown: 15,
    language_question: 15,
  };

  for (const [category, count] of Object.entries(categories)) {
    const actual = languageBenchmarkDataset.filter((item) => item.category === category).length;

    assert.equal(actual, count);
  }
});

test('confusion matrix includes every benchmark case', () => {
  const report = languageBenchmark.run();

  const total = Object.values(report.confusionMatrix)
    .flatMap((row) => Object.values(row))
    .reduce((sum, count) => sum + count, 0);

  assert.equal(total, 100);
});

test('reports all failures without excluding samples', () => {
  const report = languageBenchmark.run();

  assert.equal(report.summary.passed + report.summary.failed, 100);

  assert.equal(report.failedCases.length, report.summary.failed);
});

test('handles empty benchmark dataset', () => {
  const report = languageBenchmark.run([]);

  assert.equal(report.summary.total, 0);

  assert.equal(report.summary.accuracy, null);
});
