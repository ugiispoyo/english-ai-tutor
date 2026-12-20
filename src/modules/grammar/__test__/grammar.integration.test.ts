import test from 'node:test';
import assert from 'node:assert/strict';

import { parseGrammarEngineMode } from '../grammar.version.js';

import { selectGrammarDetector, detectGrammarForConversation } from '../grammar.selector.js';

import { grammarDetectorV11 } from '../grammar.detector.js';

import { buildGrammarEvidencePrompt } from '../grammar.prompt.js';

import { languageDetector } from '../../language/language.detector.js';

import { conversationContextBuilder } from '../../conversation/conversation.context.js';

import { resolveConversationRoute } from '../../conversation/conversation.routing.js';

import { parseConversationResponse } from '../../conversation/conversation.response.js';

import type { GrammarEngineMode } from '../grammar.version.js';

function detect(message: string, mode: GrammarEngineMode) {
  return detectGrammarForConversation(message, mode, languageDetector.detect(message));
}

function parse(message: string, response: unknown, mode: GrammarEngineMode) {
  const languageDetection = languageDetector.detect(message);

  const context = conversationContextBuilder.build(message, 'bilingual', []);

  const routing = resolveConversationRoute(context, languageDetection, 'V7.3');

  return parseConversationResponse({
    raw: JSON.stringify(response),

    mode: 'bilingual',

    context,

    routing,

    languageDetection,

    grammarDetection: detect(message, mode),
  });
}

const falseCorrection = {
  lang: 'en',

  correct: false,

  fix: 'Neither of the answers are correct.',

  why: 'Use are after neither of.',

  edits: [
    {
      from: 'is',
      to: 'are',
    },
  ],

  idioms: [],

  reply: 'What were the questions?',
};

// ==========================================
// 1. CONFIGURATION
// ==========================================

test('defaults to grammar off', () => {
  assert.equal(parseGrammarEngineMode(undefined), 'off');
});

for (const mode of ['off', 'V1', 'V1.1'] as const) {
  test(`accepts grammar mode ${mode}`, () => {
    assert.equal(parseGrammarEngineMode(mode), mode);
  });
}

test('rejects unsupported grammar mode', () => {
  assert.throws(() => parseGrammarEngineMode('V2'), /Invalid GRAMMAR_ENGINE_MODE/);
});

// ==========================================
// 2. VERSION SELECTION
// ==========================================

test('selects no detector in off mode', () => {
  assert.equal(selectGrammarDetector('off'), undefined);
});

test('selects grammar V1', () => {
  assert.equal(selectGrammarDetector('V1')?.getVersion(), 'V1');
});

test('selects grammar V1.1', () => {
  assert.equal(selectGrammarDetector('V1.1')?.getVersion(), 'V1.1');
});

test('does not run grammar detection in off mode', () => {
  assert.equal(detect('I did not understood the question.', 'off'), undefined);
});

test('returns V1 evidence for English errors', () => {
  const result = detect('I did not understood the question.', 'V1');

  assert.equal(result?.status, 'incorrect');
});

test('returns expansion evidence only in V1.1', () => {
  const message = 'I have lived here since three years.';

  assert.equal(detect(message, 'V1')?.status, 'uncertain');

  assert.equal(detect(message, 'V1.1')?.status, 'incorrect');
});

test('skips Indonesian conversation', () => {
  assert.equal(detect('Saya sedang memperbaiki bug di server.', 'V1.1'), undefined);
});

test('skips mixed conversation', () => {
  assert.equal(detect('Saya sudah selesai, but I need your help.', 'V1.1'), undefined);
});

test('skips short uncertain English input', () => {
  assert.equal(detect('Hello', 'V1.1'), undefined);
});

test('skips unknown language', () => {
  assert.equal(detect('API', 'V1.1'), undefined);
});

// ==========================================
// 3. EVIDENCE PROMPT
// ==========================================

test('separates strong evidence from advisory evidence', () => {
  const detection = grammarDetectorV11.detect('I did not understood the question.');

  const prompt = buildGrammarEvidencePrompt(detection);

  assert.match(prompt, /"strong":\[\{/);

  assert.match(prompt, /GR001/);

  assert.match(prompt, /"advisory":\[\]/);
});

test('includes conditional caveat', () => {
  const detection = grammarDetectorV11.detect('If you will help me, we can finish earlier.');

  const prompt = buildGrammarEvidencePrompt(detection);

  assert.match(prompt, /"strong":\[\]/);

  assert.match(prompt, /GR012/);

  assert.match(prompt, /willingness/);

  assert.match(prompt, /not mark a sentence incorrect solely/);
});

test('includes legal plural caveat', () => {
  const detection = grammarDetectorV11.detect('The informations are pending before the court.');

  const prompt = buildGrammarEvidencePrompt(detection);

  assert.match(prompt, /GR016/);

  assert.match(prompt, /legal contexts/);

  assert.equal(detection.isCorrect, null);
});

test('does not inject prompt without evidence', () => {
  const detection = grammarDetectorV11.detect('I have been working here for three years.');

  assert.equal(buildGrammarEvidencePrompt(detection), '');
});

// ==========================================
// 4. RESPONSE PIPELINE
// ==========================================

test('baseline does not use grammar guard', () => {
  const result = parse(
    'Neither of the answers is correct.',

    falseCorrection,

    'off',
  );

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.isCorrect, false);
});

for (const mode of ['V1', 'V1.1'] as const) {
  test(`${mode} protects the R005 construction`, () => {
    const result = parse(
      'Neither of the answers is correct.',

      falseCorrection,

      mode,
    );

    assert.equal(result.validSchema, true);

    assert.equal(result.data?.isCorrect, true);

    assert.equal(result.data?.correctedSentence, null);

    assert.deepEqual(result.data?.corrections, []);

    assert.ok(result.normalizedFields.includes('False correction prevented: GP001'));
  });
}

test('does not force correction from advisory evidence', () => {
  const result = parse(
    'If you will help me, we can finish earlier.',

    {
      lang: 'en',
      correct: true,
      fix: null,
      why: '',
      edits: [],
      idioms: [],
      reply: 'What can I help you with?',
    },

    'V1.1',
  );

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.isCorrect, true);

  assert.deepEqual(result.data?.corrections, []);
});

test('records missed strong evidence without inventing a fix', () => {
  const result = parse(
    'I did not understood the question.',

    {
      lang: 'en',
      correct: true,
      fix: null,
      why: '',
      edits: [],
      idioms: [],
      reply: 'Which question?',
    },

    'V1.1',
  );

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.isCorrect, true);

  assert.equal(result.data?.correctedSentence, null);

  assert.ok(result.normalizedFields.some((item) => item.startsWith('Grammar conflict:')));
});

test('preserves Indonesian conversation behavior', () => {
  const result = parse(
    'Saya sedang memperbaiki bug di server.',

    {
      lang: 'id',
      correct: null,
      fix: null,
      why: '',
      edits: [],
      idioms: [],
      reply: 'What kind of bug?',
    },

    'V1.1',
  );

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.detectedLanguage, 'id');

  assert.equal(result.data?.isCorrect, null);
});

test('preserves mixed conversation behavior', () => {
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

    'V1.1',
  );

  assert.equal(result.validSchema, true);

  assert.equal(result.data?.detectedLanguage, 'mixed');

  assert.equal(result.data?.isCorrect, null);
});
