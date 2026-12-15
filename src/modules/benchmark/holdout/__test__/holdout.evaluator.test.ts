import test from 'node:test';
import assert from 'node:assert/strict';

import { holdoutDataset } from '../holdout.dataset.js';

import {
  percentage,
  median,
  percentile,
  latencyDistribution,
  normalizeSentence,
  matchesIdiomPhrase,
  evaluateCase,
  evaluateHoldout,
  createReviewTemplate,
} from '../holdout.evaluator.js';

import type { HoldoutCase, HoldoutResult, HoldoutRun } from '../holdout.types.js';

import type { TutorResponse } from '../../../conversation/conversation.schema.js';

const testCase: HoldoutCase = {
  id: 'TEST001',
  category: 'idiom',
  message: 'We spilled the beans.',
  expected: {
    language: 'en',
    correct: true,
    idioms: [
      {
        phrase: 'spill the beans',
        aliases: ['spilled the beans'],
        context: 'idiomatic',
      },
    ],
  },
  reference: 'We revealed a secret.',
  reviewCriteria: 'Check the meaning.',
};

const tutorResponse: TutorResponse = {
  detectedLanguage: 'en',
  isCorrect: true,
  correctedSentence: null,
  naturalAlternative: null,
  corrections: [],
  idioms: [
    {
      phrase: 'spill the beans',
      context: 'idiomatic',
      meaning: 'Membocorkan rahasia',
    },
  ],
  explanation: '',
  reply: 'What happened next?',
  speech: 'Membocorkan rahasia. What happened next?',
};

function makeResult(data: TutorResponse = tutorResponse): HoldoutResult {
  return {
    test: testCase,
    error: null,
    wallTimeMs: 1200,

    response: {
      model: 'test-model',
      raw: '{}',
      data,
      validJson: true,
      validSchema: true,
      finishReason: 'stop',
      complete: true,
      validationError: null,

      metrics: {
        ttftMs: 800,
        totalTimeMs: 1199,
        generationTimeMs: 390,
        inputTokens: null,
        outputTokens: null,
        tokensPerSecond: null,
        chunks: 20,
        responseCharacters: 200,
        speechWords: 6,
        promptCharacters: 2000,
        promptModules: ['base', 'grammar', 'idiom'],
        normalizedFields: [],
        processingTimeMs: 1,
      },
    },
  };
}

function makeRun(results: HoldoutResult[]): HoldoutRun {
  return {
    version: 'V7.2.1',
    model: 'test-model',
    mode: 'bilingual',
    level: 'B1',
    startedAt: '2026-01-01T00:00:00.000Z',
    finishedAt: '2026-01-01T00:00:05.000Z',
    expectedTotal: results.length,
    results,
  };
}

test('contains exactly 50 holdout cases', () => {
  assert.equal(holdoutDataset.length, 50);
});

test('contains unique case IDs', () => {
  const ids = holdoutDataset.map((item) => item.id);

  assert.equal(new Set(ids).size, 50);
});

test('contains the expected category distribution', () => {
  const expected = {
    grammar: 10,
    correct_sentence: 10,
    professional: 5,
    indonesian_question: 5,
    english_question: 5,
    idiom: 10,
    multi_turn: 5,
  };

  for (const [category, count] of Object.entries(expected)) {
    assert.equal(holdoutDataset.filter((item) => item.category === category).length, count);
  }
});

test('returns null for empty percentage denominator', () => {
  assert.equal(percentage(0, 0), null);
});

test('calculates percentage correctly', () => {
  assert.equal(percentage(5, 7), 71.43);
});

test('calculates even median correctly', () => {
  assert.equal(median([1000, 2000, 3000, 4000]), 2500);
});

test('calculates nearest-rank percentile correctly', () => {
  const values = Array.from({ length: 20 }, (_, index) => index + 1);

  assert.equal(percentile(values, 0.95), 19);
});

test('returns null for empty latency samples', () => {
  assert.equal(latencyDistribution([]).average, null);
});

test('includes slow responses in latency distribution', () => {
  const result = latencyDistribution([1000, 1000, 16000]);

  assert.equal(result.average, 6000);
  assert.equal(result.median, 1000);
  assert.equal(result.max, 16000);
  assert.equal(result.above10000ms.passed, 1);
});

test('normalizes sentence capitalization and punctuation', () => {
  assert.equal(normalizeSentence("She's working."), normalizeSentence("she's working"));
});

test('matches canonical idiom phrase', () => {
  const expected = testCase.expected.idioms?.[0];

  assert.ok(expected);
  assert.equal(matchesIdiomPhrase('Spill the Beans', expected), true);
});

test('matches accepted idiom variation', () => {
  const expected = testCase.expected.idioms?.[0];

  assert.ok(expected);
  assert.equal(matchesIdiomPhrase('spilled the beans', expected), true);
});

test('rejects unrelated idiom with the same context', () => {
  const result = makeResult({
    ...tutorResponse,
    idioms: [
      {
        phrase: 'break the ice',
        context: 'idiomatic',
        meaning: 'Mencairkan suasana',
      },
    ],
  });

  const evaluation = evaluateCase(result);

  assert.equal(evaluation.idiomPhrasePassed, false);
  assert.equal(evaluation.idiomContextPassed, false);
});

test('detects correct phrase with incorrect context', () => {
  const result = makeResult({
    ...tutorResponse,
    idioms: [
      {
        phrase: 'spill the beans',
        context: 'literal',
        meaning: 'Menumpahkan kacang',
      },
    ],
  });

  const evaluation = evaluateCase(result);

  assert.equal(evaluation.idiomPhrasePassed, true);
  assert.equal(evaluation.idiomContextPassed, false);
});

test('detects incorrect input language', () => {
  const result = makeResult({
    ...tutorResponse,
    detectedLanguage: 'mixed',
  });

  assert.equal(evaluateCase(result).languagePassed, false);
});

test('accepts valid classification and idiom context', () => {
  assert.equal(evaluateCase(makeResult()).automatedPassed, true);
});

test('includes timeout in all-attempt latency', () => {
  const failed: HoldoutResult = {
    ...makeResult(),
    test: {
      ...testCase,
      id: 'TEST002',
    },
    response: null,
    error: 'Request timed out.',
    wallTimeMs: 30000,
  };

  const report = evaluateHoldout(makeRun([makeResult(), failed]));

  assert.equal(report.provider.timeouts, 1);
  assert.equal(report.provider.success.rate, 50);

  assert.equal(report.latency.allAttempts.average, 15600);

  assert.equal(report.latency.completedResponse.average, 1199);
});

test('does not count ambiguous response as correct idiomatic meaning', () => {
  const result = makeResult({
    ...tutorResponse,
    idioms: [
      {
        phrase: 'spill the beans',
        context: 'ambiguous',
        meaning: 'Requires clarification',
      },
    ],
    reply: 'Could you clarify what you mean?',
  });

  const evaluation = evaluateCase(result);

  assert.equal(evaluation.idiomContextPassed, false);
  assert.equal(evaluation.clarificationCandidate, true);
});

test('leaves semantic scores pending until manually reviewed', () => {
  const run = makeRun([makeResult()]);

  const template = createReviewTemplate(run);

  assert.equal(template.reviews[0]?.scores.idiomMeaning, null);

  const report = evaluateHoldout(run, template);

  assert.equal(report.semantic.complete, false);
  assert.equal(report.semantic.reviewCoverage, 0);
});

test('separates safe clarification from strict accuracy', () => {
  const result = makeResult({
    ...tutorResponse,
    idioms: [
      {
        phrase: 'spill the beans',
        context: 'ambiguous',
        meaning: 'Could be literal or figurative',
      },
    ],
    reply: 'Do you mean actual beans or revealing a secret?',
    speech: 'Do you mean actual beans or revealing a secret?',
  });

  const run = makeRun([result]);

  const review = createReviewTemplate(run);

  review.reviews[0].scores = {
    idiomMeaning: 1,
    answerRelevance: 2,
    speechQuality: 2,
  };

  review.reviews[0].clarification = 'safe';

  const report = evaluateHoldout(run, review);

  assert.equal(report.idiom.phraseAndContext.rate, 0);

  assert.equal(report.semantic.safeClarification.safetyRate, 100);
});

test('distinguishes partial quality from fully correct review', () => {
  const run = makeRun([makeResult()]);

  const review = createReviewTemplate(run);

  review.reviews[0].scores = {
    idiomMeaning: 1,
    answerRelevance: 2,
    speechQuality: 2,
  };

  const report = evaluateHoldout(run, review);

  const meaning = report.semantic.dimensions.find((item) => item.dimension === 'idiomMeaning');

  assert.equal(meaning?.qualityScore, 50);
  assert.equal(meaning?.fullyCorrectRate, 0);
});
