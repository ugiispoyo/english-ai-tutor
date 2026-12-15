import test from 'node:test';
import assert from 'node:assert/strict';

import { buildTutorPrompt } from '../conversation.prompt.js';

import { conversationContextBuilder } from '../conversation.context.js';

test('uses grammar module for English conversation', () => {
  const context = conversationContextBuilder.build('I went to work yesterday.', 'bilingual');

  const result = buildTutorPrompt('bilingual', 'B1', context);

  assert.deepEqual(result.modules, ['base', 'grammar']);
});

test('uses language module for Indonesian questions', () => {
  const context = conversationContextBuilder.build(
    'Apa perbedaan antara since dan for?',
    'bilingual',
  );

  const result = buildTutorPrompt('bilingual', 'B1', context);

  assert.deepEqual(result.modules, ['base', 'language']);
});

test('uses language module for translation requests', () => {
  const context = conversationContextBuilder.build(
    'Bagaimana cara mengatakan saya lapar?',
    'bilingual',
  );

  const result = buildTutorPrompt('bilingual', 'B1', context);

  assert.deepEqual(result.modules, ['base', 'language']);
});

test('includes idiom module for English idioms', () => {
  const context = conversationContextBuilder.build('The exam was a piece of cake.', 'bilingual');

  const result = buildTutorPrompt('bilingual', 'B1', context);

  assert.deepEqual(result.modules, ['base', 'grammar', 'idiom']);
});

test('includes idiom module for Indonesian idiom questions', () => {
  const context = conversationContextBuilder.build('Apa arti break the ice?', 'bilingual');

  const result = buildTutorPrompt('bilingual', 'B1', context);

  assert.deepEqual(result.modules, ['base', 'language', 'idiom']);
});

test('does not expose figurative meaning for ambiguous idioms', () => {
  const context = conversationContextBuilder.build('It is a piece of cake.', 'bilingual');

  assert.equal(context.idiomHints.length, 1);

  assert.equal(context.idiomHints[0]?.suggestedContext, 'ambiguous');

  assert.equal(context.idiomHints[0]?.figurativeMeaning, null);
});

test('recognizes available conversation history', () => {
  const context = conversationContextBuilder.build('It is a piece of cake.', 'bilingual', [
    {
      role: 'assistant',
      content: 'What dessert are you eating?',
    },
  ]);

  assert.equal(context.hasHistory, true);
});

test('reports the actual system prompt character count', () => {
  const context = conversationContextBuilder.build('I enjoy reading books.', 'bilingual');

  const result = buildTutorPrompt('bilingual', 'B1', context);

  assert.equal(result.characters, result.prompt.length);
});
