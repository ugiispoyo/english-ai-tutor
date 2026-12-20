import type { ConversationResult } from '../../conversation/conversation.service.js';

import type { GrammarDetectionResult } from '../../grammar/grammar.types.js';

import type { GrammarEngineMode } from '../../grammar/grammar.version.js';

import type { GrammarIntegrationCase } from './grammar-integration.dataset.js';

export interface IntegrationExecution {
  configuration: GrammarEngineMode;

  test: GrammarIntegrationCase;

  response: ConversationResult | null;

  grammarDetection: GrammarDetectionResult | null;

  localLanguage: string;

  wallTimeMs: number;

  inferenceAttempts: number;

  error: string | null;
}

export interface IntegrationEvaluation {
  usable: boolean;

  languagePassed: boolean;

  classificationPassed: boolean;

  exactCorrection: boolean | null;

  answerPresent: boolean | null;

  falseCorrection: boolean;

  missedError: boolean;

  speechLengthPassed: boolean;

  evidenceInjected: boolean;

  grammarConflict: boolean;

  protectionApplied: boolean;

  passed: boolean;

  strictReferencePassed: boolean;
}

export interface IntegrationResult extends IntegrationExecution, IntegrationEvaluation {}

function percent(numerator: number, denominator: number): number | null {
  if (denominator === 0) {
    return null;
  }

  return Number(((numerator / denominator) * 100).toFixed(2));
}

function average(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  return Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(4));
}

function p95(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((a, b) => a - b);

  return sorted[Math.ceil(sorted.length * 0.95) - 1] ?? null;
}

function normalize(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?]+$/, '');
}

export function evaluateIntegration(execution: IntegrationExecution): IntegrationResult {
  const { test, response } = execution;

  const usable = Boolean(
    response?.complete && response.validJson && response.validSchema && response.data !== null,
  );

  const data = usable ? (response?.data ?? null) : null;

  const languagePassed = data !== null && data.detectedLanguage === test.expectedLanguage;

  const classificationPassed = data !== null && data.isCorrect === test.expectedCorrect;

  const exactCorrection =
    test.expectedCorrection === undefined
      ? null
      : Boolean(
          data?.correctedSentence &&
          normalize(data.correctedSentence) === normalize(test.expectedCorrection),
        );

  const answerPresent = test.requiresAnswer ? Boolean(data?.explanation.trim()) : null;

  const falseCorrection = test.expectedCorrect === true && data?.isCorrect === false;

  const missedError = test.expectedCorrect === false && !classificationPassed;

  const speechWords = response?.metrics.speechWords ?? null;

  const speechLengthPassed = usable && speechWords !== null && speechWords <= 45;

  const normalizedFields = response?.metrics.normalizedFields ?? [];

  const evidenceInjected = normalizedFields.includes('Grammar evidence injected');

  const grammarConflict = normalizedFields.some((item) => item.startsWith('Grammar conflict:'));

  const protectionApplied = normalizedFields.some((item) =>
    item.startsWith('False correction prevented:'),
  );

  const passed = usable && languagePassed && classificationPassed && answerPresent !== false;

  return {
    ...execution,

    usable,

    languagePassed,

    classificationPassed,

    exactCorrection,

    answerPresent,

    falseCorrection,

    missedError,

    speechLengthPassed,

    evidenceInjected,

    grammarConflict,

    protectionApplied,

    passed,

    strictReferencePassed: passed && exactCorrection !== false,
  };
}

export function summarizeIntegration(
  configuration: GrammarEngineMode,

  results: IntegrationResult[],

  expectedTotal: number,
) {
  const items = results.filter((item) => item.configuration === configuration);

  const errors = items.filter((item) => item.test.expectedCorrect === false);

  const correct = items.filter((item) => item.test.expectedCorrect === true);

  const ungraded = items.filter((item) => item.test.expectedCorrect === null);

  const usable = items.filter((item) => item.usable);

  const answerCases = items.filter((item) => item.test.requiresAnswer);

  const exactCases = errors.filter((item) => item.test.expectedCorrection !== undefined);

  const grammarRuns = items.filter((item) => item.grammarDetection !== null);

  const localLatency = grammarRuns.map((item) => item.grammarDetection?.processingTimeMs ?? 0);

  const latencies = items.map((item) => item.wallTimeMs);

  const ttft = items
    .map((item) => item.response?.metrics.ttftMs ?? null)
    .filter((value): value is number => value !== null);

  const promptSizes = items
    .map((item) => item.response?.metrics.promptCharacters ?? null)
    .filter((value): value is number => value !== null);

  const categories = [...new Set(items.map((item) => item.test.category))];

  return {
    configuration,

    expectedTotal,

    total: items.length,

    complete: items.length === expectedTotal,

    providerResponses: items.filter((item) => item.response !== null).length,

    providerFailures: items.filter((item) => item.response === null).length,

    usableResponses: usable.length,

    usableRate: percent(usable.length, items.length),

    languageAccuracy: percent(items.filter((item) => item.languagePassed).length, items.length),

    grammarRecall: percent(
      errors.filter((item) => item.classificationPassed).length,
      errors.length,
    ),

    correctSentenceRate: percent(
      correct.filter((item) => item.classificationPassed).length,
      correct.length,
    ),

    falseCorrectionRate: percent(
      correct.filter((item) => item.falseCorrection).length,
      correct.length,
    ),

    ungradedClassificationRate: percent(
      ungraded.filter((item) => item.classificationPassed).length,
      ungraded.length,
    ),

    exactCorrectionRate: percent(
      exactCases.filter((item) => item.exactCorrection === true).length,
      exactCases.length,
    ),

    answerPresenceRate: percent(
      answerCases.filter((item) => item.answerPresent === true).length,
      answerCases.length,
    ),

    automatedPassRate: percent(items.filter((item) => item.passed).length, items.length),

    strictReferencePassRate: percent(
      items.filter((item) => item.strictReferencePassed).length,
      items.length,
    ),

    speechLengthPassRate: percent(
      items.filter((item) => item.speechLengthPassed).length,
      items.length,
    ),

    grammarEvaluations: grammarRuns.length,

    grammarEvidenceInjected: items.filter((item) => item.evidenceInjected).length,

    grammarConflicts: items.filter((item) => item.grammarConflict).length,

    protectionsApplied: items.filter((item) => item.protectionApplied).length,

    inferenceAttempts: items.reduce((total, item) => total + item.inferenceAttempts, 0),

    maxInferenceAttemptsPerCase: Math.max(0, ...items.map((item) => item.inferenceAttempts)),

    averageGrammarLatencyMs: average(localLatency),

    averageLatencyMs: average(latencies),

    p95LatencyMs: p95(latencies),

    averageTtftMs: average(ttft),

    averagePromptCharacters: average(promptSizes),

    perCategory: categories.map((category) => {
      const group = items.filter((item) => item.test.category === category);

      const passed = group.filter((item) => item.passed).length;

      return {
        category,

        total: group.length,

        passed,

        passRate: percent(passed, group.length),

        falseCorrections: group.filter((item) => item.falseCorrection).length,
      };
    }),
  };
}
