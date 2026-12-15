import test from 'node:test';
import assert from 'node:assert/strict';

import { conversationLanguageDetector } from '../conversation.language.js';

test('detects Indonesian vocabulary questions', () => {
  const result = conversationLanguageDetector.detect('Apa arti kata nevertheless?');

  assert.equal(result.language, 'id');
  assert.equal(result.intent, 'language_question');
});

test('detects Indonesian grammar questions', () => {
  const result = conversationLanguageDetector.detect('Kenapa harus menggunakan went bukan go?');

  assert.equal(result.language, 'id');
  assert.equal(result.intent, 'language_question');
});

test('detects translation requests', () => {
  const result = conversationLanguageDetector.detect('Bagaimana cara mengatakan saya lapar?');

  assert.equal(result.language, 'id');
  assert.equal(result.intent, 'translation');
});

test('detects informal translation requests', () => {
  const result = conversationLanguageDetector.detect('Gimana cara bilang saya sedang bekerja?');

  assert.equal(result.language, 'id');
  assert.equal(result.intent, 'translation');
});

test('does not assume English language', () => {
  const result = conversationLanguageDetector.detect('I have been working all day.');

  assert.equal(result.language, 'unknown');
  assert.equal(result.intent, 'unknown');
});

test('supports case insensitive matching', () => {
  const result = conversationLanguageDetector.detect('APA ARTI HOWEVER?');

  assert.equal(result.language, 'id');
  assert.equal(result.intent, 'language_question');
});

test('handles an empty message safely', () => {
  const result = conversationLanguageDetector.detect('');

  assert.equal(result.language, 'unknown');
  assert.equal(result.intent, 'unknown');
});
