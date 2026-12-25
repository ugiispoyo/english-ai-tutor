import test from 'node:test';

import assert from 'node:assert/strict';

import { grammarDetectorV11 } from '../../grammar/grammar.detector.js';

import { filterGrammarContext } from '../../grammar/grammar.context.js';

import { languageDetector } from '../../language/language.detector.js';

import { conversationContextBuilder } from '../conversation.context.js';

import { resolveConversationRoute } from '../conversation.routing.js';

import { parseConversationResponse } from '../conversation.response.js';

import type { ConversationRoutingVersion } from '../conversation.routing.js';

import type { CompactResponse } from '../conversation.compact.schema.js';

// ==========================================
// 1. MOCK MODEL RESPONSE
// ==========================================

function correction(
  fix: string,

  from: string,

  to: string,
): CompactResponse {
  return {
    lang: 'en',

    correct: false,

    fix,

    why: 'Model grammar explanation.',

    edits: [
      {
        from,

        to,
      },
    ],

    idioms: [],

    reply: 'Model follow-up question.',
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
// 3. GP001 REGRESSION
// ==========================================

test('preserves existing GP001 protection', () => {
  const result = parse(
    'Neither of the answers is correct.',

    correction(
      'Neither of the answers are correct.',

      'is',

      'are',
    ),
  );

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.isCorrect, true);

  assert.equal(
    result.data?.correctedSentence,

    null,
  );

  assert.ok(result.normalizedFields.includes('False correction prevented: GP001'));
});

// ==========================================
// 4. CONTEXTUAL PROTECTION REGRESSION
// ==========================================

const protections = [
  {
    id: 'GP002',

    message: 'I have saw blades.',

    fix: 'I have saw blades.',

    from: 'saw',

    to: 'saws',

    alternative: null,
  },
  {
    id: 'GP003',

    message: 'I did works of charity.',

    fix: 'I did charity work.',

    from: 'works of charity',

    to: 'charity work',

    alternative: 'I did charity work.',
  },
  {
    id: 'GP004',

    message: 'If you will help me, we can finish earlier.',

    fix: 'If you help me, we can finish earlier.',

    from: 'will help',

    to: 'help',

    alternative: null,
  },
  {
    id: 'GP005',

    message: 'The informations are pending before the court.',

    fix: 'The information is pending before the court.',

    from: 'informations',

    to: 'information',

    alternative: null,
  },
  {
    id: 'GP006',

    message: 'I have lived here since three years ago.',

    fix: 'I have lived here for three years.',

    from: 'since three years ago',

    to: 'for three years',

    alternative: 'I have lived here for three years.',
  },
  {
    id: 'GP007',

    message: 'Neither of the answers are correct.',

    fix: 'Neither of the answers is correct.',

    from: 'are',

    to: 'is',

    alternative: null,
  },
];

for (const item of protections) {
  test(`${item.id} works through response pipeline`, () => {
    const result = parse(
      item.message,

      correction(
        item.fix,

        item.from,

        item.to,
      ),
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
      result.data?.isCorrect,

      true,
    );

    assert.equal(
      result.data?.detectedLanguage,

      'en',
    );

    assert.equal(
      result.data?.correctedSentence,

      null,
    );

    assert.equal(
      result.data?.naturalAlternative,

      item.alternative,
    );

    assert.deepEqual(
      result.data?.corrections,

      [],
    );

    assert.equal(
      result.data?.explanation,

      '',
    );

    assert.equal(
      result.data?.speech,

      'Could you tell me more?',
    );

    assert.ok(result.normalizedFields.includes(`False correction prevented: ${item.id}`));
  });
}

// ==========================================
// 5. REAL GRAMMAR CORRECTIONS
// ==========================================

test('preserves valid saw -> seen correction', () => {
  const result = parse(
    'I have saw birds.',

    correction(
      'I have seen birds.',

      'saw',

      'seen',
    ),
  );

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.isCorrect, false);

  assert.equal(
    result.data?.correctedSentence,

    'I have seen birds.',
  );
});

test('preserves did not understood correction', () => {
  const result = parse(
    'I did not understood the question.',

    correction(
      'I did not understand the question.',

      'understood',

      'understand',
    ),
  );

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.isCorrect, false);
});

test('preserves GR013 duration correction', () => {
  const result = parse(
    'I have lived here since three years.',

    correction(
      'I have lived here for three years.',

      'since',

      'for',
    ),
  );

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.isCorrect, false);
});

// ==========================================
// 6. CORRECTION CONSISTENCY REGRESSION
// ==========================================

test('rejects inconsistent correction without protection', () => {
  const result = parse(
    'I have saw birds.',

    correction(
      'I have saw birds.',

      'saw',

      'seen',
    ),
  );

  // The model returned valid JSON.

  assert.equal(
    result.validJson,

    true,
  );

  // The correction must be rejected because
  // the corrected sentence remains unchanged.

  assert.equal(
    result.validSchema,

    false,
  );

  // An unsafe correction must not reach
  // the final response composer.

  assert.equal(
    result.data,

    null,
  );

  // Partial correction safety now rejects
  // this response before the final
  // correction consistency validator.

  assert.equal(
    result.validationError,

    'Unsafe or incomplete grammar correction',
  );

  assert.ok(
    result.normalizedFields.includes(
      'Partial correction blocked: strong evidence replay unverified',
    ),
  );
});

test('blocks unverified reconstruction with strong grammar evidence', () => {
  const result = parse(
    'I have saw birds.',

    correction(
      'I had seen birds.',

      'saw',

      'seen',
    ),
  );

  // JSON itself is valid.

  assert.equal(
    result.validJson,

    true,
  );

  // The model changed both have -> had
  // and saw -> seen, but only supplied
  // correction metadata for saw -> seen.
  //
  // The corrected sentence cannot be
  // reconstructed from the provided edits.

  assert.equal(
    result.validSchema,

    false,
  );

  // Do not send an unverified strong grammar
  // correction to the response composer.

  assert.equal(
    result.data,

    null,
  );

  assert.equal(
    result.validationError,

    'Unsafe or incomplete grammar correction',
  );

  // Hybrid consistency detects the
  // incomplete correction metadata.

  assert.ok(result.normalizedFields.includes('Hybrid correction: edit replay unverified'));

  // Partial correction safety prevents
  // the unverified response from continuing.

  assert.ok(
    result.normalizedFields.includes(
      'Partial correction blocked: strong evidence replay unverified',
    ),
  );
});

// ==========================================
// 7. VERSION ISOLATION
// ==========================================

test('does not activate protection in V7.2.1', () => {
  const result = parse(
    'Neither of the answers are correct.',

    correction(
      'Neither of the answers is correct.',

      'are',

      'is',
    ),

    'V7.2.1',
  );

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.isCorrect, false);

  assert.ok(!result.normalizedFields.includes('False correction prevented: GP007'));
});

test('does not activate protection when grammar is disabled', () => {
  const result = parse(
    'Neither of the answers are correct.',

    correction(
      'Neither of the answers is correct.',

      'are',

      'is',
    ),

    'V7.3',

    false,
  );

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.isCorrect, false);

  assert.ok(!result.normalizedFields.includes('False correction prevented: GP007'));
});

test('GP003 handles actual NVIDIA partial edit response', () => {
  const result = parse(
    'I did works of charity.',

    {
      lang: 'en',

      correct: false,

      fix: 'I did charity work.',

      why: 'Kata kerja did sudah menunjukkan masa lalu, ' + 'jadi works harus diubah menjadi work.',

      edits: [
        {
          from: 'works',

          to: 'work',
        },
      ],

      idioms: [],

      reply: 'What kind of charity work do you do?',
    },
  );

  assert.equal(result.validJson, true);

  assert.equal(result.validSchema, true);

  assert.equal(result.validationError, null);

  assert.equal(result.data?.isCorrect, true);

  assert.equal(
    result.data?.correctedSentence,

    null,
  );

  assert.equal(
    result.data?.naturalAlternative,

    'I did charity work.',
  );

  assert.deepEqual(
    result.data?.corrections,

    [],
  );

  assert.equal(result.data?.explanation, '');

  assert.ok(result.normalizedFields.includes('False correction prevented: GP003'));

  assert.ok(result.normalizedFields.includes('Correction unverified: position replay unverified'));
});
