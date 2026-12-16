import test from 'node:test';
import assert from 'node:assert/strict';

import { GrammarDetector, grammarDetector, grammarDetectorV11 } from '../grammar.detector.js';

import { GRAMMAR_CONFIG } from '../grammar.config.js';

import { grammarBenchmarkDataset } from '../grammar.dataset.js';

import {
  negativeRegressionDataset,
  positiveRegressionDataset,
  safetyRegressionDataset,
  grammarRegressionDataset,
} from '../grammar.regression.dataset.js';

import { buildGrammarEvidencePrompt } from '../grammar.prompt.js';

const baseline = new GrammarDetector('V1');

const expansion = new GrammarDetector('V1.1');

// ==========================================
// 1. VERSION CONFIGURATION
// ==========================================

test('keeps the minimum rule confidence unchanged', () => {
  assert.equal(GRAMMAR_CONFIG.MIN_RULE_CONFIDENCE, 0.85);
});

test('preserves default V1 detector', () => {
  assert.equal(grammarDetector.getVersion(), 'V1');
});

test('exports explicit V1.1 detector', () => {
  assert.equal(grammarDetectorV11.getVersion(), 'V1.1');
});

// ==========================================
// 2. DATASET VALIDATION
// ==========================================

test('contains 36 negative regression cases', () => {
  assert.equal(negativeRegressionDataset.length, 36);
});

test('contains 24 positive regression cases', () => {
  assert.equal(positiveRegressionDataset.length, 24);
});

test('contains 10 safety regression cases', () => {
  assert.equal(safetyRegressionDataset.length, 10);
});

test('contains unique regression case IDs', () => {
  const ids = [...grammarRegressionDataset, ...safetyRegressionDataset].map((item) => item.id);

  assert.equal(new Set(ids).size, ids.length);
});

// ==========================================
// 3. POSITIVE REGRESSION
// ==========================================

for (const item of positiveRegressionDataset) {
  test(`${item.id}: detects ${item.ruleId}`, () => {
    const result = expansion.detect(item.text, 'en');

    const evidence = result.errors.find((error) => error.ruleId === item.ruleId);

    assert.ok(evidence, `Missing evidence for ${item.ruleId}`);

    assert.equal(item.text.slice(evidence.startIndex, evidence.endIndex), evidence.original);

    if (item.advisory) {
      assert.equal(result.status, 'uncertain');

      assert.equal(result.isCorrect, null);

      assert.equal(result.suggestedSentence, null);

      assert.ok(evidence.confidence < GRAMMAR_CONFIG.MIN_RULE_CONFIDENCE);

      return;
    }

    assert.equal(result.status, 'incorrect');

    assert.equal(result.isCorrect, false);

    assert.equal(result.suggestedSentence, item.expectedCorrection);

    assert.ok(evidence.confidence >= GRAMMAR_CONFIG.MIN_RULE_CONFIDENCE);
  });
}

// ==========================================
// 4. NEGATIVE REGRESSION
// ==========================================

for (const item of negativeRegressionDataset) {
  test(`${item.id}: avoids false correction`, () => {
    const result = expansion.detect(item.text, 'en');

    assert.notEqual(result.isCorrect, false, `False correction: ${item.text}`);

    assert.equal(result.suggestedSentence, null);
  });
}

// ==========================================
// 5. SAFETY REGRESSION
// ==========================================

for (const item of safetyRegressionDataset) {
  test(`${item.id}: preserves valid input`, () => {
    const result = expansion.detect(item.text, 'en');

    assert.notEqual(result.isCorrect, false);

    assert.equal(result.suggestedSentence, null);
  });
}

// ==========================================
// 6. BASELINE COMPATIBILITY
// ==========================================

test('preserves all baseline grammar decisions on the original dataset', () => {
  for (const item of grammarBenchmarkDataset) {
    const previous = baseline.detect(item.text, 'en');

    const current = expansion.detect(item.text, 'en');

    if (previous.isCorrect === null) {
      continue;
    }

    if (previous.isCorrect !== item.expectedCorrect) {
      continue;
    }

    assert.equal(current.isCorrect, previous.isCorrect, `Regression detected: ${item.id}`);
  }
});

test('preserves original reference corrections', () => {
  for (const item of grammarBenchmarkDataset) {
    if (item.expectedCorrect) {
      continue;
    }

    const previous = baseline.detect(item.text, 'en');

    if (previous.suggestedSentence !== item.expectedCorrection) {
      continue;
    }

    const current = expansion.detect(item.text, 'en');

    assert.equal(
      current.suggestedSentence,
      item.expectedCorrection,
      `Correction regression: ${item.id}`,
    );
  }
});

test('does not apply expansion rules in V1', () => {
  const result = baseline.detect('I have lived here since three years.');

  assert.equal(result.isCorrect, null);

  assert.ok(!result.errors.some((error) => error.ruleId === 'GR013'));
});

test('applies expansion rules in V1.1', () => {
  const result = expansion.detect('I have lived here since three years.');

  assert.equal(result.isCorrect, false);

  assert.equal(result.suggestedSentence, 'I have lived here for three years.');
});

// ==========================================
// 7. CONFIDENCE POLICY
// ==========================================

test('keeps past tense evidence advisory', () => {
  const result = expansion.detect('Yesterday I go to the office.');

  assert.equal(result.status, 'uncertain');

  assert.ok(result.errors.some((error) => error.ruleId === 'GR009' && error.confidence === 0.8));
});

test('keeps conditional evidence advisory', () => {
  const result = expansion.detect('If I will have time, I will call you.');

  assert.equal(result.isCorrect, null);

  assert.ok(result.errors.some((error) => error.ruleId === 'GR012' && error.confidence === 0.75));
});

test('keeps specialized noun usage advisory', () => {
  const result = expansion.detect('The informations are pending before the court.');

  assert.notEqual(result.isCorrect, false);
});

// ==========================================
// 8. OFFSETS AND CORRECTION SPANS
// ==========================================

test('supports multi-token replacement', () => {
  const input = 'I want that you help me.';

  const result = expansion.detect(input);

  const error = result.errors.find((item) => item.ruleId === 'GR024');

  assert.ok(error);

  assert.equal(error.original, 'that you help');

  assert.equal(error.replacement, 'you to help');

  assert.equal(input.slice(error.startIndex, error.endIndex), error.original);

  assert.equal(result.suggestedSentence, 'I want you to help me.');
});

test('removes redundant preposition without double spaces', () => {
  const result = expansion.detect('We need to discuss about the deployment strategy.');

  assert.equal(result.suggestedSentence, 'We need to discuss the deployment strategy.');
});

test('preserves leading whitespace and source offsets', () => {
  const input = '  I have lived here since three years.';

  const result = expansion.detect(input);

  const evidence = result.errors.find((item) => item.ruleId === 'GR013');

  assert.ok(evidence);

  assert.equal(input.slice(evidence.startIndex, evidence.endIndex), 'since');

  assert.equal(result.suggestedSentence, '  I have lived here for three years.');
});

// ==========================================
// 9. PROTECTION AND LANGUAGE SCOPE
// ==========================================

test('preserves GP001 valid construction protection', () => {
  const result = expansion.detect('Neither of the answers is correct.');

  assert.equal(result.status, 'valid');

  assert.equal(result.isCorrect, true);

  assert.ok(result.protections.some((item) => item.ruleId === 'GP001'));
});

test('does not grade Indonesian input', () => {
  const result = expansion.detect('Saya sedang bekerja.', 'id');

  assert.equal(result.status, 'skipped');
});

test('does not grade mixed input', () => {
  const result = expansion.detect('Saya suka reading books.', 'mixed');

  assert.equal(result.status, 'skipped');
});

test('does not grade quoted examples', () => {
  const result = expansion.detect('Is "I want that you help me" correct?');

  assert.equal(result.status, 'uncertain');

  assert.equal(result.errors.length, 0);
});

// ==========================================
// 10. GRAMMAR EVIDENCE PROMPT
// ==========================================

test('includes expansion evidence in the grammar prompt', () => {
  const detection = expansion.detect('He suggested to take a break.');

  const prompt = buildGrammarEvidencePrompt(detection);

  assert.match(prompt, /GR015/);

  assert.match(prompt, /taking/);
});

test('includes advisory evidence without definite classification', () => {
  const detection = expansion.detect('He is work every day.');

  const prompt = buildGrammarEvidencePrompt(detection);

  assert.equal(detection.isCorrect, null);

  assert.match(prompt, /GR019/);

  assert.match(prompt, /uncertain/);
});
