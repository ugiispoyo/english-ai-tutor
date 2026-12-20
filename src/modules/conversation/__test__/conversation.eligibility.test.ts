import assert from 'node:assert/strict';

import { describe, it } from 'node:test';

import { languageDetector } from '../../language/language.detector.js';

import {
  evaluateEnglishEligibility,
  isEnglishEligible,
} from '../../language/language.eligibility.js';

import { languageConsistencyValidator } from '../../language/language.consistency.js';

import {
  selectGrammarDetector,
  detectGrammarForConversation,
} from '../../grammar/grammar.selector.js';

import { conversationContextBuilder } from '../conversation.context.js';

import { resolveConversationRoute } from '../conversation.routing.js';

import { parseConversationResponse } from '../conversation.response.js';

import type { LanguageDetectionResult } from '../../language/language.types.js';

import type { ConversationRoutingVersion } from '../conversation.routing.js';

const SHORT_ENGLISH = 'I have saw blades.';

function createDetection(
  overrides: Partial<LanguageDetectionResult> = {},
): LanguageDetectionResult {
  return {
    ...languageDetector.detect(SHORT_ENGLISH),
    ...overrides,
  };
}

function route(message: string, version: ConversationRoutingVersion = 'V7.3') {
  const context = conversationContextBuilder.build(message, 'bilingual', []);

  const detection = languageDetector.detect(message);

  return resolveConversationRoute(context, detection, version);
}

function parseResponse(response: unknown, version: ConversationRoutingVersion = 'V7.3') {
  const context = conversationContextBuilder.build(SHORT_ENGLISH, 'bilingual', []);

  const languageDetection = languageDetector.detect(SHORT_ENGLISH);

  const routing = resolveConversationRoute(context, languageDetection, version);

  return parseConversationResponse({
    raw: JSON.stringify(response),

    mode: 'bilingual',

    context,

    routing,

    languageDetection,
  });
}

const recoverableResponse = {
  lang: 'id',

  correct: true,

  fix: null,

  why: null,

  edits: [],

  idioms: [],

  reply: 'What type of saw blades do you have?',
};

describe('Shared English Eligibility', () => {
  it('accepts standard English', () => {
    const detection = languageDetector.detect('Yesterday I went to the office.');

    assert.deepEqual(evaluateEnglishEligibility(detection), {
      eligible: true,
      reason: 'STANDARD',
    });
  });

  it('accepts short English with strong evidence', () => {
    const detection = createDetection();

    assert.equal(detection.language, 'en');
    assert.equal(detection.informativeTokenCount, 2);

    assert.deepEqual(evaluateEnglishEligibility(detection), {
      eligible: true,
      reason: 'STRONG_SHORT_SENTENCE',
    });
  });

  it('rejects insufficient confidence', () => {
    const detection = createDetection({
      confidence: 0.94,
    });

    assert.equal(isEnglishEligible(detection), false);
  });

  it('rejects insufficient informative tokens', () => {
    const detection = createDetection({
      informativeTokenCount: 1,
    });

    assert.equal(isEnglishEligible(detection), false);
  });

  it('rejects insufficient English score', () => {
    const detection = createDetection({
      scores: {
        en: 9,
        id: 0,
      },
    });

    assert.equal(isEnglishEligible(detection), false);
  });

  it('rejects short English containing Indonesian evidence', () => {
    const detection = createDetection({
      scores: {
        en: 10,
        id: 1,
      },
    });

    assert.equal(isEnglishEligible(detection), false);
  });

  it('rejects short English without strong patterns', () => {
    const detection = createDetection({
      evidence: [],
    });

    assert.equal(isEnglishEligible(detection), false);
  });

  it('rejects unknown language', () => {
    const detection = languageDetector.detect('API');

    assert.equal(isEnglishEligible(detection), false);
  });

  it('rejects Indonesian and mixed language', () => {
    const messages = [
      'Saya sedang memperbaiki bug di server.',
      'Saya sudah selesai, but I need your help.',
    ];

    for (const message of messages) {
      const detection = languageDetector.detect(message);

      assert.equal(isEnglishEligible(detection), false);
    }
  });
});

describe('Conversation Routing Eligibility', () => {
  it('routes strong short English to English', () => {
    const result = route(SHORT_ENGLISH);

    assert.equal(result.route, 'english');
    assert.equal(result.enforceLanguage, true);
  });

  it('preserves V7.2.1 baseline', () => {
    const result = route(SHORT_ENGLISH, 'V7.2.1');

    assert.equal(result.route, 'baseline');
    assert.equal(result.enforceLanguage, false);
  });

  it('preserves Indonesian conversation routing', () => {
    const result = route('Saya sedang memperbaiki bug di server.');

    assert.equal(result.route, 'indonesian_conversation');

    assert.equal(result.allowEmptyIndonesianExplanation, true);
  });

  it('preserves Indonesian question routing', () => {
    const result = route('Apa perbedaan antara borrow dan lend?');

    assert.equal(result.route, 'indonesian_question');

    assert.equal(result.allowEmptyIndonesianExplanation, false);
  });

  it('preserves Indonesian translation routing', () => {
    const result = route('Bagaimana cara mengatakan saya sedang bekerja?');

    assert.equal(result.route, 'indonesian_question');
  });

  it('preserves mixed-language routing', () => {
    const result = route('Saya sudah selesai, but I need your help.');

    assert.equal(result.route, 'mixed');
  });

  it('preserves baseline for unknown language', () => {
    assert.equal(route('API').route, 'baseline');
  });
});

describe('Grammar Engine Eligibility', () => {
  it('preserves grammar version selection', () => {
    assert.equal(selectGrammarDetector('off'), undefined);

    assert.equal(selectGrammarDetector('V1')?.getVersion(), 'V1');

    assert.equal(selectGrammarDetector('V1.1')?.getVersion(), 'V1.1');
  });

  it('evaluates strong short English in V1.1', () => {
    const detection = languageDetector.detect(SHORT_ENGLISH);

    const grammar = detectGrammarForConversation(SHORT_ENGLISH, 'V1.1', detection);

    assert.ok(grammar);

    assert.equal(grammar.status, 'uncertain');
    assert.equal(grammar.isCorrect, null);
    assert.equal(grammar.errors.length, 0);
    assert.equal(grammar.suggestedSentence, null);
  });

  it('preserves original V1 behavior', () => {
    const detection = languageDetector.detect(SHORT_ENGLISH);

    const grammar = detectGrammarForConversation(SHORT_ENGLISH, 'V1', detection);

    assert.ok(grammar);

    assert.equal(grammar.status, 'incorrect');

    assert.equal(grammar.suggestedSentence, 'I have seen blades.');
  });

  it('preserves V1.1 strong grammar evidence', () => {
    const message = 'I have lived here since three years.';

    const detection = languageDetector.detect(message);

    const grammar = detectGrammarForConversation(message, 'V1.1', detection);

    assert.ok(grammar);
    assert.equal(grammar.status, 'incorrect');

    assert.equal(grammar.suggestedSentence, 'I have lived here for three years.');

    assert.ok(grammar.errors.some((error) => error.ruleId === 'GR013'));
  });

  it('does not evaluate grammar when disabled', () => {
    const detection = languageDetector.detect(SHORT_ENGLISH);

    assert.equal(detectGrammarForConversation(SHORT_ENGLISH, 'off', detection), undefined);
  });

  it('does not evaluate Indonesian grammar', () => {
    const message = 'Saya sedang bekerja di kantor.';

    const detection = languageDetector.detect(message);

    assert.equal(detectGrammarForConversation(message, 'V1.1', detection), undefined);
  });
});

describe('Language Consistency Eligibility', () => {
  it('preserves existing default eligibility', () => {
    const detection = languageDetector.detect(SHORT_ENGLISH);

    const result = languageConsistencyValidator.validate(recoverableResponse, detection);

    assert.equal(result.status, 'unchanged');
  });

  it('repairs a recoverable short English conflict', () => {
    const detection = languageDetector.detect(SHORT_ENGLISH);

    const result = languageConsistencyValidator.validate(recoverableResponse, detection, {
      allowStrongShortEnglish: true,
    });

    assert.equal(result.status, 'repaired');

    assert.deepEqual(result.data, {
      ...recoverableResponse,
      lang: 'en',
    });
  });

  it('does not invent grammar correctness', () => {
    const detection = languageDetector.detect(SHORT_ENGLISH);

    const input = {
      ...recoverableResponse,
      correct: null,
    };

    const result = languageConsistencyValidator.validate(input, detection, {
      allowStrongShortEnglish: true,
    });

    assert.equal(result.status, 'conflict');
    assert.deepEqual(result.data, input);
  });

  it('does not repair invalid correction structure', () => {
    const detection = languageDetector.detect(SHORT_ENGLISH);

    const input = {
      ...recoverableResponse,
      correct: false,
      fix: null,
      why: null,
      edits: [],
    };

    const result = languageConsistencyValidator.validate(input, detection, {
      allowStrongShortEnglish: true,
    });

    assert.equal(result.status, 'conflict');
    assert.deepEqual(result.data, input);
  });

  it('does not mutate the original model response', () => {
    const detection = languageDetector.detect(SHORT_ENGLISH);

    const input = {
      ...recoverableResponse,
    };

    languageConsistencyValidator.validate(input, detection, {
      allowStrongShortEnglish: true,
    });

    assert.equal(input.lang, 'id');
  });
});

describe('Conversation Response Eligibility', () => {
  it('repairs strong short English in V7.3', () => {
    const result = parseResponse(recoverableResponse, 'V7.3');

    assert.equal(result.validSchema, true);
    assert.equal(result.data?.detectedLanguage, 'en');
    assert.equal(result.data?.isCorrect, true);

    assert.ok(result.normalizedFields.includes('Language route: english'));

    assert.ok(result.normalizedFields.includes('Language repaired: id -> en'));
  });

  it('rejects unresolved short English language conflict', () => {
    const result = parseResponse(
      {
        ...recoverableResponse,
        correct: null,
        why: 'Kalimat ini menggunakan bahasa Indonesia.',
      },
      'V7.3',
    );

    assert.equal(result.validSchema, false);
    assert.equal(result.data, null);

    assert.match(result.validationError ?? '', /language conflict/);
  });

  it('preserves V7.2.1 baseline consistency behavior', () => {
    const result = parseResponse(
      {
        ...recoverableResponse,
        correct: null,
        why: 'Kalimat ini menggunakan bahasa Indonesia.',
      },
      'V7.2.1',
    );

    assert.equal(result.validSchema, true);
    assert.equal(result.data?.detectedLanguage, 'id');

    assert.equal(
      result.normalizedFields.some((field) => field.startsWith('Language conflict:')),
      false,
    );
  });
});
