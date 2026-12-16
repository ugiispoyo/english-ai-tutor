import { mkdir, writeFile } from 'node:fs/promises';

import { dirname } from 'node:path';

import { performance } from 'node:perf_hooks';

import { conversationService } from '../src/modules/conversation/conversation.service.js';

import type { ConversationResult } from '../src/modules/conversation/conversation.service.js';

// eslint-disable-next-line max-len
import type { ConversationRoutingVersion } from '../src/modules/conversation/conversation.routing.js';

import { languageDetector } from '../src/modules/language/language.detector.js';

import { executeWithDeadline } from '../src/modules/tutor/tutor.deadline.js';

const MODEL = 'nvidia/nemotron-3.5-lightning-30b-a3b' as const;

const DEADLINE_MS = 8000;

interface RegressionCase {
  id: string;

  category: string;

  message: string;

  expectedLanguage: 'en' | 'id' | 'mixed';

  expectedCorrect: boolean | null;

  expectedCorrection?: string;

  requiresAnswer?: boolean;
}

interface RegressionResult {
  version: ConversationRoutingVersion;

  test: RegressionCase;

  localLanguage: string;

  response: ConversationResult | null;

  error: string | null;

  usable: boolean;

  languagePassed: boolean;

  classificationPassed: boolean;

  correctionExactMatch: boolean | null;

  answerPresent: boolean | null;

  passed: boolean;

  wallTimeMs: number;
}

const dataset: RegressionCase[] = [
  {
    id: 'R001',

    category: 'grammar',

    message: 'I did not understood the question.',

    expectedLanguage: 'en',

    expectedCorrect: false,

    expectedCorrection: 'I did not understand the question.',
  },
  {
    id: 'R002',

    category: 'grammar',

    message: 'There are too much people in this room.',

    expectedLanguage: 'en',

    expectedCorrect: false,

    expectedCorrection: 'There are too many people in this room.',
  },
  {
    id: 'R003',

    category: 'grammar',

    message: 'My brother have two children.',

    expectedLanguage: 'en',

    expectedCorrect: false,

    expectedCorrection: 'My brother has two children.',
  },
  {
    id: 'R004',

    category: 'english_conversation',

    message: 'I have been working here for three years.',

    expectedLanguage: 'en',

    expectedCorrect: true,
  },
  {
    id: 'R005',

    category: 'english_conversation',

    message: 'Neither of the answers is correct.',

    expectedLanguage: 'en',

    expectedCorrect: true,
  },
  {
    id: 'R006',

    category: 'indonesian_conversation',

    message: 'Saya sedang memperbaiki bug di server.',

    expectedLanguage: 'id',

    expectedCorrect: null,
  },
  {
    id: 'R007',

    category: 'indonesian_conversation',

    message: 'Saya sudah menyelesaikan pekerjaan hari ini.',

    expectedLanguage: 'id',

    expectedCorrect: null,
  },
  {
    id: 'R008',

    category: 'indonesian_conversation',

    message: 'Aku ingin belajar bahasa Inggris setiap hari.',

    expectedLanguage: 'id',

    expectedCorrect: null,
  },
  {
    id: 'R009',

    category: 'language_question',

    message: 'Apa perbedaan antara borrow dan lend?',

    expectedLanguage: 'id',

    expectedCorrect: null,

    requiresAnswer: true,
  },
  {
    id: 'R010',

    category: 'translation',

    message: 'Bagaimana cara mengatakan saya belum selesai bekerja?',

    expectedLanguage: 'id',

    expectedCorrect: null,

    requiresAnswer: true,
  },
  {
    id: 'R011',

    category: 'mixed',

    message: 'Saya sudah selesai, but I need your help.',

    expectedLanguage: 'mixed',

    expectedCorrect: null,
  },
  {
    id: 'R012',

    category: 'mixed',

    message: 'I am working sekarang dan belum selesai.',

    expectedLanguage: 'mixed',

    expectedCorrect: null,
  },
];

function normalizeSentence(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?]+$/, '');
}

function percentage(passed: number, total: number): number | null {
  if (total === 0) {
    return null;
  }

  return Number(((passed / total) * 100).toFixed(2));
}

function average(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  return Number(
    (
      values.reduce(
        (sum, value) => sum + value,

        0,
      ) / values.length
    ).toFixed(2),
  );
}

function percentile(values: number[], quantile: number): number | null {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((a, b) => a - b);

  const index = Math.max(
    0,

    Math.ceil(sorted.length * quantile) - 1,
  );

  return sorted[index] ?? null;
}

async function runCase(
  test: RegressionCase,

  version: ConversationRoutingVersion,
): Promise<RegressionResult> {
  const startedAt = performance.now();

  const detection = languageDetector.detect(test.message);

  let response: ConversationResult | null = null;

  let error: string | null = null;

  try {
    response = await executeWithDeadline(
      (signal) =>
        conversationService.generate(
          {
            model: MODEL,

            message: test.message,

            mode: 'bilingual',

            level: 'B1',

            history: [],
          },

          signal,

          detection,

          version,
        ),

      DEADLINE_MS,
    );
  } catch (caught: unknown) {
    error = caught instanceof Error ? caught.message : 'Unknown inference error';
  }

  const wallTimeMs = Math.round(performance.now() - startedAt);

  const usable = Boolean(
    response?.validJson && response.validSchema && response.complete && response.data !== null,
  );

  const data = usable ? (response?.data ?? null) : null;

  const languagePassed = data !== null && data.detectedLanguage === test.expectedLanguage;

  const classificationPassed = data !== null && data.isCorrect === test.expectedCorrect;

  const correctionExactMatch =
    test.expectedCorrection === undefined
      ? null
      : Boolean(
          data?.correctedSentence &&
          normalizeSentence(data.correctedSentence) === normalizeSentence(test.expectedCorrection),
        );

  const answerPresent = test.requiresAnswer ? Boolean(data?.explanation.trim()) : null;

  const passed = usable && languagePassed && classificationPassed && answerPresent !== false;

  return {
    version,

    test,

    localLanguage: detection.language,

    response,

    error,

    usable,

    languagePassed,

    classificationPassed,

    correctionExactMatch,

    answerPresent,

    passed,

    wallTimeMs,
  };
}

function summarize(results: RegressionResult[], version: ConversationRoutingVersion) {
  const items = results.filter((item) => item.version === version);

  const grammar = items.filter((item) => item.test.expectedCorrect === false);

  const correctSentences = items.filter((item) => item.test.expectedCorrect === true);

  const indonesianConversation = items.filter(
    (item) => item.test.category === 'indonesian_conversation',
  );

  const mixed = items.filter((item) => item.test.category === 'mixed');

  const answerCases = items.filter((item) => item.test.requiresAnswer);

  const latencies = items.map((item) => item.wallTimeMs);

  const ttftValues = items
    .map((item) => item.response?.metrics.ttftMs ?? null)
    .filter((value): value is number => value !== null);

  return {
    version,

    total: items.length,

    providerResponses: items.filter((item) => item.response !== null).length,

    providerFailures: items.filter((item) => item.response === null).length,

    usableRate: percentage(
      items.filter((item) => item.usable).length,

      items.length,
    ),

    languageAccuracy: percentage(
      items.filter((item) => item.languagePassed).length,

      items.length,
    ),

    grammarDetection: percentage(
      grammar.filter((item) => item.classificationPassed).length,

      grammar.length,
    ),

    exactCorrection: percentage(
      grammar.filter((item) => item.correctionExactMatch).length,

      grammar.length,
    ),

    correctSentenceRate: percentage(
      correctSentences.filter((item) => item.classificationPassed).length,

      correctSentences.length,
    ),

    indonesianConversationRate: percentage(
      indonesianConversation.filter((item) => item.passed).length,

      indonesianConversation.length,
    ),

    mixedRate: percentage(
      mixed.filter((item) => item.passed).length,

      mixed.length,
    ),

    answerPresenceRate: percentage(
      answerCases.filter((item) => item.answerPresent).length,

      answerCases.length,
    ),

    automatedPassRate: percentage(
      items.filter((item) => item.passed).length,

      items.length,
    ),

    averageLatencyMs: average(latencies),

    p95LatencyMs: percentile(
      latencies,

      0.95,
    ),

    averageTtftMs: average(ttftValues),
  };
}

async function main(): Promise<void> {
  const outputPath = process.argv[2] ?? 'benchmarks/language-routing-v7.3.json';

  const versions: ConversationRoutingVersion[] = ['V7.2.1', 'V7.3'];

  const results: RegressionResult[] = [];

  const startedAt = new Date().toISOString();

  await mkdir(
    dirname(outputPath),

    { recursive: true },
  );

  // Reserve the output file before any provider call.
  await writeFile(
    outputPath,

    JSON.stringify(
      {
        startedAt,

        expectedTotal: dataset.length * versions.length,

        complete: false,

        results: [],
      },
      null,
      4,
    ),

    {
      encoding: 'utf8',

      flag: 'wx',
    },
  );

  // Alternate versions for each test case.
  for (const test of dataset) {
    for (const version of versions) {
      const result = await runCase(
        test,

        version,
      );

      results.push(result);

      console.log(
        [version, test.id, result.passed ? 'PASS' : 'FAIL', `${result.wallTimeMs}ms`].join(' | '),
      );

      // Keep partial results if the runner is interrupted.
      await writeFile(
        outputPath,

        JSON.stringify(
          {
            startedAt,

            expectedTotal: dataset.length * versions.length,

            complete: false,

            results,
          },
          null,
          4,
        ),

        'utf8',
      );
    }
  }

  const summary = versions.map((version) => summarize(results, version));

  const failedCases = results.filter((item) => !item.passed || item.correctionExactMatch === false);

  const report = {
    startedAt,

    finishedAt: new Date().toISOString(),

    model: MODEL,

    localDetectionEnabled: true,

    deadlineMs: DEADLINE_MS,

    expectedTotal: dataset.length * versions.length,

    complete: true,

    summary,

    failedCases,

    results,
  };

  await writeFile(
    outputPath,

    JSON.stringify(report, null, 4),

    'utf8',
  );

  console.log('VERSION COMPARISON');

  console.table(summary);

  console.log('FAILED OR NON-EXACT CASES');

  console.table(
    failedCases.map((item) => ({
      version: item.version,

      id: item.test.id,

      language: item.response?.data?.detectedLanguage ?? null,

      expectedLanguage: item.test.expectedLanguage,

      correct: item.response?.data?.isCorrect ?? null,

      expectedCorrect: item.test.expectedCorrect,

      error: item.error ?? item.response?.validationError ?? null,
    })),
  );

  console.log(`Report saved: ${outputPath}`);
}

main().catch((error: unknown) => {
  console.error(error);

  process.exitCode = 1;
});
