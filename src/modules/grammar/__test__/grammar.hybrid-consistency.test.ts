/* eslint-disable max-lines */
import test from 'node:test';

import assert from 'node:assert/strict';

import { grammarDetectorV11 } from '../grammar.detector.js';

import { filterGrammarContext } from '../grammar.context.js';

import { resolveHybridCorrection } from '../grammar.hybrid-consistency.js';

import type { CompactResponse } from '../../conversation/conversation.compact.schema.js';

// ==========================================
// 1. TEST HELPERS
// ==========================================

function context(text: string) {
  return filterGrammarContext(grammarDetectorV11.detect(text));
}

function response(
  fix: string,

  edits: CompactResponse['edits'],
): CompactResponse {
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

// ==========================================
// 2. DATASET
// ==========================================

const discuss = 'They discussed about the proposal.';

const want = 'I want that you help me.';

const multiple = 'I did not understood the question and I have saw birds.';

const complete = 'I did not understand the question and I have seen birds.';

const partial = 'I did not understand the question and I have saw birds.';

// ==========================================
// 3. CORRECTION AGREEMENT
// ==========================================

test('preserves alternative GR017 deletion edit', () => {
  const data = response(
    'They discussed the proposal.',

    [
      {
        from: 'discussed about',
        to: 'discussed',
      },
    ],
  );

  const result = resolveHybridCorrection(data, 'bilingual', context(discuss));

  assert.equal(result.status, 'consistent');

  assert.equal(result.data, data);

  assert.equal(result.analysis?.coverage[0].status, 'matched');
});

// ==========================================
// 4. CORRECTION EDIT RECONCILIATION
// ==========================================

test('reconciles exact GR017 fix with incomplete edits', () => {
  const data = response(
    'They discussed the proposal.',

    [
      {
        from: 'about',
        to: 'the',
      },
    ],
  );

  const result = resolveHybridCorrection(data, 'bilingual', context(discuss));

  assert.equal(result.status, 'reconciled');

  assert.deepEqual(
    result.data.edits,

    [
      {
        from: 'about the',
        to: 'the',
      },
    ],
  );

  assert.equal(result.data.fix, data.fix);

  assert.equal(result.data.why, context(discuss).detection.errors[0].explanation.id);

  assert.equal(result.data.reply, 'Could you tell me more?');

  // Original object remains immutable.

  assert.equal(data.edits[0].from, 'about');
});

test('reconciles exact GR024 fix with wrong edit', () => {
  const data = response(
    'I want you to help me.',

    [
      {
        from: 'that',
        to: 'to',
      },
    ],
  );

  const result = resolveHybridCorrection(data, 'english', context(want));

  assert.equal(result.status, 'reconciled');

  assert.deepEqual(
    result.data.edits,

    [
      {
        from: 'that you help',
        to: 'you to help',
      },
    ],
  );

  assert.equal(result.data.why, context(want).detection.errors[0].explanation.en);
});

// ==========================================
// 5. INDEPENDENT ERROR PRESERVATION
// ==========================================

test('preserves independent model edits even when fix differs', () => {
  const data = response(
    'They discussed the new proposal.',

    [
      {
        from: 'about the',
        to: 'the',
      },
      {
        from: 'proposal',
        to: 'new proposal',
      },
    ],
  );

  const result = resolveHybridCorrection(data, 'bilingual', context(discuss));

  assert.equal(result.status, 'review');

  assert.equal(result.data, data);

  assert.equal(result.analysis?.replay, 'verified');

  assert.equal(result.analysis?.agreement, 'different_local');
});

test('does not overwrite divergent fix with invalid edits', () => {
  const data = response(
    'They rejected the proposal.',

    [
      {
        from: 'about',
        to: 'the',
      },
    ],
  );

  const result = resolveHybridCorrection(data, 'bilingual', context(discuss));

  assert.equal(result.data, data);
});

// ==========================================
// 6. PARTIAL CORRECTION DETECTION
// ==========================================

test('detects partial correction and remaining strong rule', () => {
  const data = response(
    partial,

    [
      {
        from: 'understood',
        to: 'understand',
      },
    ],
  );

  const result = resolveHybridCorrection(data, 'bilingual', context(multiple));

  assert.equal(result.status, 'review');

  assert.equal(result.analysis?.partial, true);

  assert.deepEqual(
    result.analysis?.coverage.map((e) => e.status),

    ['matched', 'untouched'],
  );

  assert.deepEqual(
    result.analysis?.remainingStrongRules,

    ['GR005'],
  );

  assert.equal(result.data, data);
});

// ==========================================
// 7. MULTIPLE ERROR REGRESSION
// ==========================================

test('preserves multiple independent valid corrections in reverse order', () => {
  const data = response(
    complete,

    [
      {
        from: 'saw',
        to: 'seen',
      },
      {
        from: 'understood',
        to: 'understand',
      },
    ],
  );

  const result = resolveHybridCorrection(data, 'bilingual', context(multiple));

  assert.equal(result.status, 'consistent');

  assert.deepEqual(
    result.analysis?.coverage.map((e) => e.status),

    ['matched', 'matched'],
  );

  assert.equal(result.data, data);
});

test('supports group edit covering multiple strong spans', () => {
  const data = response(
    complete,

    [
      {
        from: multiple,
        to: complete,
      },
    ],
  );

  const result = resolveHybridCorrection(data, 'bilingual', context(multiple));

  assert.equal(result.status, 'consistent');
});

test('does not reconcile multi-error metadata from untrusted suggestion', () => {
  const data = response(
    complete,

    [
      {
        from: 'understood',
        to: 'understand',
      },
    ],
  );

  const result = resolveHybridCorrection(data, 'bilingual', context(multiple));

  assert.equal(result.status, 'review');

  assert.equal(result.data, data);
});

// ==========================================
// 8. EDIT ALIGNMENT SAFETY
// ==========================================

test('repeated source edit is resolved by target', () => {
  const source = 'I have saw birds and I have saw fish.';

  const data = response(
    'I have seen birds and I have saw fish.',

    [
      {
        from: 'saw',

        to: 'seen',
      },
    ],
  );

  const result = resolveHybridCorrection(
    data,

    'bilingual',

    context(source),
  );

  assert.equal(
    result.status,

    'review',
  );

  assert.equal(
    result.analysis?.replay,

    'verified',
  );

  assert.equal(
    result.analysis?.agreement,

    'different_local',
  );

  assert.equal(
    result.analysis?.partial,

    true,
  );

  assert.deepEqual(
    result.analysis?.coverage,

    [
      {
        ruleId: 'GR005',

        startIndex: 7,

        status: 'matched',
      },

      {
        ruleId: 'GR005',

        startIndex: 28,

        status: 'untouched',
      },
    ],
  );

  assert.deepEqual(
    result.analysis?.remainingStrongRules,

    ['GR005'],
  );

  assert.equal(
    result.data,

    data,
  );
});

test('overlapping edits are unverified', () => {
  const data = response(
    'I want you to help me.',

    [
      {
        from: 'that you',
        to: 'you',
      },
      {
        from: 'you help',
        to: 'you to help',
      },
    ],
  );

  const result = resolveHybridCorrection(data, 'bilingual', context(want), true);

  assert.equal(result.analysis?.replay, 'unverified');

  assert.equal(result.data, data);
});

test('substring inside word is not a valid edit span', () => {
  const data = response(
    'I went that you help me.',

    [
      {
        from: 'ant',
        to: 'ent',
      },
    ],
  );

  const result = resolveHybridCorrection(data, 'bilingual', context(want));

  assert.equal(result.analysis?.replay, 'unverified');
});

// ==========================================
// 9. IDIOM SAFETY
// ==========================================

test('idiom hints disable reconciliation', () => {
  const data = response(
    'I want you to help me.',

    [
      {
        from: 'that',
        to: 'to',
      },
    ],
  );

  const result = resolveHybridCorrection(data, 'bilingual', context(want), true);

  assert.equal(result.data, data);
});

test('model idioms disable reconciliation', () => {
  const data = response(
    'I want you to help me.',

    [
      {
        from: 'that',
        to: 'to',
      },
    ],
  );

  data.idioms = [
    {
      phrase: 'a piece of cake',
      context: 'ambiguous',
      meaning: 'Uncertain.',
    },
  ];

  const result = resolveHybridCorrection(data, 'bilingual', context(want));

  assert.equal(result.data, data);
});

// ==========================================
// 10. NEGATIVE REGRESSION
// ==========================================

test('unsupported strong rule does not authorize metadata rewrite', () => {
  const data = response(
    'I have seen birds.',

    [
      {
        from: 'saw',
        to: 'see',
      },
    ],
  );

  const result = resolveHybridCorrection(data, 'bilingual', context('I have saw birds.'));

  assert.equal(result.data, data);
});

test('contextual protected construction remains unchanged by hybrid', () => {
  const data = response(
    'I have seen blades.',

    [
      {
        from: 'saw',
        to: 'seen',
      },
    ],
  );

  const result = resolveHybridCorrection(data, 'bilingual', context('I have saw blades.'));

  assert.equal(result.data, data);
});

test('unchanged fix is not rescued by hybrid', () => {
  const data = response(
    want,

    [
      {
        from: 'that',
        to: 'to',
      },
    ],
  );

  const result = resolveHybridCorrection(data, 'bilingual', context(want));

  assert.equal(result.data, data);
});

test('correct model data is not analyzed', () => {
  const data: CompactResponse = {
    ...response('', []),

    correct: true,

    fix: null,
  };

  const result = resolveHybridCorrection(data, 'bilingual', context(want));

  assert.equal(result.status, 'unchanged');
});

test('missing context is unchanged', () => {
  const data = response(
    'I want you to help me.',

    [
      {
        from: 'that',
        to: 'to',
      },
    ],
  );

  assert.equal(
    resolveHybridCorrection(data, 'bilingual').data,

    data,
  );
});

test('mixed data is unchanged', () => {
  const data: CompactResponse = {
    ...response('I want you to help me.', []),

    lang: 'mixed',

    correct: null,

    fix: null,
  };

  const result = resolveHybridCorrection(data, 'bilingual', context(want));

  assert.equal(result.data, data);
});

// ==========================================
// 11. EVIDENCE RETENTION REGRESSION
// ==========================================

test('reports untouched single strong evidence without replacing model sentence', () => {
  const data = response(
    'They discussed about the budget.',

    [
      {
        from: 'proposal',
        to: 'budget',
      },
    ],
  );

  const result = resolveHybridCorrection(data, 'bilingual', context(discuss));

  assert.equal(result.status, 'review');

  assert.equal(result.analysis?.coverage[0].status, 'untouched');

  assert.deepEqual(
    result.analysis?.remainingStrongRules,

    ['GR017'],
  );

  assert.equal(result.data, data);
});

test('untouched evidence is still reported if the second scan misses it', () => {
  const data = response(
    'They discussed about the new proposal.',

    [
      {
        from: 'proposal',
        to: 'new proposal',
      },
    ],
  );

  const result = resolveHybridCorrection(data, 'bilingual', context(discuss));

  assert.equal(result.status, 'review');

  assert.equal(result.analysis?.coverage[0].status, 'untouched');

  assert.equal(result.data, data);
});

test('verifies complete repeated grammar corrections', () => {
  const source = 'I have saw birds and I have saw fish.';

  const data = response(
    'I have seen birds and I have seen fish.',

    [
      {
        from: 'saw',

        to: 'seen',
      },

      {
        from: 'saw',

        to: 'seen',
      },
    ],
  );

  const result = resolveHybridCorrection(
    data,

    'bilingual',

    context(source),
  );

  assert.equal(
    result.status,

    'consistent',
  );

  assert.equal(
    result.analysis?.replay,

    'verified',
  );

  assert.equal(
    result.analysis?.partial,

    false,
  );

  assert.deepEqual(
    result.analysis?.coverage,

    [
      {
        ruleId: 'GR005',

        startIndex: 7,

        status: 'matched',
      },

      {
        ruleId: 'GR005',

        startIndex: 28,

        status: 'matched',
      },
    ],
  );

  assert.deepEqual(
    result.analysis?.remainingStrongRules,

    [],
  );

  assert.deepEqual(
    result.warnings,

    [],
  );
});

test('matches grammar evidence at correct noun-verb occurrence', () => {
  const source = 'I have saw blades and I have saw birds.';

  const data = response(
    'I have saw blades and I have seen birds.',

    [
      {
        from: 'saw',

        to: 'seen',
      },
    ],
  );

  const result = resolveHybridCorrection(
    data,

    'bilingual',

    context(source),
  );

  assert.equal(
    result.status,

    'consistent',
  );

  assert.equal(
    result.analysis?.replay,

    'verified',
  );

  assert.deepEqual(
    result.analysis?.coverage,

    [
      {
        ruleId: 'GR005',

        startIndex: 29,

        status: 'matched',
      },
    ],
  );

  assert.equal(
    result.analysis?.partial,

    false,
  );

  assert.equal(
    result.data.fix,

    'I have saw blades and I have seen birds.',
  );
});

test('does not reconcile incomplete repeated correction metadata', () => {
  const source = 'I have saw birds and I have saw fish.';

  const data = response(
    'I have seen birds and I have seen fish.',

    [
      {
        from: 'saw',

        to: 'seen',
      },
    ],
  );

  const result = resolveHybridCorrection(
    data,

    'bilingual',

    context(source),
  );

  assert.equal(
    result.status,

    'review',
  );

  assert.equal(
    result.analysis?.replay,

    'unverified',
  );

  assert.equal(
    result.data,

    data,
  );

  assert.ok(result.warnings.includes('Hybrid correction: edit replay unverified'));
});
