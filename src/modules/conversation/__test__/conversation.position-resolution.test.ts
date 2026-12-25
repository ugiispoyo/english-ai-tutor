/* eslint-disable max-lines */
import test from 'node:test';
import assert from 'node:assert/strict';

import { grammarDetectorV11 } from '../../grammar/grammar.detector.js';

import { filterGrammarContext } from '../../grammar/grammar.context.js';

import { languageDetector } from '../../language/language.detector.js';

import { conversationContextBuilder } from '../conversation.context.js';

import { resolveConversationRoute } from '../conversation.routing.js';

import { parseConversationResponse } from '../conversation.response.js';

import type {
  ConversationResponseInput,
  ParsedConversationResponse,
} from '../conversation.response.js';

import type { CompactResponse } from '../conversation.compact.schema.js';

// ==========================================
// 1. TYPES
// ==========================================

type Edit = CompactResponse['edits'][number];

// ==========================================
// 2. TEST CONSTANTS
// ==========================================

const saw: Edit = {
  from: 'saw',
  to: 'seen',
};

const understood: Edit = {
  from: 'understood',
  to: 'understand',
};

const source = 'I did not understood the question and I have saw birds.';

const partial = 'I did not understand the question and I have saw birds.';

const complete = 'I did not understand the question and I have seen birds.';

const repeated = 'I have saw birds and I have saw fish.';

const repeatedFix = 'I have seen birds and I have seen fish.';

const noun = 'I have saw blades and I have saw birds.';

const modelExplanation = 'Model explanation.';

const modelReply = 'Model reply.';

// ==========================================
// 3. RESPONSE FIXTURES
// ==========================================

function correction(fix: string, edits: Edit[]): CompactResponse {
  return {
    lang: 'en',
    correct: false,
    fix,
    why: modelExplanation,
    edits,
    idioms: [],
    reply: modelReply,
  };
}

function correctResponse(): CompactResponse {
  return {
    lang: 'en',
    correct: true,
    fix: null,
    why: '',
    edits: [],
    idioms: [],
    reply: modelReply,
  };
}

// ==========================================
// 4. CONVERSATION PARSER HELPER
// ==========================================

function parse(
  message: string,
  data: CompactResponse,
  grammarEnabled = true,
): ParsedConversationResponse {
  const context = conversationContextBuilder.build(message, 'bilingual', []);

  const languageDetection = languageDetector.detect(message);

  const routing = resolveConversationRoute(context, languageDetection, 'V7.3');

  const contextualGrammar = filterGrammarContext(grammarDetectorV11.detect(message));

  // Verify that the fixture uses the English route.
  // This prevents accidentally testing the baseline
  // route instead of the active Grammar Engine.

  assert.equal(routing.route, 'english');

  const input: ConversationResponseInput = {
    raw: JSON.stringify(data),

    mode: 'bilingual',

    context,

    routing,

    languageDetection,

    ...(grammarEnabled
      ? {
          grammarDetection: contextualGrammar.detection,

          contextualGrammar,
        }
      : {}),
  };

  return parseConversationResponse(input);
}

// ==========================================
// 5. ASSERTION HELPERS
// ==========================================

function assertValid(result: ParsedConversationResponse) {
  assert.equal(result.validJson, true);

  assert.equal(result.validSchema, true, result.validationError ?? undefined);

  assert.equal(result.validationError, null);

  assert.ok(result.data);

  return result.data;
}

function assertBlocked(result: ParsedConversationResponse): void {
  assert.equal(result.validJson, true);

  assert.equal(result.validSchema, false);

  assert.equal(result.data, null);

  assert.equal(result.validationError, 'Unsafe or incomplete grammar correction');

  assert.ok(
    result.normalizedFields.some((field) => field.startsWith('Partial correction blocked:')),
  );
}

function assertEdits(result: ParsedConversationResponse, expected: Edit[]): void {
  const data = assertValid(result);

  assert.deepEqual(
    data.corrections.map((item) => ({
      from: item.original,
      to: item.corrected,
    })),
    expected,
  );
}

// ==========================================
// 6. REPEATED CORRECTION INTEGRATION
// ==========================================

test('conversation verifies repeated corrections without replay warnings', () => {
  const result = parse(
    repeated,

    correction(repeatedFix, [saw, saw]),
  );

  const data = assertValid(result);

  assert.equal(data.detectedLanguage, 'en');

  assert.equal(data.isCorrect, false);

  assert.equal(data.correctedSentence, repeatedFix);

  assert.equal(data.corrections.length, 2);

  assertEdits(result, [saw, saw]);

  assert.ok(data.speech.includes(repeatedFix));

  assert.ok(!result.normalizedFields.some((field) => field.includes('unverified')));
});

// ==========================================
// 7. PARTIAL CORRECTION COMPLETION
// ==========================================

test('conversation completes GR005 partial correction before composition', () => {
  const result = parse(
    source,

    correction(partial, [understood]),
  );

  const data = assertValid(result);

  assert.equal(data.isCorrect, false);

  assert.equal(data.correctedSentence, complete);

  assert.equal(data.naturalAlternative, null);

  assertEdits(result, [understood, saw]);

  // Preserve the original model explanation.

  assert.ok(data.explanation.includes(modelExplanation));

  // Add explanation for the remaining strong error.

  assert.match(data.explanation, /past participle/i);

  // The final speech must use the completed fix.

  assert.ok(data.speech.includes(complete));

  assert.ok(!data.speech.includes(partial));

  assert.ok(data.speech.includes(data.explanation));

  assert.equal(data.reply, 'Could you tell me more?');

  assert.ok(result.normalizedFields.includes('Partial correction completed: GR005'));
});

test('conversation completes GR001 when the model corrected GR005 first', () => {
  const modelFix = 'I did not understood the question and I have seen birds.';

  const result = parse(
    source,

    correction(modelFix, [saw]),
  );

  const data = assertValid(result);

  assert.equal(data.correctedSentence, complete);

  assertEdits(result, [understood, saw]);

  assert.ok(data.speech.includes(complete));

  assert.ok(!data.speech.includes(modelFix));

  assert.ok(result.normalizedFields.includes('Partial correction completed: GR001'));
});

// ==========================================
// 8. INDEPENDENT CORRECTION PRESERVATION
// ==========================================

test('conversation preserves independent article correction during partial completion', () => {
  const message = 'I did not understood question and I have saw birds.';

  const article: Edit = {
    from: 'question',
    to: 'the question',
  };

  const result = parse(
    message,

    correction(partial, [understood, article]),
  );

  const data = assertValid(result);

  assert.equal(data.correctedSentence, complete);

  assertEdits(result, [understood, article, saw]);

  assert.equal(data.corrections.length, 3);

  assert.ok(data.explanation.includes(modelExplanation));

  assert.ok(data.speech.includes(complete));

  assert.ok(result.normalizedFields.includes('Partial correction completed: GR005'));
});

// ==========================================
// 9. UNSUPPORTED CORRECTION BLOCKING
// ==========================================

test('conversation blocks unsupported partial correction before composition', () => {
  const message = 'I did not understood the question and I have saw the film.';

  const result = parse(
    message,

    correction('I did not understand the question and I have saw the film.', [understood]),
  );

  assertBlocked(result);
});

test('conversation blocks unverified metadata even when model fix is complete', () => {
  const result = parse(
    source,

    correction(
      complete,

      // NVIDIA claims a complete fix
      // but only provides one correction.

      [understood],
    ),
  );

  assertBlocked(result);

  assert.ok(result.normalizedFields.includes('Hybrid correction: edit replay unverified'));
});

// ==========================================
// 10. CONTEXTUAL NOUN PROTECTION
// ==========================================

test('conversation preserves saw blades and corrects only the verb occurrence', () => {
  const fix = 'I have saw blades and I have seen birds.';

  const result = parse(
    noun,

    correction(fix, [saw]),
  );

  const data = assertValid(result);

  assert.equal(data.isCorrect, false);

  assert.equal(data.correctedSentence, fix);

  assertEdits(result, [saw]);

  assert.ok(data.speech.includes(fix));

  assert.ok(
    !result.normalizedFields.some((field) => field.startsWith('Partial correction blocked:')),
  );
});

test('conversation repairs correction targeting the wrong occurrence', () => {
  const result = parse(
    noun,

    correction('I have seen blades and I have saw birds.', [saw]),
  );

  const data = assertValid(result);

  assert.equal(data.isCorrect, false);

  assert.equal(data.correctedSentence, 'I have saw blades and I have seen birds.');

  assertEdits(result, [saw]);

  assert.ok(data.speech.includes('I have saw blades and I have seen birds.'));
});

test('conversation safely repairs blanket noun and verb replacement', () => {
  const result = parse(
    noun,

    correction('I have seen blades and I have seen birds.', [saw, saw]),
  );

  const data = assertValid(result);

  assert.equal(data.isCorrect, false);

  assert.equal(data.correctedSentence, 'I have saw blades and I have seen birds.');

  assertEdits(result, [saw]);

  assert.ok(!data.speech.includes('I have seen blades'));

  assert.ok(
    result.normalizedFields.includes(
      'Context-aware correction resolved: GC001/GR005 (unsafe_model_fix_replaced)',
    ),
  );
});

// ==========================================
// 11. GRAMMAR DISABLED COMPATIBILITY
// ==========================================

test('conversation does not activate partial completion when grammar is disabled', () => {
  const result = parse(
    source,

    correction(partial, [understood]),

    false,
  );

  const data = assertValid(result);

  assert.equal(data.correctedSentence, partial);

  assertEdits(result, [understood]);

  assert.equal(data.explanation, modelExplanation);

  assert.equal(data.reply, modelReply);

  assert.ok(!result.normalizedFields.some((field) => field.startsWith('Partial correction')));
});

// ==========================================
// 12. VALID SENTENCE PRESERVATION
// ==========================================

test('conversation preserves a correct response without generating new corrections', () => {
  const result = parse(
    'Neither of the answers is correct.',

    correctResponse(),
  );

  const data = assertValid(result);

  assert.equal(data.isCorrect, true);

  assert.equal(data.correctedSentence, null);

  assert.equal(data.naturalAlternative, null);

  assert.deepEqual(data.corrections, []);

  assert.equal(data.explanation, '');

  assert.equal(data.reply, modelReply);

  assert.equal(data.speech, modelReply);

  assert.ok(!result.normalizedFields.some((field) => field.startsWith('Partial correction')));
});

// ==========================================
// 13. GRAMMAR PROTECTION DATASET
// ==========================================

const protectionCases = [
  {
    id: 'GP001',

    message: 'Neither of the answers is correct.',

    fix: 'Neither of the answers are correct.',

    edits: [
      {
        from: 'is',
        to: 'are',
      },
    ],

    naturalAlternative: null,
  },

  {
    id: 'GP002',

    message: 'I have saw blades.',

    fix: 'I have seen blades.',

    edits: [
      {
        from: 'saw',
        to: 'seen',
      },
    ],

    naturalAlternative: null,
  },

  {
    id: 'GP003',

    message: 'I did works of charity.',

    fix: 'I did charity work.',

    edits: [
      {
        from: 'works of charity',
        to: 'charity work',
      },
    ],

    naturalAlternative: 'I did charity work.',
  },

  {
    id: 'GP004',

    message: 'If you will help me, we can finish earlier.',

    fix: 'If you help me, we can finish earlier.',

    edits: [
      {
        from: 'will help',
        to: 'help',
      },
    ],

    naturalAlternative: null,
  },

  {
    id: 'GP005',

    message: 'The informations are pending before the court.',

    fix: 'The information is pending before the court.',

    edits: [
      {
        from: 'informations are',
        to: 'information is',
      },
    ],

    naturalAlternative: null,
  },

  {
    id: 'GP006',

    message: 'I have lived here since three years ago.',

    fix: 'I have lived here for three years.',

    edits: [
      {
        from: 'since three years ago',
        to: 'for three years',
      },
    ],

    naturalAlternative: 'I have lived here for three years.',
  },

  {
    id: 'GP007',

    message: 'Neither of the answers are correct.',

    fix: 'Neither of the answers is correct.',

    edits: [
      {
        from: 'are',
        to: 'is',
      },
    ],

    naturalAlternative: null,
  },
];

// ==========================================
// 14. GRAMMAR PROTECTION INTEGRATION
// ==========================================

for (const item of protectionCases) {
  test(`conversation preserves ${item.id} protection`, () => {
    const result = parse(
      item.message,

      correction(item.fix, item.edits),
    );

    const data = assertValid(result);

    assert.equal(data.detectedLanguage, 'en');

    assert.equal(data.isCorrect, true);

    assert.equal(data.correctedSentence, null);

    assert.deepEqual(data.corrections, []);

    assert.equal(data.naturalAlternative, item.naturalAlternative);

    assert.equal(data.explanation, '');

    assert.equal(data.reply, 'Could you tell me more?');

    assert.equal(data.speech, 'Could you tell me more?');

    // A false correction must not enter
    // the spoken tutor response.

    assert.ok(!data.speech.includes('Kalimat yang benar adalah'));

    assert.ok(!data.speech.includes(modelExplanation));

    assert.ok(result.normalizedFields.includes(`False correction prevented: ${item.id}`));

    assert.ok(
      !result.normalizedFields.some((field) => field.startsWith('Partial correction completed:')),
    );

    assert.ok(
      !result.normalizedFields.some((field) => field.startsWith('Partial correction blocked:')),
    );
  });
}

// ==========================================
// 15. STRONG ENFORCEMENT DATASET
// ==========================================

const enforcementCases = [
  {
    ruleId: 'GR017',

    message: 'We need to discuss about the deployment strategy.',

    fix: 'We need to discuss the deployment strategy.',

    edit: {
      from: 'about the',
      to: 'the',
    },
  },

  {
    ruleId: 'GR024',

    message: 'I want that you help me.',

    fix: 'I want you to help me.',

    edit: {
      from: 'that you help',
      to: 'you to help',
    },
  },
];

// ==========================================
// 16. STRONG ENFORCEMENT INTEGRATION
// ==========================================

for (const item of enforcementCases) {
  test(`conversation retains ${item.ruleId} enforcement`, () => {
    const result = parse(
      item.message,

      // Simulate NVIDIA missing the grammar error.

      correctResponse(),
    );

    const data = assertValid(result);

    assert.equal(data.detectedLanguage, 'en');

    assert.equal(data.isCorrect, false);

    assert.equal(data.correctedSentence, item.fix);

    assert.equal(data.naturalAlternative, null);

    assertEdits(result, [item.edit]);

    assert.ok(data.explanation.trim().length > 0);

    assert.ok(data.speech.includes(item.fix));

    assert.equal(data.reply, 'Could you tell me more?');

    assert.ok(result.normalizedFields.includes(`Strong grammar evidence enforced: ${item.ruleId}`));

    assert.ok(
      !result.normalizedFields.some((field) => field.startsWith('Partial correction blocked:')),
    );
  });
}

// ==========================================
// CONTEXTUAL FALSE ACCEPTANCE REGRESSION
// ==========================================

test('conversation resolves GC001 and GR005 false acceptance', () => {
  const result = parse(
    'I have saw blades and I have saw birds.',

    correctResponse(),
  );

  const data = assertValid(result);

  assert.equal(data.detectedLanguage, 'en');

  assert.equal(data.isCorrect, false);

  assert.equal(
    data.correctedSentence,

    'I have saw blades and I have seen birds.',
  );

  assertEdits(
    result,

    [
      {
        from: 'saw',
        to: 'seen',
      },
    ],
  );

  assert.equal(data.naturalAlternative, null);

  assert.ok(data.speech.includes('I have saw blades and I have seen birds.'));

  assert.ok(
    result.normalizedFields.includes(
      'Context-aware correction resolved: GC001/GR005 (false_acceptance)',
    ),
  );
});

test('conversation does not introduce general GR005 enforcement', () => {
  const result = parse(
    'I have saw birds.',

    correctResponse(),
  );

  const data = assertValid(result);

  // Existing policy remains unchanged.
  // General GR005 is not standalone enforced.

  assert.equal(data.isCorrect, true);

  assert.equal(data.correctedSentence, null);

  assert.ok(
    !result.normalizedFields.some((field) =>
      field.startsWith('Context-aware correction resolved:'),
    ),
  );
});

// ==========================================
// FINAL HARDENING RESPONSE FIXTURE
// ==========================================

function response(
  fix: string,
  edits: Array<{
    from: string;
    to: string;
  }>,
) {
  return {
    lang: 'en' as const,

    correct: false as const,

    fix,

    why: 'Model explanation.',

    edits,

    idioms: [],

    reply: 'Could you tell me more?',
  };
}

test('API: reconciles missing article metadata without losing independent corrections', () => {
  const corrected = 'I did not understand the question and I have seen birds.';

  const result = parse(
    'I did not understood question and I have saw birds.',

    response(corrected, [
      {
        from: 'understood',
        to: 'understand',
      },
      {
        from: 'saw',
        to: 'seen',
      },
    ]),
  );

  assert.equal(result.validJson, true);

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.isCorrect, false);

  assert.equal(result.data?.correctedSentence, corrected);

  assert.deepEqual(
    result.data?.corrections.map((item) => ({
      original: item.original,
      corrected: item.corrected,
    })),
    [
      {
        original: 'understood',
        corrected: 'understand',
      },
      {
        original: 'question',
        corrected: 'the question',
      },
      {
        original: 'saw',
        corrected: 'seen',
      },
    ],
  );

  assert.ok(
    result.normalizedFields.includes('Hybrid correction reconciled: missing article metadata'),
  );

  assert.ok(
    !result.normalizedFields.some((field) => field.startsWith('Partial correction blocked:')),
  );

  assert.ok(result.data?.speech.includes(corrected));
});

test('API: GP003 prevents works to work false correction', () => {
  const result = parse(
    'I did works of charity.',

    response('I did work of charity.', [
      {
        from: 'works',
        to: 'work',
      },
    ]),
  );

  assert.equal(result.validJson, true);

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.isCorrect, true);

  assert.equal(result.data?.correctedSentence, null);

  assert.deepEqual(result.data?.corrections, []);

  assert.equal(result.data?.explanation, '');

  assert.ok(result.normalizedFields.includes('False correction prevented: GP003'));

  assert.ok(
    !result.normalizedFields.some((field) => field.startsWith('Partial correction blocked:')),
  );

  assert.ok(!result.data?.speech.includes('I did work of charity.'));
});
