import test from 'node:test';

import assert from 'node:assert/strict';

import { languageDetector } from '../../language/language.detector.js';

import { conversationContextBuilder } from '../conversation.context.js';

import { resolveConversationRoute } from '../conversation.routing.js';

import { parseConversationResponse } from '../conversation.response.js';

import { grammarDetector } from '../../grammar/grammar.detector.js';

import type { ConversationRoutingVersion } from '../conversation.routing.js';

const indonesianConversation = {
  lang: 'id',

  correct: null,

  fix: null,

  why: '',

  edits: [],

  idioms: [],

  reply: 'What issue are you fixing?',
};

const englishCorrection = {
  lang: 'en',

  correct: false,

  fix: 'I did not understand the question.',

  why: 'Gunakan bentuk dasar kata kerja setelah did not.',

  edits: [
    {
      from: 'understood',

      to: 'understand',
    },
  ],

  idioms: [],

  reply: 'Which part was difficult to understand?',
};

function parse(
  message: string,

  response: unknown,

  version: ConversationRoutingVersion = 'V7.3',
) {
  const context = conversationContextBuilder.build(
    message,

    'bilingual',

    [],
  );

  const detection = languageDetector.detect(message);

  const routing = resolveConversationRoute(
    context,

    detection,

    version,
  );

  return parseConversationResponse({
    raw: JSON.stringify(response),

    mode: 'bilingual',

    context,

    routing,

    languageDetection: detection,
  });
}

test('accepts Indonesian conversation without explanation in V7.3', () => {
  const result = parse(
    'Saya sedang memperbaiki bug di server.',

    indonesianConversation,
  );

  assert.equal(result.validJson, true);

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.detectedLanguage, 'id');

  assert.equal(result.data?.isCorrect, null);

  assert.equal(result.data?.explanation, '');

  assert.equal(
    result.data?.speech,

    'What issue are you fixing?',
  );
});

test('preserves Indonesian explanation requirement in V7.2.1', () => {
  const result = parse(
    'Saya sedang memperbaiki bug di server.',

    indonesianConversation,

    'V7.2.1',
  );

  assert.equal(result.validSchema, false);

  assert.equal(result.data, null);
});

test('requires answers for Indonesian language questions', () => {
  const result = parse(
    'Apa perbedaan antara borrow dan lend?',

    indonesianConversation,
  );

  assert.equal(result.validSchema, false);
});

test('accepts Indonesian question with explanation', () => {
  const result = parse(
    'Apa perbedaan antara borrow dan lend?',

    {
      ...indonesianConversation,

      why: 'Borrow berarti meminjam. Lend berarti meminjamkan.',

      reply: 'Can you give an example?',
    },
  );

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.detectedLanguage, 'id');
});

test('accepts valid H010 grammar correction', () => {
  const result = parse(
    'I did not understood the question.',

    englishCorrection,
  );

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.isCorrect, false);

  assert.equal(
    result.data?.correctedSentence,

    'I did not understand the question.',
  );
});

test('repairs recoverable H004 language conflict', () => {
  const result = parse(
    'There are too much people in this room.',

    {
      lang: 'id',

      correct: false,

      fix: 'There are too many people in this room.',

      why: 'Many digunakan untuk kata benda yang dapat dihitung.',

      edits: [
        {
          from: 'much',

          to: 'many',
        },
      ],

      idioms: [],

      reply: 'Is the room usually crowded?',
    },
  );

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.detectedLanguage, 'en');

  assert.equal(
    result.data?.correctedSentence,

    'There are too many people in this room.',
  );

  assert.ok(result.normalizedFields.includes('Language repaired: id -> en'));
});

test('does not invent H010 grammar correction', () => {
  const result = parse(
    'I did not understood the question.',

    {
      lang: 'id',

      correct: null,

      fix: null,

      why: null,

      edits: [],

      idioms: [],

      reply: 'Could you repeat the question?',
    },
  );

  assert.equal(result.validSchema, false);

  assert.equal(result.data, null);

  assert.match(
    result.validationError ?? '',

    /language conflict/,
  );
});

test('rejects conflicting but structurally valid response', () => {
  const result = parse(
    'I did not understood the question.',

    {
      lang: 'id',

      correct: null,

      fix: null,

      why: 'Kalimat ini merupakan pertanyaan.',

      edits: [],

      idioms: [],

      reply: 'What do you mean?',
    },
  );

  assert.equal(result.validSchema, false);

  assert.equal(result.data, null);
});

test('accepts mixed conversational response', () => {
  const result = parse(
    'Saya sudah selesai, but I need your help.',

    {
      lang: 'mixed',

      correct: null,

      fix: null,

      why: '',

      edits: [],

      idioms: [],

      reply: 'How can I help you?',
    },
  );

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.detectedLanguage, 'mixed');

  assert.equal(result.data?.isCorrect, null);
});

test('rejects English null correctness', () => {
  const result = parse(
    'I did not understood the question.',

    {
      ...englishCorrection,

      correct: null,

      fix: null,

      why: '',

      edits: [],
    },
  );

  assert.equal(result.validSchema, false);
});

test('rejects incorrect grammar without edits', () => {
  const result = parse(
    'I did not understood the question.',

    {
      ...englishCorrection,

      edits: [],
    },
  );

  assert.equal(result.validSchema, false);
});

test('rejects Indonesian grammar classification', () => {
  const result = parse(
    'Saya sedang memperbaiki bug di server.',

    {
      ...indonesianConversation,

      correct: true,
    },
  );

  assert.equal(result.validSchema, false);
});

test('rejects malformed JSON', () => {
  const message = 'I am working today.';

  const context = conversationContextBuilder.build(
    message,

    'bilingual',

    [],
  );

  const detection = languageDetector.detect(message);

  const routing = resolveConversationRoute(
    context,

    detection,

    'V7.3',
  );

  const result = parseConversationResponse({
    raw: '{"lang":"en",',

    mode: 'bilingual',

    context,

    routing,

    languageDetection: detection,
  });

  assert.equal(result.validJson, false);

  assert.equal(result.validSchema, false);

  assert.equal(result.data, null);
});

test('keeps existing idiom context guard active', () => {
  const result = parse(
    'She spilled the beans all over the kitchen floor.',

    {
      lang: 'en',

      correct: true,

      fix: null,

      why: null,

      edits: [],

      idioms: [
        {
          phrase: 'spill the beans',

          context: 'idiomatic',

          meaning: 'Membocorkan rahasia',
        },
      ],

      reply: 'What secret did she reveal?',
    },
  );

  assert.equal(result.validSchema, true);

  assert.equal(
    result.data?.idioms[0]?.context,

    'ambiguous',
  );

  assert.ok(result.normalizedFields.some((field) => field.startsWith('Context conflict:')));
});

test('prevents R005 false correction through response pipeline', () => {
  const message = 'Neither of the answers is correct.';

  const context = conversationContextBuilder.build(
    message,

    'bilingual',

    [],
  );

  const languageDetection = languageDetector.detect(message);

  const routing = resolveConversationRoute(
    context,

    languageDetection,

    'V7.3',
  );

  const grammarDetection = grammarDetector.detect(message);

  const result = parseConversationResponse({
    raw: JSON.stringify({
      lang: 'en',

      correct: false,

      fix: 'Neither of the answers are correct.',

      why: 'Use are instead of is.',

      edits: [
        {
          from: 'is',

          to: 'are',
        },
      ],

      idioms: [],

      reply: 'What were the questions?',
    }),

    mode: 'bilingual',

    context,

    routing,

    languageDetection,

    grammarDetection,
  });

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.isCorrect, true);

  assert.equal(result.data?.correctedSentence, null);

  assert.deepEqual(result.data?.corrections, []);

  assert.ok(result.normalizedFields.includes('False correction prevented: GP001'));

  assert.equal(result.data?.speech, 'Could you tell me more?');
});

test('preserves V7.3 response when grammar engine is omitted', () => {
  const message = 'Neither of the answers is correct.';

  const context = conversationContextBuilder.build(
    message,

    'bilingual',

    [],
  );

  const detection = languageDetector.detect(message);

  const routing = resolveConversationRoute(
    context,

    detection,

    'V7.3',
  );

  const result = parseConversationResponse({
    raw: JSON.stringify({
      lang: 'en',

      correct: false,

      fix: 'Neither of the answers are correct.',

      why: 'Use are instead of is.',

      edits: [
        {
          from: 'is',

          to: 'are',
        },
      ],

      idioms: [],

      reply: 'What were the questions?',
    }),

    mode: 'bilingual',

    context,

    routing,

    languageDetection: detection,
  });

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.isCorrect, false);

  assert.equal(
    result.normalizedFields.some((field) => field.startsWith('False correction prevented:')),

    false,
  );
});
