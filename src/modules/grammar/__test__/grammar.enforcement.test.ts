import test from 'node:test';

import assert from 'node:assert/strict';

import { grammarDetectorV11 } from '../grammar.detector.js';

import { filterGrammarContext } from '../grammar.context.js';

import {
  applyStrongGrammarEnforcement,
  buildDeterministicCorrection,
} from '../grammar.enforcement.js';

import { validateCorrectionConsistency } from '../grammar.correction-consistency.js';

import { grammarBenchmarkDataset } from '../grammar.dataset.js';

import {
  negativeRegressionDataset,
  safetyRegressionDataset,
} from '../grammar.regression.dataset.js';

import type { CompactResponse } from '../../conversation/conversation.compact.schema.js';

// ==========================================
// 1. MOCK MODEL RESPONSE
// ==========================================

const modelCorrect: CompactResponse = {
  lang: 'en',

  correct: true,

  fix: null,

  why: '',

  edits: [],

  idioms: [],

  reply: 'Model reply.',
};

// ==========================================
// 2. TEST HELPER
// ==========================================

function contextual(text: string) {
  return filterGrammarContext(grammarDetectorV11.detect(text));
}

// ==========================================
// 3. POSITIVE ENFORCEMENT DATASET
// ==========================================

const positive = [
  [
    'GR017',
    'We need to discuss about the deployment strategy.',
    'We need to discuss the deployment strategy.',
  ],
  ['GR017', 'They discussed about the proposal.', 'They discussed the proposal.'],
  ['GR017', 'We need to discuss about the budget.', 'We need to discuss the budget.'],
  ['GR024', 'I want that you help me.', 'I want you to help me.'],
  ['GR024', 'She wants that we finish early.', 'She wants us to finish early.'],
  ['GR024', 'They want that he call them.', 'They want him to call them.'],
] as const;

for (const [id, source, fix] of positive) {
  test(`${id} enforces ${source}`, () => {
    const c = contextual(source);

    const result = applyStrongGrammarEnforcement(
      modelCorrect,

      'bilingual',

      c,
    );

    assert.equal(
      result.status,

      'enforced',
    );

    assert.equal(result.data.correct, false);

    assert.equal(result.data.fix, fix);

    assert.equal(
      result.data.why,

      c.detection.errors[0].explanation.id,
    );

    assert.ok(result.data.edits[0].to.trim());

    assert.equal(
      result.data.reply,

      'Could you tell me more?',
    );

    assert.ok(result.warnings.includes(`Strong grammar evidence enforced: ${id}`));

    assert.equal(
      validateCorrectionConsistency(
        source,

        result.data,
      ).status,

      'consistent',
    );

    // Original response must remain immutable.

    assert.equal(
      modelCorrect.correct,

      true,
    );
  });
}

// ==========================================
// 4. CORRECTION BUILDER TEST
// ==========================================

test('GR017 deletion has a schema-compatible edit', () => {
  const correction = buildDeterministicCorrection(contextual(positive[0][1]));

  assert.deepEqual(
    correction?.edit,

    {
      from: 'about the',

      to: 'the',
    },
  );
});

test('English mode uses English explanation', () => {
  const c = contextual(positive[3][1]);

  const result = applyStrongGrammarEnforcement(
    modelCorrect,

    'english',

    c,
  );

  assert.equal(
    result.data.why,

    c.detection.errors[0].explanation.en,
  );
});

// ==========================================
// 5. NEGATIVE REGRESSION DATASET
// ==========================================

const negative = [
  // GP001–GP007.

  'I have saw blades.',

  'I did works of charity.',

  'If you will help me, we can finish earlier.',

  'The informations are pending before the court.',

  'I have lived here since three years ago.',

  'Neither of the answers are correct.',

  'Neither of the answers is correct.',

  // Advisory evidence.

  'If we will finish early, we will go home.',

  // Valid GR017 and GR024 variants.

  'We discussed about ten issues.',

  'She wants that book.',

  'I want you to help me.',

  // Independent grammar errors.

  'We need to discuss about the plan and she go home.',

  'He discuss about the issue.',

  'I want that you help you.',

  'I want that you help me and he go home.',

  // Unsupported strong rules.
  // These remain model-driven for now.

  'I have saw birds.',

  'I have lived here since three years.',

  // Quoted example.

  '"I want that you help me."',

  // Non-English input.

  'Apa arti kata reliable?',
];

for (const text of negative) {
  test(`does not enforce ${text}`, () => {
    const result = applyStrongGrammarEnforcement(
      modelCorrect,

      'bilingual',

      contextual(text),
    );

    assert.notEqual(
      result.status,

      'enforced',
    );

    assert.equal(
      result.data,

      modelCorrect,
    );
  });
}

// ==========================================
// 6. EXISTING DATASET REGRESSION
// ==========================================

test('all existing correct-sentence datasets remain protected', () => {
  const cases = [
    ...grammarBenchmarkDataset,

    ...negativeRegressionDataset,

    ...safetyRegressionDataset,
  ].filter((item) => item.expectedCorrect);

  assert.ok(cases.length > 0);

  for (const item of cases) {
    const result = applyStrongGrammarEnforcement(
      modelCorrect,

      'bilingual',

      contextual(item.text),
    );

    assert.notEqual(
      result.status,

      'enforced',

      item.text,
    );
  }
});

// ==========================================
// 7. SAFETY GUARD TESTS
// ==========================================

test('missing context is unchanged', () => {
  const result = applyStrongGrammarEnforcement(
    modelCorrect,

    'bilingual',
  );

  assert.equal(
    result.data,

    modelCorrect,
  );
});

test('advisory confidence cannot force even allowlisted rule', () => {
  const c = contextual(positive[0][1]);

  c.detection.errors[0].confidence = 0.82;

  const result = applyStrongGrammarEnforcement(
    modelCorrect,

    'bilingual',

    c,
  );

  assert.equal(
    result.status,

    'abstained',
  );
});

test('wrong evidence offsets cannot force', () => {
  const c = contextual(positive[0][1]);

  c.detection.errors[0].startIndex += 1;

  assert.equal(
    buildDeterministicCorrection(c),

    null,
  );
});

test('unexpected suggestion cannot force', () => {
  const c = contextual(positive[0][1]);

  c.detection.suggestedSentence = 'We need to cancel the deployment.';

  assert.equal(
    buildDeterministicCorrection(c),

    null,
  );
});

test('multiple errors cannot force', () => {
  const c = contextual(positive[0][1]);

  c.detection.errors.push(...contextual(positive[3][1]).detection.errors);

  assert.equal(
    buildDeterministicCorrection(c),

    null,
  );
});

test('context hint prevents enforcement', () => {
  const c = contextual(positive[0][1]);

  c.hints = contextual('I have saw blades.').hints;

  assert.equal(
    buildDeterministicCorrection(c),

    null,
  );
});

test('suppressed context prevents enforcement', () => {
  const c = contextual(positive[0][1]);

  c.suppressed = contextual('If you will help me, we can finish earlier.').suppressed;

  assert.equal(
    buildDeterministicCorrection(c),

    null,
  );
});

test('existing protection prevents enforcement', () => {
  const c = contextual(positive[0][1]);

  c.detection.protections = contextual('Neither of the answers is correct.').detection.protections;

  assert.equal(
    buildDeterministicCorrection(c),

    null,
  );
});

test('model correction already present remains unchanged', () => {
  const data: CompactResponse = {
    ...modelCorrect,

    correct: false,

    fix: positive[0][2],

    why: 'Already corrected.',

    edits: [
      {
        from: 'about the',

        to: 'the',
      },
    ],
  };

  const result = applyStrongGrammarEnforcement(
    data,

    'bilingual',

    contextual(positive[0][1]),
  );

  assert.equal(
    result.data,

    data,
  );
});

test('mixed data is not enforced', () => {
  const data: CompactResponse = {
    ...modelCorrect,

    lang: 'mixed',

    correct: null,
  };

  const result = applyStrongGrammarEnforcement(
    data,

    'bilingual',

    contextual(positive[0][1]),
  );

  assert.equal(
    result.data,

    data,
  );
});
