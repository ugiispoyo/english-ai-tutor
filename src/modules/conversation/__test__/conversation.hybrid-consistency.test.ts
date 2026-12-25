import test from 'node:test';

import assert from 'node:assert/strict';

import { grammarDetectorV11 } from '../../grammar/grammar.detector.js';

import { filterGrammarContext } from '../../grammar/grammar.context.js';

import { languageDetector } from '../../language/language.detector.js';

import { conversationContextBuilder } from '../conversation.context.js';

import { resolveConversationRoute } from '../conversation.routing.js';

import { parseConversationResponse } from '../conversation.response.js';

import type { CompactResponse } from '../conversation.compact.schema.js';

import type { ConversationRoutingVersion } from '../conversation.routing.js';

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

function correction(
  fix: string,

  edits: CompactResponse['edits'],
): CompactResponse {
  return {
    ...modelCorrect,

    correct: false,

    fix,

    edits,

    why: 'Model explanation.',
  };
}

// ==========================================
// 2. PIPELINE HELPER
// ==========================================

function parse(
  message: string,

  response: CompactResponse,

  version: ConversationRoutingVersion = 'V7.3',

  grammarEnabled = true,
) {
  const mode = 'bilingual';

  const context = conversationContextBuilder.build(message, mode, []);

  const languageDetection = languageDetector.detect(message);

  const routing = resolveConversationRoute(context, languageDetection, version);

  const contextualGrammar = grammarEnabled
    ? filterGrammarContext(grammarDetectorV11.detect(message))
    : undefined;

  return parseConversationResponse({
    raw: JSON.stringify(response),

    mode,

    context,

    routing,

    languageDetection,

    grammarDetection: contextualGrammar?.detection,

    contextualGrammar,
  });
}

// ==========================================
// 3. EDIT AGREEMENT INTEGRATION
// ==========================================

test('preserves valid model GR017 edit variation', () => {
  const result = parse(
    'They discussed about the proposal.',

    correction(
      'They discussed the proposal.',

      [
        {
          from: 'discussed about',
          to: 'discussed',
        },
      ],
    ),
  );

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.isCorrect, false);

  assert.equal(result.data?.correctedSentence, 'They discussed the proposal.');

  assert.equal(result.data?.corrections[0]?.original, 'discussed about');

  assert.equal(result.data?.corrections[0]?.corrected, 'discussed');

  assert.equal(result.data?.reply, 'Model reply.');

  assert.ok(
    !result.normalizedFields.some((field) => field.startsWith('Hybrid correction reconciled:')),
  );
});

// ==========================================
// 4. RECONCILIATION INTEGRATION
// ==========================================

const reconcileCases = [
  {
    ruleId: 'GR017',

    message: 'They discussed about the proposal.',

    fix: 'They discussed the proposal.',

    invalidEdit: {
      from: 'about',
      to: 'the',
    },

    expectedEdit: {
      from: 'about the',
      to: 'the',
    },
  },
  {
    ruleId: 'GR024',

    message: 'I want that you help me.',

    fix: 'I want you to help me.',

    invalidEdit: {
      from: 'that',
      to: 'to',
    },

    expectedEdit: {
      from: 'that you help',
      to: 'you to help',
    },
  },
];

for (const item of reconcileCases) {
  test(`${item.ruleId} reconciles model correction metadata`, () => {
    const result = parse(
      item.message,

      correction(
        item.fix,

        [item.invalidEdit],
      ),
    );

    assert.equal(result.validJson, true);

    assert.equal(result.validSchema, true);

    assert.equal(result.validationError, null);

    assert.equal(result.data?.isCorrect, false);

    assert.equal(result.data?.correctedSentence, item.fix);

    assert.equal(result.data?.corrections[0]?.original, item.expectedEdit.from);

    assert.equal(result.data?.corrections[0]?.corrected, item.expectedEdit.to);

    assert.ok(result.data?.speech.includes(item.fix));

    assert.equal(result.data?.reply, 'Could you tell me more?');

    assert.ok(result.normalizedFields.includes(`Hybrid correction reconciled: ${item.ruleId}`));
  });
}

// ==========================================
// 5. PARTIAL CORRECTION INTEGRATION
// ==========================================

test('completes verified partial correction without losing model edits', () => {
  const result = parse(
    'I did not understood the question and I have saw birds.',

    correction(
      'I did not understand the question and I have saw birds.',

      [
        {
          from: 'understood',

          to: 'understand',
        },
      ],
    ),
  );

  // ========================================
  // 1. RESPONSE VALIDATION
  // ========================================

  assert.equal(
    result.validJson,

    true,
  );

  assert.equal(
    result.validSchema,

    true,
  );

  assert.equal(
    result.validationError,

    null,
  );

  assert.ok(result.data);

  // ========================================
  // 2. GRAMMAR CLASSIFICATION
  // ========================================

  assert.equal(
    result.data?.detectedLanguage,

    'en',
  );

  assert.equal(
    result.data?.isCorrect,

    false,
  );

  // ========================================
  // 3. COMPLETED CORRECTED SENTENCE
  // ========================================

  const expectedCorrection = 'I did not understand the question and I have seen birds.';

  assert.equal(
    result.data?.correctedSentence,

    expectedCorrection,
  );

  // ========================================
  // 4. CORRECTION COUNT
  // ========================================

  // The model originally returned one edit.
  //
  // Partial Correction Resolver must preserve
  // that edit and add the missing GR005 edit.

  assert.equal(
    result.data?.corrections.length,

    2,
  );

  // ========================================
  // 5. INDEPENDENT CORRECTION PRESERVATION
  // ========================================

  assert.deepEqual(
    result.data?.corrections.map((correction) => ({
      original: correction.original,

      corrected: correction.corrected,
    })),

    [
      {
        original: 'understood',

        corrected: 'understand',
      },

      {
        original: 'saw',

        corrected: 'seen',
      },
    ],
  );

  // ========================================
  // 6. HYBRID DETECTION DIAGNOSTICS
  // ========================================

  assert.ok(result.normalizedFields.includes('Hybrid correction: partial evidence coverage'));

  assert.ok(result.normalizedFields.includes('Hybrid correction: untouched strong evidence'));

  assert.ok(result.normalizedFields.includes('Hybrid correction: remaining strong rules=GR005'));

  // ========================================
  // 7. PARTIAL COMPLETION DIAGNOSTICS
  // ========================================

  assert.ok(result.normalizedFields.includes('Partial correction completed: GR005'));

  assert.equal(
    result.normalizedFields.some((field) => field.startsWith('Partial correction blocked:')),

    false,
  );

  // ========================================
  // 8. FINAL SPEECH VALIDATION
  // ========================================

  // The response composer must use the
  // completed correction instead of the
  // original partial model correction.

  assert.ok(result.data?.speech.includes(expectedCorrection));

  assert.equal(
    result.data?.speech.includes('I did not understand the question and I have saw birds.'),

    false,
  );

  // ========================================
  // 9. NATURAL ALTERNATIVE VALIDATION
  // ========================================

  assert.equal(
    result.data?.naturalAlternative,

    null,
  );
});

// ==========================================
// 6. MULTIPLE CORRECTIONS
// ==========================================

test('preserves independent valid model corrections', () => {
  const result = parse(
    'I did not understood the question and I have saw birds.',

    correction(
      'I did not understand the question and I have seen birds.',

      [
        {
          from: 'understood',
          to: 'understand',
        },
        {
          from: 'saw',
          to: 'seen',
        },
      ],
    ),
  );

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.corrections.length, 2);

  assert.ok(
    !result.normalizedFields.some((field) => field.startsWith('Hybrid correction reconciled:')),
  );
});

test('preserves divergent model fix for review', () => {
  const result = parse(
    'They discussed about the proposal.',

    correction(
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
    ),
  );

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.correctedSentence, 'They discussed the new proposal.');

  assert.equal(result.data?.corrections.length, 2);

  assert.ok(result.normalizedFields.includes('Hybrid correction: different local suggestion'));
});

// ==========================================
// 7. GP001–GP007 REGRESSION
// ==========================================

const protectionCases = [
  [
    'GP001',
    'Neither of the answers is correct.',
    'Neither of the answers are correct.',
    'is',
    'are',
  ],
  ['GP002', 'I have saw blades.', 'I have seen blades.', 'saw', 'seen'],
  ['GP003', 'I did works of charity.', 'I did charity work.', 'works', 'work'],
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

for (const [id, message, fix, from, to] of protectionCases) {
  test(`${id} remains isolated from hybrid reconciliation`, () => {
    const result = parse(
      message,

      correction(
        fix,

        [
          {
            from,
            to,
          },
        ],
      ),
    );

    assert.equal(result.validSchema, true);

    assert.equal(result.data?.isCorrect, true);

    assert.equal(result.data?.correctedSentence, null);

    assert.deepEqual(result.data?.corrections, []);

    assert.ok(result.normalizedFields.includes(`False correction prevented: ${id}`));

    assert.ok(!result.normalizedFields.some((field) => field.startsWith('Hybrid correction')));

    if (id === 'GP003' || id === 'GP006') {
      assert.equal(result.data?.naturalAlternative, fix);
    }
  });
}

// ==========================================
// 8. EXISTING ENFORCEMENT REGRESSION
// ==========================================

for (const item of reconcileCases) {
  test(`${item.ruleId} false acceptance enforcement remains active`, () => {
    const result = parse(
      item.message,

      modelCorrect,
    );

    assert.equal(result.validSchema, true);

    assert.equal(result.data?.isCorrect, false);

    assert.equal(result.data?.correctedSentence, item.fix);

    assert.ok(result.normalizedFields.includes(`Strong grammar evidence enforced: ${item.ruleId}`));

    assert.ok(!result.normalizedFields.some((field) => field.startsWith('Hybrid correction')));
  });
}

// ==========================================
// 9. VERSION ISOLATION
// ==========================================

test('V7.2.1 does not activate hybrid reconciliation', () => {
  const result = parse(
    'I want that you help me.',

    correction(
      'I want you to help me.',

      [
        {
          from: 'that',
          to: 'to',
        },
      ],
    ),

    'V7.2.1',
  );

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.corrections[0]?.original, 'that');

  assert.ok(!result.normalizedFields.some((field) => field.startsWith('Hybrid correction')));
});

test('grammar disabled does not activate hybrid reconciliation', () => {
  const result = parse(
    'I want that you help me.',

    correction(
      'I want you to help me.',

      [
        {
          from: 'that',
          to: 'to',
        },
      ],
    ),

    'V7.3',

    false,
  );

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.corrections[0]?.original, 'that');
});

// ==========================================
// 10. EXISTING SCHEMA SAFETY
// ==========================================

test('invalid compact response is not rescued by hybrid', () => {
  const result = parse(
    'I want that you help me.',

    {
      ...correction('I want you to help me.', []),
    },
  );

  assert.equal(result.validJson, true);

  assert.equal(result.validSchema, false);

  assert.equal(result.data, null);
});
