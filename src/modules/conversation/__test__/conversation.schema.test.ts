import test from 'node:test';
import assert from 'node:assert/strict';

import { compactResponseSchema } from '../conversation.compact.schema.js';

import { conversationComposer } from '../conversation.composer.js';

const correctResponse = {
  lang: 'en',
  correct: true,
  fix: null,
  why: null,
  edits: [],
  idioms: [],
  reply: 'How was your day?',
};

test('accepts correct English with null explanation', () => {
  const result = compactResponseSchema.parse(correctResponse);

  assert.equal(result.correct, true);
  assert.equal(result.why, '');
});

test('accepts missing explanation for correct English', () => {
  const result = compactResponseSchema.parse({
    ...correctResponse,
    why: undefined,
  });

  assert.equal(result.why, '');
});

test('rejects null correctness for English input', () => {
  const result = compactResponseSchema.safeParse({
    ...correctResponse,
    correct: null,
  });

  assert.equal(result.success, false);
});

test('rejects grammar correction without explanation', () => {
  const result = compactResponseSchema.safeParse({
    ...correctResponse,
    correct: false,
    fix: 'I went home.',
    why: null,
    edits: [
      {
        from: 'go',
        to: 'went',
      },
    ],
  });

  assert.equal(result.success, false);
});

test('accepts valid grammar correction', () => {
  const result = compactResponseSchema.safeParse({
    ...correctResponse,
    correct: false,
    fix: 'I went home.',
    why: 'Gunakan went untuk waktu lampau.',
    edits: [
      {
        from: 'go',
        to: 'went',
      },
    ],
  });

  assert.equal(result.success, true);
});

test('accepts Indonesian language question', () => {
  const result = compactResponseSchema.safeParse({
    ...correctResponse,
    lang: 'id',
    correct: null,
    why: 'Since untuk titik awal, for untuk durasi.',
  });

  assert.equal(result.success, true);
});

test('rejects unanswered Indonesian question', () => {
  const result = compactResponseSchema.safeParse({
    ...correctResponse,
    lang: 'id',
    correct: null,
    why: null,
  });

  assert.equal(result.success, false);
});

test('accepts literal idiom context', () => {
  const result = compactResponseSchema.safeParse({
    ...correctResponse,
    idioms: [
      {
        phrase: 'a piece of cake',
        context: 'literal',
        meaning: 'Sepotong kue',
      },
    ],
  });

  assert.equal(result.success, true);
});

test('rejects invalid idiom context enum', () => {
  const result = compactResponseSchema.safeParse({
    ...correctResponse,
    idioms: [
      {
        phrase: 'a piece of cake',
        context: 'Something easy',
        meaning: 'Sangat mudah',
      },
    ],
  });

  assert.equal(result.success, false);
});

test('rejects unnecessary correction on valid sentences', () => {
  const result = compactResponseSchema.safeParse({
    ...correctResponse,
    fix: 'I went home.',
    edits: [
      {
        from: 'left',
        to: 'went',
      },
    ],
  });

  assert.equal(result.success, false);
});

test('composer uses reply directly for correct sentences', () => {
  const input = compactResponseSchema.parse(correctResponse);

  const result = conversationComposer.compose(input, 'bilingual');

  assert.equal(result.speech, correctResponse.reply);
  assert.equal(result.correctedSentence, null);
  assert.equal(result.corrections.length, 0);
});

test('composer includes correction and explanation in speech', () => {
  const input = compactResponseSchema.parse({
    ...correctResponse,
    correct: false,
    fix: 'I went home.',
    why: 'Gunakan went untuk waktu lampau.',
    edits: [
      {
        from: 'go',
        to: 'went',
      },
    ],
  });

  const result = conversationComposer.compose(input, 'bilingual');

  assert.ok(result.speech.includes('I went home.'));
  assert.ok(result.speech.includes('Gunakan went'));
  assert.ok(result.speech.includes(correctResponse.reply));
});
