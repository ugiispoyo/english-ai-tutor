import test from 'node:test';
import assert from 'node:assert/strict';

import { conversationIdiomGuard } from '../conversation.idiom-guard.js';

import { conversationContextBuilder } from '../conversation.context.js';

import type { CompactResponse } from '../conversation.compact.schema.js';

const response: CompactResponse = {
  lang: 'en',
  correct: true,
  fix: null,
  why: '',
  edits: [],
  idioms: [
    {
      phrase: 'a piece of cake',
      context: 'idiomatic',
      meaning: 'Sangat mudah',
    },
  ],
  reply: 'What was the challenge?',
};

test('preserves response when context agrees', () => {
  const context = conversationContextBuilder.build(
    'The assignment was a piece of cake.',
    'bilingual',
  );

  const result = conversationIdiomGuard.apply(response, context, 'bilingual');

  assert.equal(result.data.idioms[0]?.context, 'idiomatic');

  assert.equal(result.warnings.length, 0);
});

test('requests clarification for conflicting history', () => {
  const context = conversationContextBuilder.build('It is a piece of cake.', 'bilingual', [
    {
      role: 'assistant',
      content: 'What dessert did you order?',
    },
  ]);

  const result = conversationIdiomGuard.apply(response, context, 'bilingual');

  assert.equal(result.data.idioms[0]?.context, 'ambiguous');

  assert.equal(result.warnings.length, 1);

  assert.equal(result.data.reply, 'Could you clarify what you mean?');
});

test('does not override unknown evidence', () => {
  const context = conversationContextBuilder.build('It is a piece of cake.', 'bilingual');

  const result = conversationIdiomGuard.apply(response, context, 'bilingual');

  assert.equal(result.warnings.length, 0);
});

test('preserves grammar correction response', () => {
  const context = conversationContextBuilder.build('I ate a piece of cake yesterday.', 'bilingual');

  const incorrectResponse: CompactResponse = {
    ...response,
    correct: false,
    fix: 'I ate a piece of cake yesterday.',
    why: 'Gunakan bentuk lampau.',
    edits: [
      {
        from: 'eat',
        to: 'ate',
      },
    ],
  };

  const result = conversationIdiomGuard.apply(incorrectResponse, context, 'bilingual');

  assert.deepEqual(result.data, incorrectResponse);
});
