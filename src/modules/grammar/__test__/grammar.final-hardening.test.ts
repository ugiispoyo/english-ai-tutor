import test from 'node:test';

import assert from 'node:assert/strict';

import { grammarDetectorV11 } from '../grammar.detector.js';

import { filterGrammarContext } from '../grammar.context.js';

import { resolveHybridCorrection } from '../grammar.hybrid-consistency.js';

import { resolvePartialCorrection } from '../grammar.partial-resolution.js';

import { applyContextualGrammarProtection } from '../grammar.context-protection.js';

import { validateCorrectionConsistency } from '../grammar.correction-consistency.js';

import type { CompactResponse } from '../../conversation/conversation.compact.schema.js';

// ==========================================
// 1. ACTUAL LS009 FIXTURE
// ==========================================

const message = 'I did not understood question and I have saw birds.';

const fix = 'I did not understand the question and I have seen birds.';

const model: CompactResponse = {
  lang: 'en',

  correct: false,

  fix,

  why:
    "Kata 'understood' harus diubah menjadi 'understand' setelah 'did not'. " +
    "Kata 'saw' harus diubah menjadi 'seen' karena sudah menggunakan auxiliary 'have'.",

  edits: [
    {
      from: 'understood',
      to: 'understand',
    },
    {
      from: 'saw',
      to: 'seen',
    },
  ],

  idioms: [],

  reply: 'What question did you not understand?',
};

// ==========================================
// 2. ACTUAL LS012 FIXTURE
// ==========================================

const charity = 'I did works of charity.';

const charityModel: CompactResponse = {
  lang: 'en',

  correct: false,

  fix: 'I did work of charity.',

  why:
    'Kata kerja did sudah menunjukkan masa lalu, ' +
    'jadi gunakan work (bukan works) sebagai kata kerja.',

  edits: [
    {
      from: 'works',
      to: 'work',
    },
  ],

  idioms: [],

  reply: 'What kind of charity work do you do?',
};

// ==========================================
// 3. HELPER
// ==========================================

function ctx(text: string) {
  return filterGrammarContext(grammarDetectorV11.detect(text));
}

// ==========================================
// 4. LS009 REGRESSION
// ==========================================

test('LS009: reconcile omitted article metadata from actual model response', () => {
  const context = ctx(message);

  const hybrid = resolveHybridCorrection(model, 'bilingual', context);

  const result = resolvePartialCorrection(hybrid, 'bilingual', context);

  assert.equal(hybrid.status, 'reconciled');

  assert.equal(hybrid.analysis?.replay, 'verified');

  assert.deepEqual(
    hybrid.analysis?.coverage.map((e) => e.status),
    ['matched', 'matched'],
  );

  assert.deepEqual(hybrid.analysis?.remainingStrongRules, []);

  assert.equal(result.status, 'unchanged');

  assert.equal(result.data.fix, fix);

  assert.deepEqual(result.data.edits, [
    {
      from: 'understood',
      to: 'understand',
    },
    {
      from: 'question',
      to: 'the question',
    },
    {
      from: 'saw',
      to: 'seen',
    },
  ]);

  assert.equal(result.data.reply, model.reply);

  assert.match(result.data.why, /Tambahkan "the"/);

  assert.equal(validateCorrectionConsistency(message, result.data).status, 'consistent');

  assert.equal(model.edits.length, 2);
});

// ==========================================
// 5. LS012 REGRESSION
// ==========================================

test('LS012: GP003 blocks actual false correction works -> work', () => {
  const result = applyContextualGrammarProtection(charityModel, ctx(charity));

  assert.equal(result.status, 'protected');

  assert.equal(result.protectionId, 'GP003');

  assert.equal(result.data.correct, true);

  assert.equal(result.data.fix, null);

  assert.deepEqual(result.data.edits, []);

  assert.equal(result.data.why, '');

  assert.equal(result.naturalAlternative, null);
});

// ==========================================
// 6. EXISTING GP003 REGRESSION
// ==========================================

test('existing GP003 natural alternative still works', () => {
  const result = applyContextualGrammarProtection(
    {
      ...charityModel,

      fix: 'I did charity work.',

      edits: [
        {
          from: 'works of charity',
          to: 'charity work',
        },
      ],
    },
    ctx(charity),
  );

  assert.equal(result.status, 'protected');

  assert.equal(result.naturalAlternative, 'I did charity work.');
});

// ==========================================
// 7. INDEPENDENT ERROR PRESERVATION
// ==========================================

test('GP003 must not erase an independent correction', () => {
  const result = applyContextualGrammarProtection(
    {
      ...charityModel,

      fix: 'I did work of charity and I have seen birds.',

      edits: [
        ...charityModel.edits,
        {
          from: 'saw',
          to: 'seen',
        },
      ],
    },
    ctx('I did works of charity and I have saw birds.'),
  );

  assert.equal(result.status, 'unchanged');
});

// ==========================================
// 8. NEGATIVE REGRESSION
// ==========================================

const negativeCases: Array<[string, CompactResponse]> = [
  [
    'unrelated rewrite',
    {
      ...model,

      fix: 'I did not understand the question and I have seen cats.',
    },
  ],
  [
    'missing strong edit',
    {
      ...model,

      edits: [model.edits[0]],
    },
  ],
  [
    'no model article',
    {
      ...model,

      fix: 'I did not understand question and I have seen birds.',

      edits: [model.edits[0]],
    },
  ],
];

for (const [name, invalid] of negativeCases) {
  test(`LS009 negative: ${name} remains blocked`, () => {
    const context = ctx(message);

    const hybrid = resolveHybridCorrection(invalid, 'bilingual', context);

    assert.notEqual(hybrid.status, 'reconciled');

    assert.equal(resolvePartialCorrection(hybrid, 'bilingual', context).status, 'blocked');
  });
}

// ==========================================
// 9. IDIOM SAFETY
// ==========================================

test('idiom hints disable article reconstruction', () => {
  const context = ctx(message);

  const hybrid = resolveHybridCorrection(model, 'bilingual', context, true);

  assert.notEqual(hybrid.status, 'reconciled');

  assert.equal(resolvePartialCorrection(hybrid, 'bilingual', context, true).status, 'blocked');
});

// ==========================================
// 10. CONTEXTUAL PROTECTION SAFETY
// ==========================================

test('noun protection stays active for article repair', () => {
  const context = ctx('I did not understood question and I have saw blades.');

  const hybrid = resolveHybridCorrection(
    {
      ...model,

      fix: 'I did not understand the question and I have seen blades.',
    },
    'bilingual',
    context,
  );

  assert.notEqual(hybrid.status, 'reconciled');
});
