import test from 'node:test';
import assert from 'node:assert/strict';

import { languageDetector } from '../language.detector.js';

import { languageNormalizer } from '../language.normalizer.js';

test('detects English sentence', () => {
  const result = languageDetector.detect('I have been working all morning.');

  assert.equal(result.language, 'en');
  assert.equal(result.confidenceLevel, 'high');
});

test('detects Indonesian sentence', () => {
  const result = languageDetector.detect('Saya sedang belajar bahasa Inggris.');

  assert.equal(result.language, 'id');
});

test('detects mixed language', () => {
  const result = languageDetector.detect('Saya sudah selesai, but I need your help.');

  assert.equal(result.language, 'mixed');
});

test('detects English despite grammar mistakes', () => {
  const result = languageDetector.detect('He have two children.');

  assert.equal(result.language, 'en');
});

test('detects H004 regression case', () => {
  const result = languageDetector.detect('There are too much people in this room.');

  assert.equal(result.language, 'en');
  assert.equal(result.confidenceLevel, 'high');
});

test('detects H010 regression case', () => {
  const result = languageDetector.detect('I did not understood the question.');

  assert.equal(result.language, 'en');
  assert.equal(result.confidenceLevel, 'high');
});

test('detects English contractions', () => {
  const result = languageDetector.detect("I haven't finished working yet.");

  assert.equal(result.language, 'en');
});

test('normalizes curly apostrophes', () => {
  const result = languageNormalizer.normalize('I\u2019m working.');

  assert.deepEqual(result.tokens, ['i', 'am', 'working']);
});

test('handles uppercase input', () => {
  const result = languageDetector.detect('SAYA SEDANG BEKERJA');

  assert.equal(result.language, 'id');
});

test('does not treat technical vocabulary as mixed', () => {
  const result = languageDetector.detect('Saya sedang memperbaiki bug di server.');

  assert.equal(result.language, 'id');
});

test('detects Indonesian question about English', () => {
  const result = languageDetector.detect('Apa arti kata reliable?');

  assert.equal(result.language, 'id');
});

test('ignores quoted English examples', () => {
  const result = languageDetector.detect('Apa arti "I have been working"?');

  assert.equal(result.language, 'id');
});

test('ignores quoted Indonesian examples', () => {
  const result = languageDetector.detect('What does "terima kasih" mean?');

  assert.equal(result.language, 'en');
});

test('detects short English greeting', () => {
  const result = languageDetector.detect('Hello');

  assert.equal(result.language, 'en');

  assert.notEqual(result.confidenceLevel, 'high');
});

test('detects short Indonesian greeting', () => {
  const result = languageDetector.detect('Halo');

  assert.equal(result.language, 'id');
});

test('returns unknown for shared technical term', () => {
  assert.equal(languageDetector.detect('API').language, 'unknown');
});

test('returns unknown for numbers', () => {
  assert.equal(languageDetector.detect('123456').language, 'unknown');
});

test('returns unknown for empty input', () => {
  assert.equal(languageDetector.detect('').language, 'unknown');
});

test('returns unknown for URL input', () => {
  assert.equal(languageDetector.detect('https://example.com').language, 'unknown');
});

test('does not inflate lexical score for repeated words', () => {
  const single = languageDetector.detect('hello');

  const repeated = languageDetector.detect('hello hello hello hello');

  assert.deepEqual(single.scores, repeated.scores);
});

test('returns language evidence', () => {
  const result = languageDetector.detect('I am learning English.');

  assert.ok(result.evidence.length > 0);
  assert.ok(result.scores.en > result.scores.id);
});

test('returns finite non-negative processing time', () => {
  const result = languageDetector.detect('Saya sedang bekerja.');

  assert.ok(Number.isFinite(result.processingTimeMs));

  assert.ok(result.processingTimeMs >= 0);
});

test('keeps confidence within valid range', () => {
  const result = languageDetector.detect('I am learning English.');

  assert.ok(result.confidence >= 0);
  assert.ok(result.confidence <= 1);
});
