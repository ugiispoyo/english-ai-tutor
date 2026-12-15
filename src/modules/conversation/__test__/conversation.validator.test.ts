import test from 'node:test';
import assert from 'node:assert/strict';

import { conversationValidator } from '../conversation.validator.js';

import { conversationContextBuilder } from '../conversation.context.js';

const normalContext = conversationContextBuilder.build('I enjoy reading books.', 'bilingual');

const idiomContext = conversationContextBuilder.build('The exam was a piece of cake.', 'bilingual');

const correctResponse = {
  lang: 'en',
  correct: true,
  fix: null,
  why: null,
  edits: [],
  idioms: [],
  reply: 'What kind of books do you enjoy?',
};

test('accepts a complete valid response', () => {
  const result = conversationValidator.validate(correctResponse, normalContext);

  assert.equal(result.validSchema, true);

  assert.deepEqual(result.normalizedFields, []);
});

test('defaults missing idioms without detected candidates', () => {
  const result = conversationValidator.validate(
    {
      ...correctResponse,
      idioms: undefined,
    },
    normalContext,
  );

  assert.equal(result.validSchema, true);

  assert.deepEqual(result.data?.idioms, []);

  assert.ok(result.normalizedFields.includes('idioms'));
});

test('rejects missing idioms when a candidate exists', () => {
  const result = conversationValidator.validate(
    {
      ...correctResponse,
      idioms: undefined,
    },
    idiomContext,
  );

  assert.equal(result.validSchema, false);
});

test('defaults missing fix for correct sentences', () => {
  const result = conversationValidator.validate(
    {
      ...correctResponse,
      fix: undefined,
    },
    normalContext,
  );

  assert.equal(result.validSchema, true);
  assert.equal(result.data?.fix, null);

  assert.ok(result.normalizedFields.includes('fix'));
});

test('defaults missing edits for correct sentences', () => {
  const result = conversationValidator.validate(
    {
      ...correctResponse,
      edits: undefined,
    },
    normalContext,
  );

  assert.equal(result.validSchema, true);

  assert.deepEqual(result.data?.edits, []);
});

test('does not default missing edits for incorrect grammar', () => {
  const result = conversationValidator.validate(
    {
      ...correctResponse,
      correct: false,
      fix: 'I went home.',
      why: 'Gunakan went untuk waktu lampau.',
      edits: undefined,
    },
    normalContext,
  );

  assert.equal(result.validSchema, false);
});

test('rejects invalid idiom context', () => {
  const result = conversationValidator.validate(
    {
      ...correctResponse,
      idioms: [
        {
          phrase: 'a piece of cake',
          context: 'Very easy',
          meaning: 'Sangat mudah',
        },
      ],
    },
    idiomContext,
  );

  assert.equal(result.validSchema, false);
});

test('rejects missing reply', () => {
  const result = conversationValidator.validate(
    {
      ...correctResponse,
      reply: undefined,
    },
    normalContext,
  );

  assert.equal(result.validSchema, false);
});

test('rejects non-object responses', () => {
  const result = conversationValidator.validate('Invalid response', normalContext);

  assert.equal(result.validSchema, false);
});
