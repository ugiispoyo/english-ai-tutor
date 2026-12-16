import test from 'node:test';

import assert from 'node:assert/strict';

import { languageDetector } from '../../language/language.detector.js';

import { conversationContextBuilder } from '../conversation.context.js';

import { resolveConversationRoute } from '../conversation.routing.js';

import { buildLanguageAwarePrompt } from '../prompts/language-aware.prompt.js';

import { buildTutorPrompt } from '../conversation.prompt.js';

function createContext(message: string) {
  return conversationContextBuilder.build(
    message,

    'bilingual',

    [],
  );
}

function createRoute(message: string) {
  return resolveConversationRoute(
    createContext(message),

    languageDetector.detect(message),

    'V7.3',
  );
}

test('preserves baseline routing in V7.2.1', () => {
  const message = 'Saya sedang memperbaiki bug di server.';

  const result = resolveConversationRoute(
    createContext(message),

    languageDetector.detect(message),

    'V7.2.1',
  );

  assert.equal(result.route, 'baseline');

  assert.equal(
    result.allowEmptyIndonesianExplanation,

    false,
  );
});

test('uses baseline when detection is unavailable', () => {
  const result = resolveConversationRoute(
    createContext('Hello'),

    undefined,

    'V7.3',
  );

  assert.equal(result.route, 'baseline');
});

test('routes incorrect English to grammar', () => {
  const result = createRoute('I did not understood the question.');

  assert.equal(result.route, 'english');

  assert.equal(result.language, 'en');

  assert.equal(result.enforceLanguage, true);
});

test('routes Indonesian conversation correctly', () => {
  const result = createRoute('Saya sedang memperbaiki bug di server.');

  assert.equal(
    result.route,

    'indonesian_conversation',
  );

  assert.equal(
    result.allowEmptyIndonesianExplanation,

    true,
  );
});

test('routes Indonesian learning question correctly', () => {
  const result = createRoute('Apa perbedaan antara borrow dan lend?');

  assert.equal(
    result.route,

    'indonesian_question',
  );

  assert.equal(
    result.allowEmptyIndonesianExplanation,

    false,
  );
});

test('routes Indonesian translation question correctly', () => {
  const result = createRoute('Bagaimana cara mengatakan saya sedang bekerja?');

  assert.equal(
    result.route,

    'indonesian_question',
  );
});

test('routes mixed conversation correctly', () => {
  const result = createRoute('Saya sudah selesai, but I need your help.');

  assert.equal(result.route, 'mixed');

  assert.equal(result.enforceLanguage, false);
});

test('preserves baseline for short uncertain input', () => {
  const result = createRoute('Hello');

  assert.equal(result.route, 'baseline');
});

test('preserves baseline for unknown language', () => {
  const result = createRoute('API');

  assert.equal(result.route, 'baseline');
});

test('English prompt contains language guidance', () => {
  const message = 'I did not understood the question.';

  const result = buildLanguageAwarePrompt(
    'bilingual',

    'B1',

    createContext(message),

    createRoute(message),
  );

  assert.ok(result.modules.includes('grammar'));

  assert.match(
    result.prompt,

    /LOCAL LANGUAGE ANALYSIS/,
  );

  assert.match(
    result.prompt,

    /English grammar mistakes do not make a message Indonesian/,
  );
});

test('Indonesian conversation does not use grammar prompt', () => {
  const message = 'Saya sedang memperbaiki bug di server.';

  const result = buildLanguageAwarePrompt(
    'bilingual',

    'B1',

    createContext(message),

    createRoute(message),
  );

  assert.deepEqual(
    result.modules,

    ['base', 'language'],
  );

  assert.match(
    result.prompt,

    /why may be an empty string/,
  );
});

test('Indonesian translation requires a complete answer', () => {
  const message = 'Bagaimana cara mengatakan saya belum selesai bekerja?';

  const result = buildLanguageAwarePrompt(
    'bilingual',

    'B1',

    createContext(message),

    createRoute(message),
  );

  assert.match(
    result.prompt,

    /Translate the entire requested expression or sentence/,
  );
});

test('mixed prompt does not grade Indonesian phrases', () => {
  const message = 'Saya sudah selesai, but I need your help.';

  const result = buildLanguageAwarePrompt(
    'bilingual',

    'B1',

    createContext(message),

    createRoute(message),
  );

  assert.deepEqual(
    result.modules,

    ['base', 'language'],
  );

  assert.match(
    result.prompt,

    /Do not treat an Indonesian phrase as an English grammar error/,
  );
});

test('preserves idiom prompt for English input', () => {
  const message = 'I feel under the weather today.';

  const result = buildLanguageAwarePrompt(
    'bilingual',

    'B1',

    createContext(message),

    createRoute(message),
  );

  assert.ok(result.modules.includes('idiom'));
});

test('V7.2.1 prompt remains identical to existing builder', () => {
  const message = 'I did not understood the question.';

  const context = createContext(message);

  const route = resolveConversationRoute(
    context,

    languageDetector.detect(message),

    'V7.2.1',
  );

  const baseline = buildTutorPrompt(
    'bilingual',

    'B1',

    context,
  );

  const actual = buildLanguageAwarePrompt(
    'bilingual',

    'B1',

    context,

    route,
  );

  assert.deepEqual(
    actual,

    baseline,
  );
});
