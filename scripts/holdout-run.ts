import { access, writeFile } from 'node:fs/promises';

import { holdoutBenchmarkService } from '../src/modules/benchmark/holdout/holdout.service.js';

import {
  createReviewTemplate,
  evaluateHoldout,
} from '../src/modules/benchmark/holdout/holdout.evaluator.js';

async function ensureNewFile(path: string): Promise<void> {
  try {
    await access(path);
  } catch (error: unknown) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return;
    }

    throw error;
  }

  throw new Error(`Output already exists: ${path}. Use a different output filename.`);
}

async function main(): Promise<void> {
  const [outputPath, ...caseIds] = process.argv.slice(2);

  if (!outputPath || !outputPath.endsWith('.json')) {
    throw new Error('Usage: holdout-run.ts <output.json> [caseIds...]');
  }

  const reviewPath = outputPath.replace(/\.json$/, '-review.json');

  const summaryPath = outputPath.replace(/\.json$/, '-summary.json');

  await ensureNewFile(outputPath);
  await ensureNewFile(reviewPath);
  await ensureNewFile(summaryPath);

  console.log('========================================');
  console.log(' ENGLISH AI TUTOR - HOLDOUT BENCHMARK');
  console.log(' Baseline: V7.2.1');
  console.log(' Model: Nemotron Lightning');
  console.log('========================================');
  console.log('');

  const run = await holdoutBenchmarkService.run(
    outputPath,
    caseIds.length > 0 ? caseIds : undefined,
  );

  const summary = evaluateHoldout(run);

  const review = createReviewTemplate(run);

  await writeFile(reviewPath, JSON.stringify(review, null, 4), {
    encoding: 'utf8',
    flag: 'wx',
  });

  await writeFile(summaryPath, JSON.stringify(summary, null, 4), {
    encoding: 'utf8',
    flag: 'wx',
  });

  console.table([
    {
      metric: 'Provider success',
      value: summary.provider.success.rate,
    },
    {
      metric: 'Valid JSON',
      value: summary.validation.validJson.rate,
    },
    {
      metric: 'Valid schema',
      value: summary.validation.validSchema.rate,
    },
    {
      metric: 'Usable responses',
      value: summary.validation.usable.rate,
    },
    {
      metric: 'Grammar detection',
      value: summary.classification.grammar.rate,
    },
    {
      metric: 'Correct sentence',
      value: summary.classification.correctSentence.rate,
    },
    {
      metric: 'Language detection',
      value: summary.classification.language.rate,
    },
    {
      metric: 'Idiom phrase',
      value: summary.idiom.phrase.rate,
    },
    {
      metric: 'Idiom context',
      value: summary.idiom.phraseAndContext.rate,
    },
    {
      metric: 'Automated pass',
      value: summary.automatedPass.rate,
    },
    {
      metric: 'Average latency (ms)',
      value: summary.latency.allAttempts.average,
    },
    {
      metric: 'Median latency (ms)',
      value: summary.latency.allAttempts.median,
    },
    {
      metric: 'P95 latency (ms)',
      value: summary.latency.allAttempts.p95,
    },
  ]);

  console.log(`Results: ${outputPath}`);
  console.log(`Summary: ${summaryPath}`);
  console.log(`Review template: ${reviewPath}`);

  if (!summary.complete) {
    console.warn('Benchmark is incomplete.');

    process.exitCode = 2;
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
