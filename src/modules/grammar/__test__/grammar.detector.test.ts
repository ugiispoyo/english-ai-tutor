import test from 'node:test';

import assert from 'node:assert/strict';

import { grammarDetector } from '../grammar.detector.js';

import { tokenizeGrammar } from '../grammar.tokenizer.js';

import { findVerb } from '../grammar.lexicon.js';

import { buildGrammarEvidencePrompt } from '../grammar.prompt.js';

const cases = [
  ['I did not understood the question.', 'I did not understand the question.', 'GR001'],
  ["She didn't went home.", "She didn't go home.", 'GR001'],
  ['He can speaks English.', 'He can speak English.', 'GR002'],
  ['She should goes home.', 'She should go home.', 'GR002'],
  ['My brother have two children.', 'My brother has two children.', 'GR003'],
  ['She work every morning.', 'She works every morning.', 'GR003'],
  ['They works together.', 'They work together.', 'GR003'],
  ['She are busy.', 'She is busy.', 'GR004'],
  ['We was tired yesterday.', 'We were tired yesterday.', 'GR004'],
  ['I have never saw that movie.', 'I have never seen that movie.', 'GR005'],
  ['There are too much people in this room.', 'There are too many people in this room.', 'GR006'],
  ['There is too many information here.', 'There is too much information here.', 'GR007'],
  ['I ate a apple.', 'I ate an apple.', 'GR008'],
  ['It is an university.', 'It is a university.', 'GR008'],
  ['I look forward to meet you.', 'I look forward to meeting you.', 'GR010'],
  ['I am agree with you.', 'I agree with you.', 'GR011'],
] as const;

for (const [input, expected, ruleId] of cases) {
  test(`detects ${ruleId}: ${input}`, () => {
    const result = grammarDetector.detect(input);

    assert.equal(result.status, 'incorrect');

    assert.equal(result.isCorrect, false);

    assert.equal(result.suggestedSentence, expected);

    assert.ok(result.errors.some((error) => error.ruleId === ruleId));
  });
}

test('preserves exact token offsets', () => {
  const input = 'I did not understood the question.';

  const tokens = tokenizeGrammar(input);

  const target = tokens.find((token) => token.normalized === 'understood');

  assert.ok(target);

  assert.equal(target.startIndex, 10);

  assert.equal(target.endIndex, 20);

  assert.equal(
    input.slice(target.startIndex, target.endIndex),

    'understood',
  );
});

test('preserves contractions', () => {
  const result = tokenizeGrammar("She didn't go.");

  assert.equal(result[1].normalized, "didn't");
});

test('normalizes curly apostrophes without changing offsets', () => {
  const result = tokenizeGrammar('She didn’t go.');

  assert.equal(result[1].normalized, "didn't");

  assert.equal(result[1].startIndex, 4);
});

test('looks up irregular verb forms', () => {
  const verb = findVerb('understood');

  assert.equal(verb?.base, 'understand');

  assert.equal(verb?.participle, 'understood');
});

test('does not guess unknown verbs', () => {
  assert.equal(findVerb('xyzabc'), null);
});

test('protects valid neither-of construction', () => {
  const result = grammarDetector.detect('Neither of the answers is correct.');

  assert.equal(result.status, 'valid');

  assert.equal(result.isCorrect, true);

  assert.equal(result.errors.length, 0);

  assert.equal(result.protections[0]?.ruleId, 'GP001');
});

test('does not reject plural neither-of agreement', () => {
  const result = grammarDetector.detect('Neither of the answers are correct.');

  assert.notEqual(result.isCorrect, false);
});

test('does not protect a longer unverified sentence', () => {
  const result = grammarDetector.detect('Neither of the answers is correct, but she work here.');

  assert.equal(result.protections.length, 0);
});

test('does not assume correct grammar without evidence', () => {
  const result = grammarDetector.detect('I have been working here for three years.');

  assert.equal(result.status, 'uncertain');

  assert.equal(result.isCorrect, null);
});

test('past time rule provides advisory evidence', () => {
  const result = grammarDetector.detect('Yesterday I go to the office.');

  assert.equal(result.status, 'uncertain');

  assert.equal(result.isCorrect, null);

  assert.ok(result.errors.some((error) => error.ruleId === 'GR009'));
});

test('conditional rule provides advisory evidence', () => {
  const result = grammarDetector.detect('If I will have time, I will call you.');

  assert.equal(result.status, 'uncertain');

  assert.ok(result.errors.some((error) => error.ruleId === 'GR012'));
});

test('does not reject a willingness conditional', () => {
  const result = grammarDetector.detect('If you will help me, we can finish earlier.');

  assert.notEqual(result.isCorrect, false);
});

test('does not reject subjunctive were', () => {
  const result = grammarDetector.detect('If I were you, I would wait.');

  assert.notEqual(result.isCorrect, false);
});

test('does not reject past tense read', () => {
  const result = grammarDetector.detect('She read a book yesterday.');

  assert.notEqual(result.isCorrect, false);
});

test('does not grade quoted grammar examples', () => {
  const result = grammarDetector.detect('What does "she work" mean?');

  assert.equal(result.isCorrect, null);

  assert.equal(result.errors.length, 0);
});

test('skips Indonesian input', () => {
  const result = grammarDetector.detect('Saya sedang bekerja.', 'id');

  assert.equal(result.status, 'skipped');

  assert.equal(result.isCorrect, null);
});

test('skips mixed language', () => {
  const result = grammarDetector.detect('I am working sekarang.', 'mixed');

  assert.equal(result.status, 'skipped');
});

test('skips unknown language', () => {
  const result = grammarDetector.detect('1234', 'unknown');

  assert.equal(result.status, 'skipped');
});

test('skips empty input', () => {
  assert.equal(grammarDetector.detect('').status, 'skipped');
});

test('handles multiple non-overlapping errors', () => {
  const result = grammarDetector.detect('She can speaks English with too much people.');

  assert.equal(result.errors.length, 2);

  assert.equal(result.suggestedSentence, 'She can speak English with too many people.');
});

test('preserves non-negative latency', () => {
  const result = grammarDetector.detect('She works here.');

  assert.ok(Number.isFinite(result.processingTimeMs));

  assert.ok(result.processingTimeMs >= 0);
});

test('creates prompt containing grammar evidence', () => {
  const detection = grammarDetector.detect('He can speaks English.');

  const prompt = buildGrammarEvidencePrompt(detection);

  assert.match(prompt, /GR002/);

  assert.match(prompt, /LOCAL GRAMMAR EVIDENCE/);
});

test('omits prompt when no useful evidence exists', () => {
  const detection = grammarDetector.detect('I have been working here.');

  assert.equal(buildGrammarEvidencePrompt(detection), '');
});
