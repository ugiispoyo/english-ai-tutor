import test from 'node:test';
import assert from 'node:assert/strict';

import { grammarDetectorV11 } from '../grammar.detector.js';

import { filterGrammarContext } from '../grammar.context.js';

import { resolveContextualGrammarConflict } from '../grammar.context-resolution.js';

import { resolveHybridCorrection } from '../grammar.hybrid-consistency.js';

import { resolvePartialCorrection } from '../grammar.partial-resolution.js';

import { validateCorrectionConsistency } from '../grammar.correction-consistency.js';

import type { CompactResponse } from '../../conversation/conversation.compact.schema.js';

// ==========================================
// 1. FIXTURES
// ==========================================

const original = 'I have saw blades and I have saw birds.';

const expectedFix = 'I have saw blades and I have seen birds.';

const saw = {
  from: 'saw',
  to: 'seen',
};

const correctResponse: CompactResponse = {
  lang: 'en',
  correct: true,
  fix: null,
  why: '',
  edits: [],
  idioms: [],
  reply: 'What kind of birds have you seen?',
};

function context(message: string) {
  return filterGrammarContext(grammarDetectorV11.detect(message));
}

function correction(fix: string, edits: CompactResponse['edits']): CompactResponse {
  return {
    lang: 'en',
    correct: false,
    fix,
    why: 'Model explanation.',
    edits,
    idioms: [],
    reply: 'Model reply.',
  };
}

// ==========================================
// 2. FALSE ACCEPTANCE
// ==========================================

test('resolves GC001 and GR005 false acceptance', () => {
  const result = resolveContextualGrammarConflict(correctResponse, 'bilingual', context(original));

  assert.ok(result);

  assert.equal(result.data.correct, false);

  assert.equal(result.data.fix, expectedFix);

  assert.deepEqual(result.data.edits, [saw]);

  assert.ok(result.data.why.includes('past participle'));

  assert.ok(result.data.why.includes('frasa kata benda'));

  assert.ok(
    result.warnings.includes('Context-aware correction resolved: GC001/GR005 (false_acceptance)'),
  );

  assert.equal(validateCorrectionConsistency(original, result.data).status, 'consistent');
});

// ==========================================
// 3. PARTIAL RESOLVER INTEGRATION
// ==========================================

test('partial resolver handles contextual false acceptance before eligibility', () => {
  const ctx = context(original);

  const hybrid = resolveHybridCorrection(correctResponse, 'bilingual', ctx);

  const result = resolvePartialCorrection(hybrid, 'bilingual', ctx);

  assert.equal(result.status, 'completed');

  assert.equal(result.data.correct, false);

  assert.equal(result.data.fix, expectedFix);

  assert.deepEqual(result.data.edits, [saw]);
});

// ==========================================
// 4. METADATA RECONCILIATION
// ==========================================

test('reconciles duplicate metadata when the exact fix preserves the noun', () => {
  const data = correction(expectedFix, [saw, saw]);

  const result = resolveContextualGrammarConflict(data, 'bilingual', context(original));

  assert.ok(result);

  assert.equal(result.data.fix, expectedFix);

  assert.deepEqual(result.data.edits, [saw]);

  assert.ok(
    result.warnings.includes(
      'Context-aware correction resolved: GC001/GR005 (metadata_reconciliation)',
    ),
  );
});

// ==========================================
// 5. VALID RESPONSE PRESERVATION
// ==========================================

test('does not overwrite verified model correction', () => {
  const data = correction(expectedFix, [saw]);

  const result = resolveContextualGrammarConflict(data, 'bilingual', context(original));

  assert.equal(result, null);
});

test('preserves verified multi-token edit', () => {
  const data = correction(expectedFix, [
    {
      from: 'have saw',
      to: 'have seen',
    },
  ]);

  const result = resolveContextualGrammarConflict(data, 'bilingual', context(original));

  assert.equal(result, null);
});

// ==========================================
// 6. PROTECTED NOUN SAFETY
// ==========================================

test('safely repairs blanket replacement of both occurrences', () => {
  const data = correction('I have seen blades and I have seen birds.', [saw, saw]);

  const result = resolveContextualGrammarConflict(data, 'bilingual', context(original));

  assert.ok(result);

  assert.equal(result.data.fix, expectedFix);

  assert.deepEqual(result.data.edits, [saw]);

  assert.ok(
    result.warnings.includes(
      'Context-aware correction resolved: GC001/GR005 (unsafe_model_fix_replaced)',
    ),
  );
});

test('safely repairs incorrect replacement of protected noun', () => {
  const data = correction('I have seen blades and I have saw birds.', [saw]);

  const result = resolveContextualGrammarConflict(data, 'bilingual', context(original));

  assert.ok(result);

  assert.equal(result.data.fix, expectedFix);

  assert.deepEqual(result.data.edits, [saw]);
});

// ==========================================
// 7. NEGATIVE REGRESSION
// ==========================================

const unsupportedCases = [
  'I have saw blades.',
  'I have saw birds.',
  'I have saw blades and she go home.',
  'I have saw blades and I have seen birds.',
  'I have saw blades and I have saw the film.',
  'I have saw blades and I have saw birds and she go home.',
  '"I have saw blades and I have saw birds."',
];

for (const message of unsupportedCases) {
  test(`does not enforce: ${message}`, () => {
    const result = resolveContextualGrammarConflict(correctResponse, 'bilingual', context(message));

    assert.equal(result, null);
  });
}

// ==========================================
// 8. CONTEXT SAFETY
// ==========================================

test('does not resolve when idiom hints exist', () => {
  const result = resolveContextualGrammarConflict(
    correctResponse,
    'bilingual',
    context(original),
    true,
  );

  assert.equal(result, null);
});

test('does not resolve without contextual grammar', () => {
  const result = resolveContextualGrammarConflict(correctResponse, 'bilingual');

  assert.equal(result, null);
});

test('does not resolve without GC001 hint', () => {
  const ctx = context(original);

  const result = resolveContextualGrammarConflict(correctResponse, 'bilingual', {
    ...ctx,
    hints: [],
  });

  assert.equal(result, null);
});

test('does not enforce evidence below existing confidence threshold', () => {
  const ctx = context(original);

  const result = resolveContextualGrammarConflict(correctResponse, 'bilingual', {
    ...ctx,

    detection: {
      ...ctx.detection,

      errors: ctx.detection.errors.map((item) => ({
        ...item,
        confidence: 0.5,
      })),
    },
  });

  assert.equal(result, null);
});

// ==========================================
// 9. POSITION SAFETY
// ==========================================

test('does not resolve evidence pointing to the protected occurrence', () => {
  const ctx = context(original);

  const firstOccurrence = original.indexOf('saw');

  const result = resolveContextualGrammarConflict(correctResponse, 'bilingual', {
    ...ctx,

    detection: {
      ...ctx.detection,

      errors: ctx.detection.errors.map((item) => ({
        ...item,

        startIndex: firstOccurrence,

        endIndex: firstOccurrence + 3,
      })),
    },
  });

  assert.equal(result, null);
});

// ==========================================
// 10. LANGUAGE MODE
// ==========================================

test('uses English explanation in English mode', () => {
  const result = resolveContextualGrammarConflict(correctResponse, 'english', context(original));

  assert.ok(result);

  assert.ok(result.data.why.includes('noun phrase'));

  assert.ok(result.data.why.includes('past participle seen'));
});

// ==========================================
// 11. INPUT IMMUTABILITY
// ==========================================

test('does not mutate original model response', () => {
  const data = structuredClone(correctResponse);

  const before = structuredClone(data);

  resolveContextualGrammarConflict(data, 'bilingual', context(original));

  assert.deepEqual(data, before);
});
