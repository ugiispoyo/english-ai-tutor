import test from 'node:test';
import assert from 'node:assert/strict';

import { languageDetector } from '../language.detector.js';

import { languageConsistencyValidator } from '../language.consistency.js';

import { compactResponseSchema } from '../../conversation/conversation.compact.schema.js';

const incorrectLanguageResponse = {
  lang: 'id',
  correct: false,
  fix: 'There are too many people in this room.',
  why: 'People adalah kata benda yang dapat dihitung.',
  edits: [
    {
      from: 'much',
      to: 'many',
    },
  ],
  idioms: [],
  reply: 'Is the room usually crowded?',
};

test('repairs recoverable English language classification', () => {
  const detection = languageDetector.detect('There are too much people in this room.');

  const result = languageConsistencyValidator.validate(incorrectLanguageResponse, detection);

  assert.equal(result.status, 'repaired');

  assert.deepEqual(result.data, {
    ...incorrectLanguageResponse,
    lang: 'en',
  });
});

test('repaired response passes compact schema', () => {
  const detection = languageDetector.detect('There are too much people in this room.');

  const result = languageConsistencyValidator.validate(incorrectLanguageResponse, detection);

  assert.equal(compactResponseSchema.safeParse(result.data).success, true);
});

test('does not mutate the original model response', () => {
  const original = {
    ...incorrectLanguageResponse,
  };

  const detection = languageDetector.detect('There are too much people in this room.');

  languageConsistencyValidator.validate(original, detection);

  assert.equal(original.lang, 'id');
});

test('does not invent grammar correctness', () => {
  const detection = languageDetector.detect('I did not understood the question.');

  const input = {
    lang: 'id',
    correct: null,
    fix: null,
    why: null,
    edits: [],
    idioms: [],
    reply: 'Could you repeat the question?',
  };

  const result = languageConsistencyValidator.validate(input, detection);

  assert.equal(result.status, 'conflict');

  assert.deepEqual(result.data, input);
});

test('does not repair invalid correction structure', () => {
  const detection = languageDetector.detect('There are too much people in this room.');

  const input = {
    ...incorrectLanguageResponse,
    fix: null,
    edits: [],
  };

  const result = languageConsistencyValidator.validate(input, detection);

  assert.equal(result.status, 'conflict');

  assert.deepEqual(result.data, input);
});

test('does not override low evidence', () => {
  const detection = languageDetector.detect('Hello');

  const result = languageConsistencyValidator.validate(incorrectLanguageResponse, detection);

  assert.equal(result.status, 'unchanged');
});

test('does not override unknown language', () => {
  const detection = languageDetector.detect('API');

  const result = languageConsistencyValidator.validate(incorrectLanguageResponse, detection);

  assert.equal(result.status, 'unchanged');
});

test('preserves valid Indonesian response', () => {
  const detection = languageDetector.detect('Apa perbedaan antara borrow dan lend?');

  const input = {
    lang: 'id',
    correct: null,
    fix: null,
    why: 'Borrow berarti meminjam.',
    edits: [],
    idioms: [],
    reply: 'Can you make an example?',
  };

  const result = languageConsistencyValidator.validate(input, detection);

  assert.equal(result.status, 'agreement');

  assert.deepEqual(result.data, input);
});

test('does not automatically override mixed classification', () => {
  const detection = languageDetector.detect('Saya belum makan, but I am really hungry.');

  const input = {
    lang: 'en',
    correct: true,
    fix: null,
    why: null,
    edits: [],
    idioms: [],
    reply: 'What would you like to eat?',
  };

  const result = languageConsistencyValidator.validate(input, detection);

  assert.notEqual(result.status, 'repaired');

  assert.deepEqual(result.data, input);
});

test('preserves non-object inputs for existing validation', () => {
  const detection = languageDetector.detect('I am working today.');

  const result = languageConsistencyValidator.validate(null, detection);

  assert.equal(result.status, 'unchanged');
  assert.equal(result.data, null);
});
