import test from 'node:test';
import assert from 'node:assert/strict';

import { reconstructCorrection, resolveEditPositions } from '../grammar.edit-position.js';

import { validateCorrectionConsistency } from '../grammar.correction-consistency.js';

import { grammarDetectorV11 } from '../grammar.detector.js';

import { filterGrammarContext } from '../grammar.context.js';

import { resolveHybridCorrection } from '../grammar.hybrid-consistency.js';

import { resolvePartialCorrection } from '../grammar.partial-resolution.js';

import type { CompactResponse } from '../../conversation/conversation.compact.schema.js';

// ==========================================
// 1. TYPES
// ==========================================

type Edit = CompactResponse['edits'][number];

// ==========================================
// 2. TEST CONSTANTS
// ==========================================

const saw = {
  from: 'saw',
  to: 'seen',
};

const understood = {
  from: 'understood',
  to: 'understand',
};

const repeated = 'I have saw birds and I have saw fish.';

const repeatedFix = 'I have seen birds and I have seen fish.';

const source = 'I did not understood the question and I have saw birds.';

const partial = 'I did not understand the question and I have saw birds.';

const complete = 'I did not understand the question and I have seen birds.';

const noun = 'I have saw blades and I have saw birds.';

// ==========================================
// 3. TEST HELPERS
// ==========================================

function response(fix: string, edits: Edit[]): CompactResponse {
  return {
    lang: 'en',
    correct: false,
    fix,
    edits,
    why: 'Model explanation.',
    idioms: [],
    reply: 'Model reply.',
  };
}

function context(text: string) {
  return filterGrammarContext(grammarDetectorV11.detect(text));
}

function run(text: string, fix: string, edits: Edit[], hasIdiomHints = false) {
  const ctx = context(text);

  const data = response(fix, edits);

  const hybrid = resolveHybridCorrection(data, 'bilingual', ctx, hasIdiomHints);

  const result = resolvePartialCorrection(hybrid, 'bilingual', ctx, hasIdiomHints);

  return {
    hybrid,
    result,
    data,
  };
}

// ==========================================
// 4. POSITION RESOLUTION
// ==========================================

test('identical duplicate edits map to distinct occurrences', () => {
  const result = resolveEditPositions(repeated, [saw, saw], repeatedFix);

  assert.equal(result.status, 'verified');

  assert.deepEqual(
    result.positions?.map((edit) => edit.start),
    [7, 28],
  );

  assert.equal(reconstructCorrection(repeated, result.positions ?? []), repeatedFix);

  assert.equal(
    validateCorrectionConsistency(repeated, response(repeatedFix, [saw, saw])).status,
    'consistent',
  );
});

test('target selects second occurrence and preserves noun', () => {
  const result = resolveEditPositions(noun, [saw], 'I have saw blades and I have seen birds.');

  assert.equal(result.status, 'verified');

  assert.deepEqual(
    result.positions?.map((edit) => edit.start),
    [29],
  );
});

test('different replacements of same source use target not array order', () => {
  const result = resolveEditPositions(
    'red red',
    [
      {
        from: 'red',
        to: 'blue',
      },
      {
        from: 'red',
        to: 'green',
      },
    ],
    'green blue',
  );

  assert.equal(result.status, 'verified');

  assert.deepEqual(
    result.positions?.map((edit) => edit.edit.to),
    ['green', 'blue'],
  );
});

// ==========================================
// 5. POSITION NEGATIVE REGRESSION
// ==========================================

test('ambiguous assignment remains unverified', () => {
  const result = resolveEditPositions(
    'a a a',
    [
      {
        from: 'a a',
        to: 'a',
      },
    ],
    'a a',
  );

  assert.equal(result.status, 'ambiguous');
});

test('duplicate edit count cannot exceed available spans', () => {
  const result = resolveEditPositions('I have saw birds.', [saw, saw], 'I have seen birds.');

  assert.equal(result.status, 'unverified');
});

test('overlapping spans rejected', () => {
  const result = resolveEditPositions(
    'a b c',
    [
      {
        from: 'a b',
        to: 'a',
      },
      {
        from: 'b c',
        to: 'c',
      },
    ],
    'a c',
  );

  assert.equal(result.status, 'unverified');
});

test('substring of word rejected', () => {
  const result = resolveEditPositions('sawdust', [saw], 'seendust');

  assert.equal(result.status, 'unverified');
});

test('no op rejected', () => {
  const result = resolveEditPositions(
    'a b',
    [
      {
        from: 'a',
        to: 'a',
      },
    ],
    'a b',
  );

  assert.equal(result.status, 'unverified');
});

// ==========================================
// 6. SEARCH SAFETY LIMITS
// ==========================================

test('edit count limit', () => {
  const result = resolveEditPositions(
    repeated,
    Array.from({ length: 33 }, () => saw),
    repeatedFix,
  );

  assert.equal(result.status, 'limit');
});

test('candidate count limit', () => {
  const result = resolveEditPositions(
    'a '.repeat(129),
    [
      {
        from: 'a',
        to: 'b',
      },
    ],
    'b ' + 'a '.repeat(128),
  );

  assert.equal(result.status, 'limit');
});

test('search budget limit', () => {
  const result = resolveEditPositions(
    'a '.repeat(32),

    Array.from({ length: 16 }, () => ({
      from: 'a',
      to: 'b',
    })),

    'c '.repeat(32),
  );

  assert.equal(result.status, 'limit');
});

// ==========================================
// 7. REPEATED CORRECTION CONSISTENCY
// ==========================================

test('complete repeated correction passes both validators', () => {
  const { hybrid, result, data } = run(repeated, repeatedFix, [saw, saw]);

  assert.equal(hybrid.status, 'consistent');

  assert.deepEqual(
    hybrid.analysis?.coverage.map((evidence) => evidence.status),
    ['matched', 'matched'],
  );

  assert.equal(result.status, 'unchanged');

  assert.equal(result.data, data);
});

// ==========================================
// 8. PARTIAL CORRECTION COMPLETION
// ==========================================

test('completes verified GR005 partial correction', () => {
  const { result, data } = run(source, partial, [understood]);

  assert.equal(result.status, 'completed');

  assert.equal(result.data.fix, complete);

  assert.deepEqual(result.data.edits, [understood, saw]);

  assert.match(result.data.why, /Model explanation/);

  assert.match(result.data.why, /past participle/);

  // Original model response must not mutate.

  assert.equal(data.fix, partial);

  assert.equal(validateCorrectionConsistency(source, result.data).status, 'consistent');
});

test('completes verified GR001 partial correction in reverse order', () => {
  const { result } = run(source, 'I did not understood the question and I have seen birds.', [saw]);

  assert.equal(result.status, 'completed');

  assert.equal(result.data.fix, complete);

  assert.deepEqual(result.data.edits, [understood, saw]);
});

test('completes repeated partial with two occurrences', () => {
  const { result } = run(repeated, 'I have seen birds and I have saw fish.', [saw]);

  assert.equal(result.status, 'completed');

  assert.equal(result.data.fix, repeatedFix);

  assert.deepEqual(result.data.edits, [saw, saw]);
});

// ==========================================
// 9. INDEPENDENT ERROR PRESERVATION
// ==========================================

test('preserves independent capitalization correction', () => {
  const text = 'i did not understood the question and I have saw birds.';

  const { result } = run(text, partial, [
    {
      from: 'i',
      to: 'I',
    },
    understood,
  ]);

  assert.equal(result.status, 'completed');

  assert.equal(result.data.fix, complete);

  assert.deepEqual(result.data.edits, [
    {
      from: 'i',
      to: 'I',
    },
    understood,
    saw,
  ]);
});

// ==========================================
// 10. CONTEXT PROTECTION REGRESSION
// ==========================================

test('noun and verb in same sentence: correct target passes', () => {
  const { result, hybrid } = run(noun, 'I have saw blades and I have seen birds.', [saw]);

  assert.equal(hybrid.status, 'consistent');

  assert.equal(result.status, 'unchanged');
});

test('noun and verb in same sentence: wrong occurrence repaired', () => {
  const { result } = run(noun, 'I have seen blades and I have saw birds.', [saw]);

  assert.equal(result.status, 'completed');

  assert.equal(result.data.fix, 'I have saw blades and I have seen birds.');

  assert.deepEqual(result.data.edits, [saw]);
});

test('noun and verb in same sentence: blanket correction repaired', () => {
  const { result } = run(noun, 'I have seen blades and I have seen birds.', [saw, saw]);

  assert.equal(result.status, 'completed');

  assert.equal(result.data.fix, 'I have saw blades and I have seen birds.');

  assert.deepEqual(result.data.edits, [saw]);
});

// ==========================================
// 11. PARTIAL CORRECTION NEGATIVE REGRESSION
// ==========================================

test('unverified partial metadata cannot be repaired', () => {
  const { result } = run(source, partial, [
    {
      from: 'understood',
      to: 'understanding',
    },
  ]);

  assert.equal(result.status, 'blocked');
});

test('idiom hints disable automatic completion', () => {
  const { result } = run(source, partial, [understood], true);

  assert.equal(result.status, 'blocked');
});

test('unsupported GR005 context cannot be auto-completed', () => {
  const { result } = run(
    'I did not understood the question and I have saw the film.',

    'I did not understand the question and I have saw the film.',

    [understood],
  );

  assert.equal(result.status, 'blocked');
});

test('advisory evidence is not automatically converted into an error', () => {
  const text = 'If we will finish early, we will go home.';

  const { result } = run(text, 'If we will finish sooner, we will go home.', [
    {
      from: 'early',
      to: 'sooner',
    },
  ]);

  assert.equal(result.status, 'unchanged');
});

test('complete correction remains unchanged', () => {
  const { result, data } = run(source, complete, [understood, saw]);

  assert.equal(result.status, 'unchanged');

  assert.equal(result.data, data);
});

// eslint-disable-next-line max-len
test('different local suggestion with untouched evidence is blocked even if second scan misses it', () => {
  const { result } = run(
    'They discussed about the proposal.',

    'They discussed about the new proposal.',

    [
      {
        from: 'proposal',
        to: 'new proposal',
      },
    ],
  );

  assert.equal(result.status, 'blocked');
});

// ==========================================
// 12. VALID SENTENCE PRESERVATION
// ==========================================

test('correct response never enters partial resolution', () => {
  const ctx = context('Neither of the answers is correct.');

  const data: CompactResponse = {
    ...response('', []),
    correct: true,
    fix: null,
  };

  const hybrid = resolveHybridCorrection(data, 'bilingual', ctx);

  const result = resolvePartialCorrection(hybrid, 'bilingual', ctx);

  assert.equal(result.status, 'unchanged');
});

// ==========================================
// 13. OFFSET SHIFT REGRESSION
// ==========================================

test('preserves independent article insertion and remaps shifted offset', () => {
  const text = 'I did not understood question and I have saw birds.';

  const { result } = run(text, partial, [
    understood,
    {
      from: 'question',
      to: 'the question',
    },
  ]);

  assert.equal(result.status, 'completed');

  assert.equal(result.data.fix, complete);

  assert.deepEqual(result.data.edits, [
    understood,
    {
      from: 'question',
      to: 'the question',
    },
    saw,
  ]);
});

// ==========================================
// 14. UNVERIFIED METADATA REGRESSION
// ==========================================

test('unverified strong metadata blocks even when target has no remaining rules', () => {
  const { result } = run(source, complete, [understood]);

  assert.equal(result.status, 'blocked');
});
