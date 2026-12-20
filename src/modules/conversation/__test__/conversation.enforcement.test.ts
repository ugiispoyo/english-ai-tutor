import test from 'node:test';

import assert from 'node:assert/strict';

import { grammarDetectorV11 } from '../../grammar/grammar.detector.js';

import { filterGrammarContext } from '../../grammar/grammar.context.js';

import { languageDetector } from '../../language/language.detector.js';

import { conversationContextBuilder } from '../conversation.context.js';

import { resolveConversationRoute } from '../conversation.routing.js';

import { parseConversationResponse } from '../conversation.response.js';

import type { ConversationRoutingVersion } from '../conversation.routing.js';

import type { ConversationMode } from '../conversation.types.js';

import type { CompactResponse } from '../conversation.compact.schema.js';

// ==========================================
// 1. MOCK RESPONSES
// ==========================================

const modelCorrect: CompactResponse = {
  lang: 'en',

  correct: true,

  fix: null,

  why: '',

  edits: [],

  idioms: [],

  reply: 'Model follow-up question.',
};

function modelCorrection(
  fix: string,

  from: string,

  to: string,
): CompactResponse {
  return {
    ...modelCorrect,

    correct: false,

    fix,

    why: 'Model explanation.',

    edits: [
      {
        from,

        to,
      },
    ],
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

  mode: ConversationMode = 'bilingual',
) {
  const context = conversationContextBuilder.build(
    message,

    mode,

    [],
  );

  const languageDetection = languageDetector.detect(message);

  const routing = resolveConversationRoute(
    context,

    languageDetection,

    version,
  );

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
// 3. STRONG EVIDENCE INTEGRATION
// ==========================================

const strongCases = [
  {
    ruleId: 'GR017',

    message: 'We need to discuss about the deployment strategy.',

    fix: 'We need to discuss the deployment strategy.',

    from: 'about the',

    to: 'the',
  },
  {
    ruleId: 'GR024',

    message: 'I want that you help me.',

    fix: 'I want you to help me.',

    from: 'that you help',

    to: 'you to help',
  },
];

for (const item of strongCases) {
  test(`${item.ruleId} resolves model false acceptance`, () => {
    const result = parse(
      item.message,

      modelCorrect,
    );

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

    assert.equal(
      result.data?.detectedLanguage,

      'en',
    );

    assert.equal(
      result.data?.isCorrect,

      false,
    );

    assert.equal(
      result.data?.correctedSentence,

      item.fix,
    );

    assert.equal(
      result.data?.naturalAlternative,

      null,
    );

    assert.equal(
      result.data?.corrections.length,

      1,
    );

    assert.equal(
      result.data?.corrections[0]?.original,

      item.from,
    );

    assert.equal(
      result.data?.corrections[0]?.corrected,

      item.to,
    );

    assert.ok(result.data?.explanation);

    assert.ok(result.data?.speech.includes(item.fix));

    assert.ok(result.normalizedFields.includes(`Strong grammar evidence enforced: ${item.ruleId}`));
  });
}

// ==========================================
// 4. ENGLISH MODE EXPLANATION
// ==========================================

test('enforcement respects English mode', () => {
  const result = parse(
    'I want that you help me.',

    modelCorrect,

    'V7.3',

    true,

    'english',
  );

  assert.equal(
    result.validSchema,

    true,
  );

  assert.equal(
    result.data?.isCorrect,

    false,
  );

  assert.equal(
    result.data?.explanation,

    'Use want plus an object and a to-infinitive for a desired action by someone.',
  );
});

// ==========================================
// 5. GP001–GP007 REGRESSION
// ==========================================

const protections = [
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

for (const [id, message, fix, from, to] of protections) {
  test(`${id} remains protected after enforcement integration`, () => {
    const result = parse(
      message,

      modelCorrection(
        fix,

        from,

        to,
      ),
    );

    assert.equal(
      result.validSchema,

      true,
    );

    assert.equal(
      result.data?.isCorrect,

      true,
    );

    assert.equal(
      result.data?.correctedSentence,

      null,
    );

    assert.deepEqual(
      result.data?.corrections,

      [],
    );

    assert.ok(result.normalizedFields.includes(`False correction prevented: ${id}`));

    assert.ok(
      !result.normalizedFields.some((field) =>
        field.startsWith('Strong grammar evidence enforced:'),
      ),
    );

    if (id === 'GP003' || id === 'GP006') {
      assert.equal(
        result.data?.naturalAlternative,

        fix,
      );
    }
  });
}

// ==========================================
// 6. ADVISORY EVIDENCE REGRESSION
// ==========================================

test('advisory conditional evidence is not enforced', () => {
  const result = parse(
    'If we will finish early, we will go home.',

    modelCorrect,
  );

  assert.equal(
    result.validSchema,

    true,
  );

  assert.equal(
    result.data?.isCorrect,

    true,
  );

  assert.ok(
    !result.normalizedFields.some((field) => field.startsWith('Strong grammar evidence enforced:')),
  );
});

// ==========================================
// 7. EXISTING MODEL CORRECTION
// ==========================================

test('valid model correction does not need enforcement', () => {
  const result = parse(
    'We need to discuss about the deployment strategy.',

    modelCorrection(
      'We need to discuss the deployment strategy.',

      'about the',

      'the',
    ),
  );

  assert.equal(
    result.validSchema,

    true,
  );

  assert.equal(
    result.data?.isCorrect,

    false,
  );

  assert.ok(
    !result.normalizedFields.some((field) => field.startsWith('Strong grammar evidence enforced:')),
  );
});

// ==========================================
// 8. VERSION ISOLATION
// ==========================================

test('V7.2.1 remains unchanged', () => {
  const result = parse(
    'I want that you help me.',

    modelCorrect,

    'V7.2.1',
  );

  assert.equal(
    result.validSchema,

    true,
  );

  assert.equal(
    result.data?.isCorrect,

    true,
  );

  assert.ok(
    !result.normalizedFields.some((field) => field.startsWith('Strong grammar evidence enforced:')),
  );
});

test('grammar disabled remains unchanged', () => {
  const result = parse(
    'I want that you help me.',

    modelCorrect,

    'V7.3',

    false,
  );

  assert.equal(
    result.validSchema,

    true,
  );

  assert.equal(
    result.data?.isCorrect,

    true,
  );

  assert.ok(
    !result.normalizedFields.some((field) => field.startsWith('Strong grammar evidence enforced:')),
  );
});

// ==========================================
// 9. EXISTING SCHEMA VALIDATION
// ==========================================

test('invalid compact response is not rescued by enforcement', () => {
  const result = parse(
    'I want that you help me.',

    {
      ...modelCorrect,

      correct: null,
    },
  );

  assert.equal(
    result.validJson,

    true,
  );

  assert.equal(
    result.validSchema,

    false,
  );

  assert.equal(
    result.data,

    null,
  );
});
