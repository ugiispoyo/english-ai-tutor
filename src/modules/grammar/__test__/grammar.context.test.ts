import assert from 'node:assert/strict';

import { describe, it } from 'node:test';

import { grammarDetector, grammarDetectorV11 } from '../grammar.detector.js';

import { buildGrammarContextPrompt, filterGrammarContext } from '../grammar.context.js';

import { buildGrammarEvidencePrompt } from '../grammar.prompt.js';

describe('Grammar Context Filter', () => {
  // ==========================================
  // 1. CONTEXT RECOGNITION
  // ==========================================

  const cases = [
    ['I have saw blades.', 'GC001', null],

    ['I did works of charity.', 'GC002', null],

    ['If you will help me, we can finish earlier.', 'GC003', 'GR012'],

    ['The informations are pending before the court.', 'GC004', 'GR016'],

    ['I have lived here since three years ago.', 'GC005', null],

    ['Neither of the answers are correct.', 'GC006', null],
  ] as const;

  for (const [message, contextId, ruleId] of cases) {
    it(`recognizes ${contextId} without confirming correctness`, () => {
      const raw = grammarDetectorV11.detect(message);

      const result = filterGrammarContext(raw);

      assert.ok(result.hints.some((hint) => hint.id === contextId));

      assert.equal(result.detection.status, 'uncertain');

      assert.equal(result.detection.isCorrect, null);

      assert.deepEqual(
        result.suppressed.map((item) => item.evidence.ruleId),

        ruleId ? [ruleId] : [],
      );

      assert.match(
        buildGrammarContextPrompt(result),

        new RegExp(contextId),
      );
    });
  }

  // ==========================================
  // 2. NEGATIVE REGRESSION
  // ==========================================

  const negativeCases = [
    ['I have saw birds.', 'GR005'],

    ['I did not understood the question.', 'GR001'],

    ['If we will finish early, we will go home.', 'GR012'],

    ['The informations are useful.', 'GR016'],

    ['I have lived here since three years.', 'GR013'],

    ['We need to discuss about the deployment strategy.', 'GR017'],

    ['I want that you help me.', 'GR024'],
  ] as const;

  for (const [message, ruleId] of negativeCases) {
    it(`retains genuine or advisory evidence ${ruleId}`, () => {
      const raw = grammarDetectorV11.detect(message);

      const result = filterGrammarContext(raw);

      assert.equal(result.hints.length, 0);

      assert.equal(result.suppressed.length, 0);

      assert.ok(result.detection.errors.some((error) => error.ruleId === ruleId));

      assert.strictEqual(result.detection, raw);

      assert.equal(buildGrammarContextPrompt(result), '');
    });
  }

  // ==========================================
  // 3. EVIDENCE SAFETY
  // ==========================================

  it('suppresses V1 noun ambiguity without changing raw evidence', () => {
    const raw = grammarDetector.detect('I have saw blades.');

    const before = structuredClone(raw);

    const result = filterGrammarContext(raw);

    assert.deepEqual(raw, before);

    assert.equal(raw.status, 'incorrect');

    assert.equal(result.detection.status, 'uncertain');

    assert.equal(result.detection.suggestedSentence, null);

    assert.equal(result.suppressed[0]?.evidence.ruleId, 'GR005');
  });

  it('preserves unrelated strong errors', () => {
    const raw = grammarDetector.detect('I have saw blades and he can speaks English.');

    const result = filterGrammarContext(raw);

    assert.equal(result.detection.status, 'incorrect');

    assert.deepEqual(
      result.detection.errors.map((error) => error.ruleId),

      ['GR002'],
    );

    assert.equal(result.detection.suggestedSentence, null);
  });

  it('suppresses only the matching occurrence of a rule', () => {
    const raw = grammarDetector.detect('I have saw blades and I have saw birds.');

    const result = filterGrammarContext(raw);

    assert.equal(result.suppressed.length, 1);

    assert.equal(result.detection.errors.length, 1);

    assert.equal(result.detection.errors[0].ruleId, 'GR005');

    assert.equal(
      result.detection.errors[0].startIndex,

      raw.original.lastIndexOf('saw'),
    );
  });

  it('preserves the existing GP001 protection', () => {
    const raw = grammarDetectorV11.detect('Neither of the answers is correct.');

    const result = filterGrammarContext(raw);

    assert.equal(result.detection.status, 'valid');

    assert.deepEqual(result.detection.protections, raw.protections);

    assert.ok(result.detection.protections.some((item) => item.ruleId === 'GP001'));
  });

  // ==========================================
  // 4. INPUT SAFETY
  // ==========================================

  it('does not inject hints for quoted examples', () => {
    const raw = grammarDetectorV11.detect('"I have saw blades."');

    const result = filterGrammarContext(raw);

    assert.equal(result.hints.length, 0);

    assert.equal(buildGrammarContextPrompt(result), '');
  });

  it('does not inject hints for skipped detection', () => {
    const raw = grammarDetectorV11.detect('I have saw blades.', 'mixed');

    const result = filterGrammarContext(raw);

    assert.equal(result.hints.length, 0);

    assert.equal(result.detection.status, 'skipped');
  });

  // ==========================================
  // 5. PROMPT INTEGRATION
  // ==========================================

  it('removes conflicting advisory guidance from the evidence prompt', () => {
    const raw = grammarDetectorV11.detect('The informations are pending before the court.');

    const result = filterGrammarContext(raw);

    assert.match(buildGrammarEvidencePrompt(raw), /GR016/);

    assert.equal(buildGrammarEvidencePrompt(result.detection), '');

    assert.match(buildGrammarContextPrompt(result), /GC004/);
  });
});
