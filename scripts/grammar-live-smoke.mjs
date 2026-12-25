import { existsSync, mkdirSync, writeFileSync, renameSync } from 'node:fs';

import { dirname } from 'node:path';
import { performance } from 'node:perf_hooks';
import { setTimeout as sleep } from 'node:timers/promises';

import { resolveEditPositions } from '../src/modules/grammar/grammar.edit-position.ts';

import { tutorResponseSchema } from '../src/modules/conversation/conversation.schema.ts';

// ==========================================
// 1. CONFIGURATION
// ==========================================

const CONFIG = {
  endpoint: 'http://127.0.0.1:5010/api/v1/conversation',
  engineVersion: 'V7.3',
  model: 'nvidia/nemotron-3.5-lightning-30b-a3b',
  mode: 'bilingual',
  level: 'B1',
  deadlineMs: 8000,
  requestTimeoutMs: 15000,
  intervalMs: 3000,
  maxConsecutiveFailures: 3,
  maxSpeechWords: 45,
};

const outputPath = process.argv[2] ?? 'benchmarks/grammar-live-smoke-v7.3.json';

// ==========================================
// 2. DATASET HELPERS
// ==========================================

function incorrect(id, message, expectedCorrection) {
  return {
    id,
    category: 'grammar_correction',
    message,
    expectedLanguage: 'en',
    expectedCorrect: false,
    expectedCorrection,
  };
}

function protectedCase(id, protection, message) {
  return {
    id,
    category: 'grammar_protection',
    message,
    expectedLanguage: 'en',
    expectedCorrect: true,
    expectedCorrection: null,
    protection,
  };
}

// ==========================================
// 3. SMOKE TEST DATASET
// ==========================================

const dataset = [
  incorrect('LS001', 'I did not understood the question.', 'I did not understand the question.'),

  incorrect(
    'LS002',
    'There are too much people in this room.',
    'There are too many people in this room.',
  ),

  incorrect('LS003', 'I have lived here since three years.', 'I have lived here for three years.'),

  incorrect(
    'LS004',
    'We need to discuss about the deployment strategy.',
    'We need to discuss the deployment strategy.',
  ),

  incorrect('LS005', 'I want that you help me.', 'I want you to help me.'),

  incorrect(
    'LS006',
    'I did not understood the question and I have saw birds.',
    'I did not understand the question and I have seen birds.',
  ),

  incorrect(
    'LS007',
    'I have saw birds and I have saw fish.',
    'I have seen birds and I have seen fish.',
  ),

  incorrect(
    'LS008',
    'I have saw blades and I have saw birds.',
    'I have saw blades and I have seen birds.',
  ),

  incorrect(
    'LS009',
    'I did not understood question and I have saw birds.',
    'I did not understand the question and I have seen birds.',
  ),

  protectedCase('LS010', 'GP001', 'Neither of the answers is correct.'),

  protectedCase('LS011', 'GP002', 'I have saw blades.'),

  protectedCase('LS012', 'GP003', 'I did works of charity.'),

  protectedCase('LS013', 'GP004', 'If you will help me, we can finish earlier.'),

  protectedCase('LS014', 'GP005', 'The informations are pending before the court.'),

  protectedCase('LS015', 'GP006', 'I have lived here since three years ago.'),

  protectedCase('LS016', 'GP007', 'Neither of the answers are correct.'),

  {
    id: 'LS017',
    category: 'language_routing',
    message: 'Saya sedang memperbaiki bug di server.',
    expectedLanguage: 'id',
    expectedCorrect: null,
    expectedCorrection: null,
  },

  {
    id: 'LS018',
    category: 'language_routing',
    message: 'Saya sudah selesai, but I need your help.',
    expectedLanguage: 'mixed',
    expectedCorrect: null,
    expectedCorrection: null,
  },

  {
    id: 'LS019',
    category: 'language_question',
    message: 'Apa perbedaan antara borrow dan lend?',
    expectedLanguage: 'id',
    expectedCorrect: null,
    expectedCorrection: null,
    requiresExplanation: true,
  },

  {
    id: 'LS020',
    category: 'idiom',
    message: 'The exam was a piece of cake.',
    expectedLanguage: 'en',
    expectedCorrect: true,
    expectedCorrection: null,
    expectedIdiom: {
      phrase: 'a piece of cake',
      context: 'idiomatic',
    },
  },
];

// ==========================================
// 4. GENERAL HELPERS
// ==========================================

function normalize(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ');
}

function percentage(count, total) {
  return total === 0 ? null : Number(((count / total) * 100).toFixed(2));
}

function average(values) {
  return values.length === 0
    ? null
    : Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2));
}

function percentile(values, ratio) {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((a, b) => a - b);

  return sorted[Math.max(0, Math.ceil(sorted.length * ratio) - 1)];
}

function finiteValues(values) {
  return values.filter((value) => typeof value === 'number' && Number.isFinite(value));
}

// ==========================================
// 5. RESPONSE EVALUATOR
// ==========================================

function evaluate(test, response) {
  const issues = [];
  const qualityWarnings = [];

  const meta = response?.meta;
  const data = response?.data;
  const metrics = meta?.metrics;

  const normalizedFields = metrics?.inference?.normalizedFields ?? [];

  const diagnostics = {
    languageRoute: normalizedFields.find((item) => item.startsWith('Language route:')) ?? null,

    grammarStatus: normalizedFields.find((item) => item.startsWith('Grammar status:')) ?? null,

    protections: normalizedFields.filter((item) => item.startsWith('False correction prevented:')),

    enforcement: normalizedFields.filter((item) =>
      item.startsWith('Strong grammar evidence enforced:'),
    ),

    partialCompletion: normalizedFields.filter((item) =>
      item.startsWith('Partial correction completed:'),
    ),

    partialBlocking: normalizedFields.filter((item) =>
      item.startsWith('Partial correction blocked:'),
    ),
  };

  // --------------------------------------
  // 5.1. API contract
  // --------------------------------------

  if (response?.success !== true) {
    issues.push('API success is not true');
  }

  if (meta?.engineVersion !== CONFIG.engineVersion) {
    issues.push('Unexpected conversation engine version');
  }

  if (meta?.model !== CONFIG.model) {
    issues.push('Unexpected NVIDIA model');
  }

  if (metrics?.inferenceAttempts !== 1) {
    issues.push('Expected exactly one inference attempt');
  }

  if (metrics?.deadlineMs !== CONFIG.deadlineMs) {
    issues.push('Unexpected inference deadline');
  }

  // --------------------------------------
  // 5.2. Fallback evaluation
  // --------------------------------------

  if (meta?.fallback === true) {
    if (meta.status !== 'degraded') {
      issues.push('Invalid fallback status');
    }

    if (
      data?.isCorrect !== null ||
      data?.correctedSentence !== null ||
      !Array.isArray(data?.corrections) ||
      data.corrections.length !== 0
    ) {
      issues.push('Fallback exposes unsafe grammar correction');
    }

    if (!data?.speech?.trim()) {
      issues.push('Fallback speech is empty');
    }

    return {
      status: issues.length > 0 ? 'FAIL' : 'FALLBACK',
      usable: false,
      issues,
      qualityWarnings,
      diagnostics,
      fallbackReason: meta.fallbackReason ?? null,
      languagePassed: false,
      classificationPassed: false,
      referenceMatched: null,
      replayStatus: null,
    };
  }

  // --------------------------------------
  // 5.3. Completed response validation
  // --------------------------------------

  const schema = tutorResponseSchema.safeParse(data);

  if (meta?.status !== 'completed' || meta?.fallback !== false || !schema.success) {
    return {
      status: 'FAIL',
      usable: false,
      issues: [...issues, 'Invalid completed response'],
      qualityWarnings,
      diagnostics,
      fallbackReason: null,
      languagePassed: false,
      classificationPassed: false,
      referenceMatched: null,
      replayStatus: null,
    };
  }

  // --------------------------------------
  // 5.4. Language and classification
  // --------------------------------------

  const languagePassed = data.detectedLanguage === test.expectedLanguage;

  const classificationPassed = data.isCorrect === test.expectedCorrect;

  if (!languagePassed) {
    issues.push('Incorrect detected language');
  }

  if (!classificationPassed) {
    issues.push('Incorrect grammar classification');
  }

  let referenceMatched = null;
  let replayStatus = null;

  // --------------------------------------
  // 5.5. Incorrect sentence validation
  // --------------------------------------

  if (test.expectedCorrect === false) {
    referenceMatched = normalize(data.correctedSentence) === normalize(test.expectedCorrection);

    if (
      !data.correctedSentence?.trim() ||
      data.corrections.length === 0 ||
      !data.explanation.trim()
    ) {
      issues.push('Incomplete grammar correction');
    } else {
      const edits = data.corrections.map((item) => ({
        from: item.original,
        to: item.corrected,
      }));

      // Reuse the actual position-aware resolver.
      const replay = resolveEditPositions(test.message, edits, data.correctedSentence);

      replayStatus = replay.status;

      if (replayStatus !== 'verified') {
        issues.push(`Correction metadata replay: ${replayStatus}`);
      }

      if (normalize(data.correctedSentence) === normalize(test.message)) {
        issues.push('Corrected sentence remains unchanged');
      }

      if (!data.speech.includes(data.correctedSentence)) {
        issues.push('Speech does not contain final correction');
      }
    }

    // A different correction is not automatically wrong.
    // It must be manually reviewed for meaning and completeness.
    if (!referenceMatched) {
      qualityWarnings.push('Reference correction differs');
    }
  }

  // --------------------------------------
  // 5.6. Correct and ungraded sentences
  // --------------------------------------

  if (test.expectedCorrect !== false) {
    if (data.correctedSentence !== null) {
      issues.push('Unexpected corrected sentence');
    }

    if (data.corrections.length !== 0) {
      issues.push('Unexpected grammar corrections');
    }

    if (
      data.speech.includes('Kalimat yang benar adalah:') ||
      data.speech.includes('You should say:')
    ) {
      issues.push('Speech contains unexpected grammar correction');
    }
  }

  // --------------------------------------
  // 5.7. Idiom and question validation
  // --------------------------------------

  if (test.requiresExplanation && !data.explanation.trim()) {
    issues.push('Missing language explanation');
  }

  if (test.expectedIdiom) {
    const matched = data.idioms.some(
      (item) =>
        normalize(item.phrase).toLowerCase() === test.expectedIdiom.phrase &&
        item.context === test.expectedIdiom.context &&
        item.meaning.trim().length > 0,
    );

    if (!matched) {
      issues.push('Missing or incorrect idiom analysis');
    }
  }

  // --------------------------------------
  // 5.8. Voice response quality
  // --------------------------------------

  const speechWords = data.speech.trim().split(/\s+/).length;

  if (speechWords > CONFIG.maxSpeechWords) {
    qualityWarnings.push(`Speech length exceeds target: ${speechWords} words`);
  }

  if (normalizedFields.some((item) => item.startsWith('Partial correction blocked:'))) {
    issues.push('Blocked correction reached completed response');
  }

  const status = issues.length > 0 ? 'FAIL' : referenceMatched === false ? 'REVIEW' : 'PASS';

  return {
    status,
    usable: true,
    issues,
    qualityWarnings,
    diagnostics,
    fallbackReason: null,
    languagePassed,
    classificationPassed,
    referenceMatched,
    replayStatus,
    speechWords,
  };
}

// ==========================================
// 6. HTTP REQUEST
// ==========================================

async function execute(test) {
  const startedAt = performance.now();

  let httpStatus = null;
  let response = null;
  let error = null;

  try {
    const http = await fetch(CONFIG.endpoint, {
      method: 'POST',

      headers: {
        'Content-Type': 'application/json',
      },

      body: JSON.stringify({
        message: test.message,
        mode: CONFIG.mode,
        level: CONFIG.level,
      }),

      redirect: 'error',

      signal: AbortSignal.timeout(CONFIG.requestTimeoutMs),
    });

    httpStatus = http.status;

    const body = await http.text();

    try {
      response = JSON.parse(body);
    } catch {
      error = 'Invalid HTTP JSON response';
    }

    if (!http.ok) {
      error = `HTTP ${http.status}`;
    }
  } catch (cause) {
    error = cause instanceof Error ? cause.message : String(cause);
  }

  const wallTimeMs = Math.round(performance.now() - startedAt);

  const evaluation = error
    ? {
        status: httpStatus === null ? 'TRANSPORT_ERROR' : 'HTTP_ERROR',
        usable: false,
        issues: [error],
        qualityWarnings: [],
        diagnostics: null,
        fallbackReason: null,
        languagePassed: false,
        classificationPassed: false,
        referenceMatched: null,
        replayStatus: null,
      }
    : evaluate(test, response);

  return {
    test,
    httpStatus,
    wallTimeMs,
    error,
    evaluation,
    response,
  };
}

// ==========================================
// 7. SUMMARY BUILDER
// ==========================================

function summarize(results, expectedTotal) {
  const total = results.length;

  const passed = results.filter((item) => item.evaluation.status === 'PASS');

  const failed = results.filter((item) => item.evaluation.status === 'FAIL');

  const review = results.filter((item) => item.evaluation.status === 'REVIEW');

  const fallbacks = results.filter((item) => item.response?.meta?.fallback === true);

  const usable = results.filter((item) => item.evaluation.usable);

  const incorrect = results.filter((item) => item.test.expectedCorrect === false);

  const protectedCases = results.filter((item) => item.test.category === 'grammar_protection');

  const falseCorrections = protectedCases.filter(
    (item) => item.response?.data?.isCorrect === false,
  );

  const replayVerified = incorrect.filter((item) => item.evaluation.replayStatus === 'verified');

  const latency = results.map((item) => item.wallTimeMs);

  const serverLatency = finiteValues(
    results.map((item) => item.response?.meta?.metrics?.totalTimeMs),
  );

  const ttft = finiteValues(results.map((item) => item.response?.meta?.metrics?.inference?.ttftMs));

  const processing = finiteValues(
    results.map((item) => item.response?.meta?.metrics?.inference?.processingTimeMs),
  );

  const attempts = finiteValues(
    results.map((item) => item.response?.meta?.metrics?.inferenceAttempts),
  );

  const warnings = results.flatMap(
    (item) => item.response?.meta?.metrics?.inference?.normalizedFields ?? [],
  );

  return {
    expectedTotal,
    total,
    notRun: expectedTotal - total,

    passed: passed.length,
    failed: failed.length,
    review: review.length,

    fallbackResponses: fallbacks.length,

    httpOrTransportErrors: results.filter((item) => item.error !== null).length,

    usableResponses: usable.length,

    passRate: percentage(passed.length, total),

    plannedSuitePassRate: percentage(passed.length, expectedTotal),

    usableRate: percentage(usable.length, total),

    fallbackRate: percentage(fallbacks.length, total),

    languageAccuracy: percentage(
      results.filter((item) => item.evaluation.languagePassed).length,
      total,
    ),

    classificationAccuracy: percentage(
      results.filter((item) => item.evaluation.classificationPassed).length,
      total,
    ),

    grammarRecall: percentage(
      incorrect.filter((item) => item.evaluation.classificationPassed).length,
      incorrect.length,
    ),

    exactCorrectionRate: percentage(
      incorrect.filter((item) => item.evaluation.referenceMatched === true).length,
      incorrect.length,
    ),

    correctionReplayRate: percentage(replayVerified.length, incorrect.length),

    protectedCases: protectedCases.length,

    protectedCasesPassed: protectedCases.filter((item) => item.evaluation.status === 'PASS').length,

    falseCorrections: falseCorrections.length,

    falseCorrectionRate: percentage(falseCorrections.length, protectedCases.length),

    protectionsApplied: warnings.filter((item) => item.startsWith('False correction prevented:'))
      .length,

    enforcementApplied: warnings.filter((item) =>
      item.startsWith('Strong grammar evidence enforced:'),
    ).length,

    partialCorrectionsCompleted: warnings.filter((item) =>
      item.startsWith('Partial correction completed:'),
    ).length,

    partialCorrectionsBlocked: warnings.filter((item) =>
      item.startsWith('Partial correction blocked:'),
    ).length,

    speechLengthPassRate: percentage(
      usable.filter((item) => item.evaluation.speechWords <= CONFIG.maxSpeechWords).length,
      total,
    ),

    reportedInferenceAttempts: attempts.reduce((sum, value) => sum + value, 0),

    inferenceAttemptSamples: attempts.length,

    maxInferenceAttemptsPerCase: attempts.length > 0 ? Math.max(...attempts) : null,

    averageLatencyMs: average(latency),

    p95LatencyMs: percentile(latency, 0.95),

    maxLatencyMs: latency.length > 0 ? Math.max(...latency) : null,

    averageServerLatencyMs: average(serverLatency),

    averageTtftMs: average(ttft),

    p95TtftMs: percentile(ttft, 0.95),

    ttftSamples: ttft.length,

    averageProcessingTimeMs: average(processing),

    processingTimeSamples: processing.length,
  };
}

// ==========================================
// 8. CHECKPOINT REPORT
// ==========================================

function saveReport(report) {
  const tempPath = `${outputPath}.tmp`;

  writeFileSync(tempPath, JSON.stringify(report, null, 4), 'utf8');

  renameSync(tempPath, outputPath);
}

// ==========================================
// 9. MAIN EXECUTION
// ==========================================

async function main() {
  if (existsSync(outputPath)) {
    throw new Error(`Report already exists: ${outputPath}`);
  }

  mkdirSync(dirname(outputPath), {
    recursive: true,
  });

  // Optional case IDs for targeted smoke tests.
  const requestedIds = process.argv.slice(3);

  const selected =
    requestedIds.length > 0 ? dataset.filter((item) => requestedIds.includes(item.id)) : dataset;

  if (requestedIds.some((id) => !dataset.some((item) => item.id === id))) {
    throw new Error('Unknown smoke test case ID');
  }

  if (selected.length === 0) {
    throw new Error('No smoke test cases selected');
  }

  const report = {
    version: 'grammar-live-smoke-v7.3',
    startedAt: new Date().toISOString(),
    finishedAt: null,
    complete: false,
    stoppedReason: null,
    expectedTotal: selected.length,
    completedTotal: 0,
    config: CONFIG,
    summary: null,
    results: [],
  };

  let consecutiveFailures = 0;

  saveReport(report);

  for (const [index, test] of selected.entries()) {
    const result = await execute(test);

    report.results.push(result);

    report.completedTotal = report.results.length;

    report.summary = summarize(report.results, report.expectedTotal);

    saveReport(report);

    console.log(
      [test.id, result.evaluation.status, `${result.wallTimeMs}ms`, test.message].join(' | '),
    );

    // Stop immediately when provider rate limit is detected.
    const rateLimited =
      result.httpStatus === 429 || result.evaluation.fallbackReason === 'PROVIDER_RATE_LIMIT';

    if (rateLimited) {
      report.stoppedReason = 'Provider rate limit';
      break;
    }

    if (result.evaluation.usable) {
      consecutiveFailures = 0;
    } else {
      consecutiveFailures++;
    }

    if (consecutiveFailures >= CONFIG.maxConsecutiveFailures) {
      report.stoppedReason = 'Three consecutive unusable responses';

      break;
    }

    if (index < selected.length - 1) {
      await sleep(CONFIG.intervalMs);
    }
  }

  report.finishedAt = new Date().toISOString();

  report.complete = report.completedTotal === report.expectedTotal;

  report.summary = summarize(report.results, report.expectedTotal);

  saveReport(report);

  console.log('\nLIVE SMOKE TEST SUMMARY');

  console.table([report.summary]);

  console.log('\nFAILED, REVIEW OR FALLBACK CASES');

  console.table(
    report.results
      .filter((item) => item.evaluation.status !== 'PASS')
      .map((item) => ({
        id: item.test.id,
        status: item.evaluation.status,
        latencyMs: item.wallTimeMs,
        fallbackReason: item.evaluation.fallbackReason,
        issues: item.evaluation.issues.join('; '),
      })),
  );

  console.log(`\nReport saved: ${outputPath}`);

  if (!report.complete || report.summary.passed !== report.expectedTotal) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
