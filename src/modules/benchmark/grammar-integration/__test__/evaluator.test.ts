import test from 'node:test';
import assert from 'node:assert/strict';

import { grammarIntegrationDataset } from '../grammar-integration.dataset.js';

import { evaluateIntegration, summarizeIntegration } from '../grammar-integration.evaluator.js';

import type { IntegrationExecution } from '../grammar-integration.evaluator.js';

import type { ConversationResult } from '../../../conversation/conversation.service.js';

import type { TutorResponse } from '../../../conversation/conversation.schema.js';

const defaultData: TutorResponse = {
  detectedLanguage: 'en',

  isCorrect: false,

  correctedSentence: 'I did not understand the question.',

  naturalAlternative: null,

  corrections: [
    {
      original: 'understood',

      corrected: 'understand',

      reason: 'Use the base verb after did.',
    },
  ],

  idioms: [],

  explanation: 'Use the base verb after did.',

  reply: 'Which part was difficult?',

  speech: 'I did not understand the question. Which part was difficult?',
};

function makeResponse(data: TutorResponse = defaultData): ConversationResult {
  return {
    model: 'nvidia/nemotron-3.5-lightning-30b-a3b',

    raw: '{}',

    data,

    validJson: true,

    validSchema: true,

    finishReason: 'stop',

    complete: true,

    validationError: null,

    metrics: {
      ttftMs: 600,

      totalTimeMs: 1200,

      generationTimeMs: 550,

      inputTokens: null,

      outputTokens: null,

      tokensPerSecond: null,

      chunks: 10,

      responseCharacters: 100,

      speechWords: 11,

      promptCharacters: 3500,

      promptModules: ['base', 'grammar'],

      normalizedFields: ['Language route: english', 'Grammar evidence injected'],

      processingTimeMs: 0.5,
    },
  };
}

function makeExecution(overrides: Partial<IntegrationExecution> = {}): IntegrationExecution {
  return {
    configuration: 'V1.1',

    test: grammarIntegrationDataset[0],

    response: makeResponse(),

    grammarDetection: null,

    localLanguage: 'en',

    wallTimeMs: 1200,

    inferenceAttempts: 1,

    error: null,

    ...overrides,
  };
}

// ==========================================
// 1. DATASET VALIDATION
// ==========================================

test('contains exactly 50 integration cases', () => {
  assert.equal(grammarIntegrationDataset.length, 50);
});

test('contains unique integration case IDs', () => {
  const ids = grammarIntegrationDataset.map((item) => item.id);

  assert.equal(new Set(ids).size, 50);
});

test('preserves classification distribution', () => {
  assert.equal(
    grammarIntegrationDataset.filter((item) => item.expectedCorrect === false).length,

    20,
  );

  assert.equal(
    grammarIntegrationDataset.filter((item) => item.expectedCorrect === true).length,

    17,
  );

  assert.equal(
    grammarIntegrationDataset.filter((item) => item.expectedCorrect === null).length,

    13,
  );
});

test('contains all smoke benchmark cases', () => {
  const ids = new Set(grammarIntegrationDataset.map((item) => item.id));

  for (const id of ['GI001', 'GI005', 'GI013', 'GI032']) {
    assert.ok(ids.has(id));
  }
});

// ==========================================
// 2. EVALUATION
// ==========================================

test('accepts valid exact grammar correction', () => {
  const result = evaluateIntegration(makeExecution());

  assert.equal(result.usable, true);

  assert.equal(result.passed, true);

  assert.equal(result.exactCorrection, true);

  assert.equal(result.strictReferencePassed, true);
});

test('separates classification from exact correction', () => {
  const response = makeResponse({
    ...defaultData,

    correctedSentence: 'I did not understand that question.',
  });

  const result = evaluateIntegration(
    makeExecution({
      response,
    }),
  );

  assert.equal(result.classificationPassed, true);

  assert.equal(result.exactCorrection, false);

  assert.equal(result.strictReferencePassed, false);
});

test('counts invalid response as missed grammar detection', () => {
  const result = evaluateIntegration(
    makeExecution({
      response: null,

      error: 'Provider timeout',
    }),
  );

  assert.equal(result.usable, false);

  assert.equal(result.passed, false);

  assert.equal(result.missedError, true);
});

test('does not accept incomplete streaming response', () => {
  const result = evaluateIntegration(
    makeExecution({
      response: {
        ...makeResponse(),

        complete: false,

        finishReason: 'length',
      },
    }),
  );

  assert.equal(result.usable, false);

  assert.equal(result.classificationPassed, false);
});

test('counts false correction on valid English input', () => {
  const correctCase = grammarIntegrationDataset[4];

  const result = evaluateIntegration(
    makeExecution({
      test: correctCase,
    }),
  );

  assert.equal(correctCase.expectedCorrect, true);

  assert.equal(result.falseCorrection, true);

  assert.equal(result.passed, false);
});

test('requires answer presence for learning questions', () => {
  const response = makeResponse({
    detectedLanguage: 'id',

    isCorrect: null,

    correctedSentence: null,

    naturalAlternative: null,

    corrections: [],

    idioms: [],

    explanation: '',

    reply: 'Could you tell me more?',

    speech: 'Could you tell me more?',
  });

  const result = evaluateIntegration(
    makeExecution({
      test: grammarIntegrationDataset[8],

      response,
    }),
  );

  assert.equal(result.usable, true);

  assert.equal(result.answerPresent, false);

  assert.equal(result.passed, false);
});

test('records evidence injection', () => {
  const result = evaluateIntegration(makeExecution());

  assert.equal(result.evidenceInjected, true);
});

test('records grammar protection', () => {
  const response = makeResponse();

  response.metrics.normalizedFields.push('False correction prevented: GP001');

  const result = evaluateIntegration(
    makeExecution({
      response,
    }),
  );

  assert.equal(result.protectionApplied, true);
});

// ==========================================
// 3. SUMMARY
// ==========================================

test('does not remove failed responses from denominators', () => {
  const successful = evaluateIntegration(makeExecution());

  const failed = evaluateIntegration(
    makeExecution({
      response: null,
    }),
  );

  const summary = summarizeIntegration(
    'V1.1',

    [successful, failed],

    2,
  );

  assert.equal(summary.grammarRecall, 50);

  assert.equal(summary.usableRate, 50);

  assert.equal(summary.complete, true);
});

test('marks incomplete benchmark summary', () => {
  const result = evaluateIntegration(makeExecution());

  const summary = summarizeIntegration('V1.1', [result], 50);

  assert.equal(summary.complete, false);
});

test('handles empty configurations', () => {
  const summary = summarizeIntegration('off', [], 50);

  assert.equal(summary.usableRate, null);

  assert.equal(summary.grammarRecall, null);

  assert.equal(summary.averageLatencyMs, null);
});
