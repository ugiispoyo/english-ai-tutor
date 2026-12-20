import test from 'node:test';
import assert from 'node:assert/strict';

import { setTimeout as delay } from 'node:timers/promises';

import { TutorOrchestrator } from '../tutor.orchestrator.js';

import { TutorCancelledError } from '../tutor.errors.js';

import { tutorRequestSchema } from '../tutor.schema.js';

import { TUTOR_CONFIG } from '../tutor.config.js';

import type { ConversationResult } from '../../conversation/conversation.service.js';

import type { TutorInferenceEngine, TutorExecutionInput } from '../tutor.types.js';

function makeResult(): ConversationResult {
  return {
    model: TUTOR_CONFIG.MODEL,

    raw: '{}',

    data: {
      detectedLanguage: 'en',

      isCorrect: true,

      correctedSentence: null,

      naturalAlternative: null,

      corrections: [],

      idioms: [],

      explanation: '',

      reply: 'How was your day?',

      speech: 'How was your day?',
    },

    validJson: true,

    validSchema: true,

    finishReason: 'stop',

    complete: true,

    validationError: null,

    metrics: {
      ttftMs: 700,

      totalTimeMs: 1200,

      generationTimeMs: 490,

      inputTokens: null,

      outputTokens: null,

      tokensPerSecond: null,

      chunks: 20,

      responseCharacters: 150,

      speechWords: 4,

      promptCharacters: 2698,

      promptModules: ['base', 'grammar'],

      normalizedFields: [],

      processingTimeMs: 1,
    },
  };
}

function makeInput(message = 'Hello'): TutorExecutionInput {
  return {
    requestId: 'test-request',

    body: tutorRequestSchema.parse({
      message,
    }),
  };
}

test('returns a completed tutor response', async () => {
  const engine: TutorInferenceEngine = {
    async generate() {
      return makeResult();
    },
  };

  const orchestrator = new TutorOrchestrator(engine);

  const result = await orchestrator.execute(makeInput());

  assert.equal(result.success, true);
  assert.equal(result.meta.status, 'completed');
  assert.equal(result.meta.fallback, false);
  assert.equal(result.meta.fallbackReason, null);

  assert.equal(result.data.speech, 'How was your day?');
});

test('uses exactly one inference call', async () => {
  let calls = 0;

  const engine: TutorInferenceEngine = {
    async generate(input) {
      calls++;

      assert.equal(input.model, TUTOR_CONFIG.MODEL);

      return makeResult();
    },
  };

  const orchestrator = new TutorOrchestrator(engine);

  const result = await orchestrator.execute(makeInput());

  assert.equal(calls, 1);

  assert.equal(result.meta.metrics.inferenceAttempts, 1);
});

test('passes conversation history to the engine', async () => {
  const input = makeInput();

  input.body.history = [
    {
      role: 'assistant',
      content: 'How was your day?',
    },
  ];

  const engine: TutorInferenceEngine = {
    async generate(received) {
      assert.deepEqual(received.history, input.body.history);

      return makeResult();
    },
  };

  const orchestrator = new TutorOrchestrator(engine);

  await orchestrator.execute(input);
});

test('preserves translation intent metadata', async () => {
  const engine: TutorInferenceEngine = {
    async generate() {
      return makeResult();
    },
  };

  const orchestrator = new TutorOrchestrator(engine);

  const result = await orchestrator.execute(makeInput('Tolong terjemahkan saya lapar.'));

  assert.equal(result.meta.intent, 'translation');

  assert.equal(result.meta.engine, 'conversation');
});

test('uses fallback for invalid schema', async () => {
  const engine: TutorInferenceEngine = {
    async generate() {
      return {
        ...makeResult(),
        data: null,
        validSchema: false,
        validationError: 'Invalid schema',
      };
    },
  };

  const orchestrator = new TutorOrchestrator(engine);

  const result = await orchestrator.execute(makeInput());

  assert.equal(result.meta.status, 'degraded');

  assert.equal(result.meta.fallbackReason, 'INVALID_SCHEMA');

  assert.equal(result.data.isCorrect, null);
  assert.equal(result.data.detectedLanguage, null);
  assert.deepEqual(result.data.corrections, []);
});

test('uses fallback for invalid JSON', async () => {
  const engine: TutorInferenceEngine = {
    async generate() {
      return {
        ...makeResult(),
        data: null,
        validJson: false,
        validSchema: false,
      };
    },
  };

  const orchestrator = new TutorOrchestrator(engine);

  const result = await orchestrator.execute(makeInput());

  assert.equal(result.meta.fallbackReason, 'INVALID_JSON');
});

test('uses fallback for incomplete response', async () => {
  const engine: TutorInferenceEngine = {
    async generate() {
      return {
        ...makeResult(),
        complete: false,
        finishReason: 'length',
      };
    },
  };

  const orchestrator = new TutorOrchestrator(engine);

  const result = await orchestrator.execute(makeInput());

  assert.equal(result.meta.fallbackReason, 'INCOMPLETE_RESPONSE');
});

test('uses fallback for provider rate limit', async () => {
  const engine: TutorInferenceEngine = {
    async generate() {
      throw Object.assign(new Error('Rate limit exceeded'), { status: 429 });
    },
  };

  const orchestrator = new TutorOrchestrator(engine);

  const result = await orchestrator.execute(makeInput());

  assert.equal(result.meta.fallbackReason, 'PROVIDER_RATE_LIMIT');
});

test('uses fallback for provider server error', async () => {
  const engine: TutorInferenceEngine = {
    async generate() {
      throw Object.assign(new Error('Provider unavailable'), { status: 503 });
    },
  };

  const orchestrator = new TutorOrchestrator(engine);

  const result = await orchestrator.execute(makeInput());

  assert.equal(result.meta.fallbackReason, 'PROVIDER_ERROR');
});

test('uses fallback for provider timeout', async () => {
  const engine: TutorInferenceEngine = {
    async generate() {
      throw new Error('Request timed out.');
    },
  };

  const orchestrator = new TutorOrchestrator(engine);

  const result = await orchestrator.execute(makeInput());

  assert.equal(result.meta.fallbackReason, 'PROVIDER_TIMEOUT');
});

test('aborts inference when deadline is exceeded', async () => {
  let aborted = false;

  const engine: TutorInferenceEngine = {
    async generate(_input, signal) {
      signal?.addEventListener(
        'abort',
        () => {
          aborted = true;
        },
        { once: true },
      );

      await delay(1000, undefined, { signal });

      return makeResult();
    },
  };

  const orchestrator = new TutorOrchestrator(engine, 20);

  const result = await orchestrator.execute(makeInput());

  assert.equal(aborted, true);

  assert.equal(result.meta.fallbackReason, 'DEADLINE_EXCEEDED');

  assert.equal(result.meta.metrics.inferenceAttempts, 1);
});

test('returns fallback even if engine ignores abort', async () => {
  let calls = 0;

  const engine: TutorInferenceEngine = {
    async generate() {
      calls++;

      return new Promise<ConversationResult>(() => {});
    },
  };

  const orchestrator = new TutorOrchestrator(engine, 20);

  const result = await orchestrator.execute(makeInput());

  assert.equal(calls, 1);

  assert.equal(result.meta.fallbackReason, 'DEADLINE_EXCEEDED');
});

test('does not start inference for cancelled request', async () => {
  let calls = 0;

  const controller = new AbortController();

  controller.abort();

  const engine: TutorInferenceEngine = {
    async generate() {
      calls++;

      return makeResult();
    },
  };

  const orchestrator = new TutorOrchestrator(engine);

  await assert.rejects(
    orchestrator.execute({
      ...makeInput(),
      signal: controller.signal,
    }),
    TutorCancelledError,
  );

  assert.equal(calls, 0);
});

test('propagates cancellation to active inference', async () => {
  const controller = new AbortController();

  let aborted = false;

  let notifyStarted: () => void = () => {};

  const started = new Promise<void>((resolve) => {
    notifyStarted = resolve;
  });

  const engine: TutorInferenceEngine = {
    async generate(_input, signal) {
      signal?.addEventListener(
        'abort',
        () => {
          aborted = true;
        },
        { once: true },
      );

      notifyStarted();

      await delay(1000, undefined, { signal });

      return makeResult();
    },
  };

  const orchestrator = new TutorOrchestrator(engine);

  const pending = orchestrator.execute({
    ...makeInput(),
    signal: controller.signal,
  });

  await started;

  const assertion = assert.rejects(pending, TutorCancelledError);

  controller.abort();

  await assertion;

  assert.equal(aborted, true);
});

test('does not retry failed inference', async () => {
  let calls = 0;

  const engine: TutorInferenceEngine = {
    async generate() {
      calls++;

      throw Object.assign(new Error('Provider error'), { status: 500 });
    },
  };

  const orchestrator = new TutorOrchestrator(engine);

  const result = await orchestrator.execute(makeInput());

  assert.equal(calls, 1);

  assert.equal(result.meta.metrics.inferenceAttempts, 1);
});

test('does not hide unexpected application errors', async () => {
  const engine: TutorInferenceEngine = {
    async generate() {
      throw new TypeError('Unexpected programming error');
    },
  };

  const orchestrator = new TutorOrchestrator(engine);

  await assert.rejects(orchestrator.execute(makeInput()), TypeError);
});

test('uses English fallback in English mode', async () => {
  const engine: TutorInferenceEngine = {
    async generate() {
      throw new Error('Request timed out.');
    },
  };

  const input = makeInput();

  input.body.mode = 'english';

  const orchestrator = new TutorOrchestrator(engine);

  const result = await orchestrator.execute(input);

  assert.match(result.data.speech, /^Sorry,/);

  assert.equal(result.meta.fallback, true);
});

test('passes language detection according to configuration', async () => {
  let calls = 0;

  const engine: TutorInferenceEngine = {
    async generate(_input, _signal, detection) {
      calls++;

      if (TUTOR_CONFIG.LANGUAGE_CONSISTENCY_ENABLED) {
        assert.equal(detection?.language, 'en');
      } else {
        assert.equal(detection, undefined);
      }

      return makeResult();
    },
  };

  const orchestrator = new TutorOrchestrator(engine);

  await orchestrator.execute(makeInput('I did not understand the question.'));

  assert.equal(calls, 1);
});

test('passes routing version to inference engine without retry', async () => {
  let calls = 0;

  const engine: TutorInferenceEngine = {
    async generate(
      _input,

      _signal,

      detection,

      version,
    ) {
      calls++;

      assert.equal(
        version,

        TUTOR_CONFIG.ENGINE_VERSION,
      );

      assert.equal(
        detection?.language,

        'en',
      );

      return makeResult();
    },
  };

  const orchestrator = new TutorOrchestrator(engine);

  const result = await orchestrator.execute(makeInput('I did not understood the question.'));

  assert.equal(calls, 1);

  assert.equal(
    result.meta.metrics.inferenceAttempts,

    1,
  );

  assert.equal(
    result.meta.engineVersion,

    TUTOR_CONFIG.ENGINE_VERSION,
  );
});

test('passes local grammar evidence without an additional inference', async () => {
  let calls = 0;

  const engine: TutorInferenceEngine = {
    async generate(
      _input,

      _signal,

      _language,

      _version,

      grammar,
    ) {
      calls++;

      if (TUTOR_CONFIG.GRAMMAR_ENGINE_ENABLED && TUTOR_CONFIG.LANGUAGE_CONSISTENCY_ENABLED) {
        assert.equal(grammar?.status, 'incorrect');

        assert.equal(grammar?.suggestedSentence, 'I did not understand the question.');
      } else {
        assert.equal(grammar, undefined);
      }

      return makeResult();
    },
  };

  const orchestrator = new TutorOrchestrator(engine);

  const result = await orchestrator.execute(makeInput('I did not understood the question.'));

  assert.equal(calls, 1);

  assert.equal(
    result.meta.metrics.inferenceAttempts,

    1,
  );
});

test('keeps one inference attempt for selected grammar mode', async () => {
  let calls = 0;

  const engine: TutorInferenceEngine = {
    async generate(_input, _signal, language, routingVersion, grammar) {
      calls++;

      assert.equal(routingVersion, TUTOR_CONFIG.ENGINE_VERSION);

      assert.equal(language?.language, 'en');

      if (TUTOR_CONFIG.GRAMMAR_ENGINE_MODE === 'V1.1') {
        assert.ok(grammar?.errors.some((item) => item.ruleId === 'GR013'));
      } else if (TUTOR_CONFIG.GRAMMAR_ENGINE_MODE === 'V1') {
        assert.equal(grammar?.status, 'uncertain');
      } else {
        assert.equal(grammar, undefined);
      }

      return makeResult();
    },
  };

  const orchestrator = new TutorOrchestrator(engine);

  const result = await orchestrator.execute(makeInput('I have lived here since three years.'));

  assert.equal(calls, 1);

  assert.equal(result.meta.metrics.inferenceAttempts, 1);
});
