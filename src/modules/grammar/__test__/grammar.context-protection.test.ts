import test from 'node:test';

import assert from 'node:assert/strict';

import { grammarDetectorV11 } from '../grammar.detector.js';

import { filterGrammarContext } from '../grammar.context.js';

import { applyContextualGrammarProtection } from '../grammar.context-protection.js';

import { validateCorrectionConsistency } from '../grammar.correction-consistency.js';

import type { CompactResponse } from '../../conversation/conversation.compact.schema.js';

// ==========================================
// 1. TEST HELPERS
// ==========================================

function response(
  fix: string,

  from: string,

  to: string,
): CompactResponse {
  return {
    lang: 'en',

    correct: false,

    fix,

    why: 'Model explanation.',

    edits: [
      {
        from,

        to,
      },
    ],

    idioms: [],

    reply: 'Model reply.',
  };
}

function apply(
  message: string,

  data: CompactResponse,
) {
  const detection = grammarDetectorV11.detect(message);

  const context = filterGrammarContext(detection);

  return applyContextualGrammarProtection(
    data,

    context,
  );
}

// ==========================================
// 2. POSITIVE PROTECTION DATASET
// ==========================================

const positive = [
  ['GP002', 'I have saw blades.', 'I have seen blades.', 'saw', 'seen'],
  ['GP002', 'I have saw blades.', 'I have saw blades.', 'saw', 'saws'],
  ['GP003', 'I did works of charity.', 'I did charity work.', 'works of charity', 'charity work'],
  [
    'GP004',
    'If you will help me, we can finish earlier.',
    'If you help me, we can finish earlier.',
    'will help',
    'help',
  ],
  [
    'GP005',
    'The informations are pending before the court.',
    'The information is pending before the court.',
    'informations',
    'information',
  ],
  [
    'GP006',
    'I have lived here since three years ago.',
    'I have lived here for three years.',
    'since three years ago',
    'for three years',
  ],
  [
    'GP007',
    'Neither of the answers are correct.',
    'Neither of the answers is correct.',
    'are',
    'is',
  ],
] as const;

for (const [id, message, fix, from, to] of positive) {
  test(`${id}: ${message} -> ${fix}`, () => {
    const input = response(fix, from, to);

    const result = apply(message, input);

    assert.equal(
      result.protectionId,

      id,
    );

    assert.equal(
      result.status,

      'protected',
    );

    assert.equal(result.data.correct, true);

    assert.equal(result.data.fix, null);

    assert.equal(result.data.why, '');

    assert.deepEqual(result.data.edits, []);

    assert.equal(
      result.data.reply,

      'Could you tell me more?',
    );

    // Ensure the original model response is immutable.

    assert.equal(input.correct, false);

    assert.equal(
      result.naturalAlternative,

      id === 'GP003' || id === 'GP006' ? fix : null,
    );
  });
}

// ==========================================
// 3. NEGATIVE REGRESSION DATASET
// ==========================================

const negative = [
  ['I have saw birds.', 'I have seen birds.', 'saw', 'seen'],
  [
    'I did not understood the question.',
    'I did not understand the question.',
    'understood',
    'understand',
  ],
  [
    'If we will finish early, we will go home.',
    'If we finish early, we will go home.',
    'we will',
    'we',
  ],
  ['The informations are useful.', 'The information is useful.', 'informations', 'information'],
  ['I have lived here since three years.', 'I have lived here for three years.', 'since', 'for'],
  ['I have saw blades and she go home.', 'I have seen blades and she goes home.', 'saw', 'seen'],
  ['He have saw blades.', 'He has saw blades.', 'have', 'has'],
  ['Neither of the answers are correct.', 'Neither of the answers is wrong.', 'are', 'is'],
  [
    'I have lived here since one years ago.',
    'I have lived here for one year.',
    'since one years ago',
    'for one year',
  ],
] as const;

for (const [message, fix, from, to] of negative) {
  test(`does not suppress: ${message}`, () => {
    const input = response(fix, from, to);

    const result = apply(message, input);

    assert.equal(result.status, 'unchanged');

    assert.equal(result.protectionId, null);

    assert.equal(result.data, input);
  });
}

// ==========================================
// 4. PROTECTION SAFETY
// ==========================================

test('missing context never protects', () => {
  const input = response(
    'I have seen blades.',

    'saw',

    'seen',
  );

  const result = applyContextualGrammarProtection(input);

  assert.equal(result.data, input);
});

test('extra edit prevents contextual override', () => {
  const input = response(
    'I have seen blades.',

    'saw',

    'seen',
  );

  input.edits.push({
    from: 'have',

    to: 'had',
  });

  const result = apply(
    'I have saw blades.',

    input,
  );

  assert.equal(result.data, input);
});

test('independent evidence prevents contextual override', () => {
  const message = 'I have saw blades.';

  const context = filterGrammarContext(grammarDetectorV11.detect(message));

  const independent = grammarDetectorV11.detect('I have saw birds.').errors;

  const input = response(
    'I have seen blades.',

    'saw',

    'seen',
  );

  const result = applyContextualGrammarProtection(
    input,

    {
      ...context,

      detection: {
        ...context.detection,

        errors: independent,
      },
    },
  );

  assert.equal(result.data, input);
});

test('GP001 remains the existing guard responsibility', () => {
  const input = response(
    'Neither of the answers are correct.',

    'is',

    'are',
  );

  const result = apply(
    'Neither of the answers is correct.',

    input,
  );

  assert.equal(result.data, input);
});

// ==========================================
// 5. CORRECTION CONSISTENCY
// ==========================================

test('consistent correction', () => {
  const result = validateCorrectionConsistency(
    'I have saw birds.',

    response('I have seen birds.', 'saw', 'seen'),
  );

  assert.equal(
    result.status,

    'consistent',
  );
});

test('unchanged fix is inconsistent', () => {
  const result = validateCorrectionConsistency(
    'I have saw birds.',

    response('I have saw birds.', 'saw', 'seen'),
  );

  assert.equal(
    result.status,

    'inconsistent',
  );
});

test('unexplained extra change is unverified', () => {
  const result = validateCorrectionConsistency(
    'I have saw birds.',

    response('I had seen birds.', 'saw', 'seen'),
  );

  assert.equal(
    result.status,

    'unverified',
  );
});

test('repeated edit is verified by unique target', () => {
  const result = validateCorrectionConsistency(
    'I have saw blades and I have saw birds.',

    response(
      'I have saw blades and I have seen birds.',

      'saw',

      'seen',
    ),
  );

  assert.equal(
    result.status,

    'consistent',
  );

  assert.deepEqual(
    result.warnings,

    [],
  );
});

test('all no-op edits are inconsistent', () => {
  const result = validateCorrectionConsistency(
    'I saw birds.',

    response('I see birds.', 'saw', 'saw'),
  );

  assert.equal(
    result.status,

    'inconsistent',
  );
});

// ==========================================
// GP003 MODEL EDIT VARIATION REGRESSION
// ==========================================

test('GP003 protects partial noun edit with exact full fix', () => {
  const input = response(
    'I did charity work.',

    'works',

    'work',
  );

  const result = apply(
    'I did works of charity.',

    input,
  );

  assert.equal(result.status, 'protected');

  assert.equal(result.protectionId, 'GP003');

  assert.equal(result.data.correct, true);

  assert.equal(result.data.fix, null);

  assert.equal(result.data.why, '');

  assert.deepEqual(result.data.edits, []);

  assert.equal(
    result.naturalAlternative,

    'I did charity work.',
  );
});

test('GP003 rejects unrelated full correction', () => {
  const input = response(
    'I did volunteer work.',

    'works',

    'work',
  );

  const result = apply(
    'I did works of charity.',

    input,
  );

  assert.equal(result.status, 'unchanged');

  assert.equal(result.protectionId, null);

  assert.equal(result.data, input);
});

test('GP003 does not hide independent subject verb error', () => {
  const input = response(
    'He does charity work.',

    'works',

    'work',
  );

  const result = apply(
    'He do works of charity.',

    input,
  );

  assert.equal(result.status, 'unchanged');

  assert.equal(result.protectionId, null);

  assert.equal(result.data, input);
});

test('GP003 does not protect sentences with additional clauses', () => {
  const input = response(
    'I did charity work and she goes home.',

    'works',

    'work',
  );

  const result = apply(
    'I did works of charity and she go home.',

    input,
  );

  assert.equal(result.status, 'unchanged');

  assert.equal(result.protectionId, null);

  assert.equal(result.data, input);
});

test('GP003 does not protect unrelated noun constructions', () => {
  const input = response(
    'I did my homework.',

    'homeworks',

    'homework',
  );

  const result = apply(
    'I did my homeworks.',

    input,
  );

  assert.equal(result.status, 'unchanged');

  assert.equal(result.protectionId, null);

  assert.equal(result.data, input);
});
