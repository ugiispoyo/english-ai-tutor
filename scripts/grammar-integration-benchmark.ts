import { mkdir, writeFile, rename } from 'node:fs/promises';

import { dirname } from 'node:path';

// eslint-disable-next-line max-len
import { grammarIntegrationDataset } from '../src/modules/benchmark/grammar-integration/grammar-integration.dataset.js';

import {
  grammarIntegrationService,
  INTEGRATION_CONFIGURATIONS,
} from '../src/modules/benchmark/grammar-integration/grammar-integration.service.js';

async function writeCheckpoint(
  outputPath: string,

  value: unknown,
): Promise<void> {
  const temporaryPath = `${outputPath}.tmp`;

  await writeFile(
    temporaryPath,

    JSON.stringify(value, null, 4),

    {
      encoding: 'utf8',
      mode: 0o600,
    },
  );

  await rename(temporaryPath, outputPath);
}

async function main(): Promise<void> {
  const smoke = process.argv.includes('--smoke');

  const outputPath =
    process.argv.slice(2).find((value) => !value.startsWith('--')) ??
    (smoke
      ? 'benchmarks/grammar-integration-smoke.json'
      : 'benchmarks/grammar-integration-full.json');

  const smokeIds = new Set(['GI001', 'GI005', 'GI013', 'GI032']);

  const dataset = smoke
    ? grammarIntegrationDataset.filter((item) => smokeIds.has(item.id))
    : grammarIntegrationDataset;

  if (smoke && dataset.length !== 4) {
    throw new Error('Invalid smoke dataset');
  }

  const expectedTotal = dataset.length * INTEGRATION_CONFIGURATIONS.length;

  await mkdir(
    dirname(outputPath),

    {
      recursive: true,
    },
  );

  const startedAt = new Date().toISOString();

  // Prevent overwriting an existing report
  // before making any provider request.

  await writeFile(
    outputPath,

    JSON.stringify(
      {
        startedAt,

        expectedTotal,

        complete: false,

        results: [],
      },

      null,

      4,
    ),

    {
      encoding: 'utf8',

      flag: 'wx',

      mode: 0o600,
    },
  );

  console.log(`Mode: ${smoke ? 'SMOKE' : 'FULL'}`);

  console.log(`Expected inference attempts: ${expectedTotal}`);

  const report = await grammarIntegrationService.run(
    dataset,

    {
      async onProgress(results, latest) {
        console.log(
          [
            `${results.length}/${expectedTotal}`,

            latest.configuration,

            latest.test.id,

            latest.passed ? 'PASS' : 'FAIL',

            `${latest.wallTimeMs}ms`,

            latest.evidenceInjected ? 'EVIDENCE' : 'NO_EVIDENCE',

            latest.protectionApplied ? 'PROTECTED' : '',
          ]
            .filter(Boolean)
            .join(' | '),
        );

        await writeCheckpoint(
          outputPath,

          {
            startedAt,

            expectedTotal,

            complete: false,

            completedTotal: results.length,

            results,
          },
        );
      },
    },
  );

  await writeCheckpoint(outputPath, report);

  console.log('\nGRAMMAR INTEGRATION COMPARISON');

  console.table(
    report.summary.map((item) => ({
      configuration: item.configuration,

      total: item.total,

      usableRate: item.usableRate,

      languageAccuracy: item.languageAccuracy,

      grammarRecall: item.grammarRecall,

      correctSentenceRate: item.correctSentenceRate,

      falseCorrectionRate: item.falseCorrectionRate,

      exactCorrectionRate: item.exactCorrectionRate,

      automatedPassRate: item.automatedPassRate,

      averageLatencyMs: item.averageLatencyMs,

      p95LatencyMs: item.p95LatencyMs,

      averageTtftMs: item.averageTtftMs,

      evidenceInjected: item.grammarEvidenceInjected,

      protectionsApplied: item.protectionsApplied,
    })),
  );

  console.log('\nFAILED OR REVIEW-REQUIRED CASES');

  console.table(
    report.failedCases.map((item) => ({
      configuration: item.configuration,

      id: item.test.id,

      expectedCorrect: item.test.expectedCorrect,

      actualCorrect: item.response?.data?.isCorrect ?? null,

      exactCorrection: item.exactCorrection,

      error: item.error ?? item.response?.validationError ?? null,
    })),
  );

  console.log(`\nReport saved: ${outputPath}`);

  if (!report.complete) {
    console.error(`Benchmark incomplete: ${report.stoppedReason ?? 'Unknown reason'}`);

    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(error);

  process.exitCode = 1;
});
