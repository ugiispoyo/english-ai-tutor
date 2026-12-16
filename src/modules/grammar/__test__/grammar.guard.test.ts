import test from 'node:test';

import assert from 'node:assert/strict';

import { grammarDetector } from '../grammar.detector.js';

import { grammarConsistencyGuard } from '../grammar.guard.js';

import { compactResponseSchema } from '../../conversation/conversation.compact.schema.js';

import type { CompactResponse } from '../../conversation/conversation.compact.schema.js';

const message = 'Neither of the answers is correct.';

function makeFalseCorrection(): CompactResponse {
  return {
    lang: 'en',

    correct: false,

    fix: 'Neither of the answers are correct.',

    why: 'Use are after neither of.',

    edits: [
      {
        from: 'is',

        to: 'are',
      },
    ],

    idioms: [],

    reply: 'What were the questions?',
  };
}

test('prevents R005 false grammar correction', () => {
  const detection = grammarDetector.detect(message);

  const result = grammarConsistencyGuard.apply(
    makeFalseCorrection(),

    detection,
  );

  assert.equal(result.status, 'protected');

  assert.equal(result.data.correct, true);

  assert.equal(result.data.fix, null);

  assert.equal(result.data.why, '');

  assert.deepEqual(result.data.edits, []);

  assert.ok(result.warnings.includes('False correction prevented: GP001'));
});

test('protected response still passes compact schema', () => {
  const result = grammarConsistencyGuard.apply(
    makeFalseCorrection(),

    grammarDetector.detect(message),
  );

  assert.equal(
    compactResponseSchema.safeParse(result.data).success,

    true,
  );
});

test('does not mutate the original model response', () => {
  const original = makeFalseCorrection();

  grammarConsistencyGuard.apply(
    original,

    grammarDetector.detect(message),
  );

  assert.equal(original.correct, false);

  assert.equal(original.edits.length, 1);
});

test('does not suppress multiple unrelated edits', () => {
  const original = makeFalseCorrection();

  original.edits.push({
    from: 'correct',

    to: 'valid',
  });

  const result = grammarConsistencyGuard.apply(
    original,

    grammarDetector.detect(message),
  );

  assert.equal(result.status, 'unchanged');

  assert.equal(result.data.correct, false);
});

test('does not protect an unrelated corrected sentence', () => {
  const original = {
    ...makeFalseCorrection(),

    fix: 'Neither of these answers are correct.',
  };

  const result = grammarConsistencyGuard.apply(
    original,

    grammarDetector.detect(message),
  );

  assert.equal(result.status, 'unchanged');
});

test('records conflict when model misses strong grammar evidence', () => {
  const original: CompactResponse = {
    lang: 'en',

    correct: true,

    fix: null,

    why: '',

    edits: [],

    idioms: [],

    reply: 'Can you explain more?',
  };

  const result = grammarConsistencyGuard.apply(
    original,

    grammarDetector.detect('I did not understood the question.'),
  );

  assert.equal(result.status, 'conflict');

  assert.equal(result.data.correct, true);

  assert.ok(result.warnings.some((warning) => warning.startsWith('Grammar conflict:')));
});

test('does not override a valid model grammar correction', () => {
  const original: CompactResponse = {
    lang: 'en',

    correct: false,

    fix: 'He can speak English.',

    why: 'Use the base verb after can.',

    edits: [
      {
        from: 'speaks',

        to: 'speak',
      },
    ],

    idioms: [],

    reply: 'How long has he studied English?',
  };

  const result = grammarConsistencyGuard.apply(
    original,

    grammarDetector.detect('He can speaks English.'),
  );

  assert.equal(result.status, 'unchanged');

  assert.deepEqual(result.data, original);
});

test('does not act when grammar detection is unavailable', () => {
  const original = makeFalseCorrection();

  const result = grammarConsistencyGuard.apply(original);

  assert.equal(result.status, 'unchanged');

  assert.deepEqual(result.data, original);
});

test('does not act on uncertain grammar evidence', () => {
  const original = makeFalseCorrection();

  const result = grammarConsistencyGuard.apply(
    original,

    grammarDetector.detect('I have been working here.'),
  );

  assert.equal(result.status, 'unchanged');
});

test('does not grade non-English model responses', () => {
  const original: CompactResponse = {
    lang: 'id',

    correct: null,

    fix: null,

    why: '',

    edits: [],

    idioms: [],

    reply: 'What are you working on?',
  };

  const result = grammarConsistencyGuard.apply(
    original,

    grammarDetector.detect(message),
  );

  assert.equal(result.status, 'unchanged');
});
