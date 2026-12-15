import test from 'node:test';
import assert from 'node:assert/strict';

import { conversationEvidenceEngine } from '../conversation.evidence.js';

test('detects idiomatic context from current message', () => {
  const result = conversationEvidenceEngine.resolve(
    'a piece of cake',
    'The assignment was a piece of cake.',
  );

  assert.equal(result.context, 'idiomatic');
  assert.equal(result.source, 'message');
});

test('detects literal context from current message', () => {
  const result = conversationEvidenceEngine.resolve('a piece of cake', 'She ate a piece of cake.');

  assert.equal(result.context, 'literal');
  assert.equal(result.source, 'message');
});

test('returns ambiguous without contextual evidence', () => {
  const result = conversationEvidenceEngine.resolve('a piece of cake', 'It is a piece of cake.');

  assert.equal(result.context, 'ambiguous');
  assert.equal(result.source, 'none');
});

test('uses task context from history', () => {
  const result = conversationEvidenceEngine.resolve('a piece of cake', 'It is a piece of cake.', [
    {
      role: 'assistant',
      content: 'Was your assignment difficult?',
    },
  ]);

  assert.equal(result.context, 'idiomatic');
  assert.equal(result.source, 'history');
});

test('uses dessert context from history', () => {
  const result = conversationEvidenceEngine.resolve('a piece of cake', 'It is a piece of cake.', [
    {
      role: 'assistant',
      content: 'What dessert did you order?',
    },
  ]);

  assert.equal(result.context, 'literal');
  assert.equal(result.source, 'history');
});

test('prioritizes current message over previous context', () => {
  const result = conversationEvidenceEngine.resolve('a piece of cake', 'I ate a piece of cake.', [
    {
      role: 'assistant',
      content: 'Was your homework difficult?',
    },
  ]);

  assert.equal(result.context, 'literal');
  assert.equal(result.source, 'message');
});

test('handles conflicting contextual evidence', () => {
  const result = conversationEvidenceEngine.resolve(
    'a piece of cake',
    'The difficult task involved eating dessert.',
  );

  assert.equal(result.context, 'ambiguous');
});

test('does not assume context for unsupported idioms', () => {
  const result = conversationEvidenceEngine.resolve('over the moon', 'She was over the moon.');

  assert.equal(result.context, 'ambiguous');
});

test('supports another idiom with literal meaning', () => {
  const result = conversationEvidenceEngine.resolve(
    'break the ice',
    'He used a hammer to break the ice.',
  );

  assert.equal(result.context, 'literal');
});

test('supports another idiom with figurative meaning', () => {
  const result = conversationEvidenceEngine.resolve(
    'break the ice',
    'She told a joke to break the ice.',
  );

  assert.equal(result.context, 'idiomatic');
});
