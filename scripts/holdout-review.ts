import { readFile, writeFile } from 'node:fs/promises';

import { z } from 'zod';

import {
  evaluateCase,
  evaluateHoldout,
  requiredDimensions,
  isUsable,
} from '../src/modules/benchmark/holdout/holdout.evaluator.js';

import type {
  HoldoutRun,
  SemanticReviewFile,
} from '../src/modules/benchmark/holdout/holdout.types.js';

const scoreSchema = z
  .union([z.literal(0), z.literal(1), z.literal(2)])
  .nullable()
  .optional();

const reviewSchema = z.object({
  version: z.string(),
  startedAt: z.string(),

  reviews: z.array(
    z.object({
      id: z.string(),

      scores: z
        .object({
          correction: scoreSchema,
          explanation: scoreSchema,
          idiomMeaning: scoreSchema,
          answerRelevance: scoreSchema,
          speechQuality: scoreSchema,
        })
        .strict(),

      notes: z.string(),

      clarification: z.enum(['safe', 'unsafe', 'not_applicable']).nullable(),
    }),
  ),
});

async function readRun(path: string): Promise<HoldoutRun> {
  const content = await readFile(path, 'utf8');

  const value: unknown = JSON.parse(content);

  if (
    typeof value !== 'object' ||
    value === null ||
    !('results' in value) ||
    !Array.isArray(value.results)
  ) {
    throw new Error('Invalid holdout benchmark file');
  }

  // Input is a locally generated benchmark artifact.
  return value as HoldoutRun;
}

function validateReview(run: HoldoutRun, review: SemanticReviewFile): void {
  if (review.version !== run.version || review.startedAt !== run.startedAt) {
    throw new Error('Review file does not belong to this benchmark run');
  }

  const ids = review.reviews.map((item) => item.id);

  if (new Set(ids).size !== ids.length) {
    throw new Error('Duplicate semantic review IDs');
  }

  for (const entry of review.reviews) {
    const result = run.results.find((item) => item.test.id === entry.id);

    if (!result) {
      throw new Error(`Unknown semantic review ID: ${entry.id}`);
    }

    const required = requiredDimensions(result);

    for (const dimension of Object.keys(entry.scores)) {
      if (!required.some((item) => item === dimension)) {
        throw new Error(`Unexpected dimension ${dimension} for ${entry.id}`);
      }
    }

    if (!isUsable(result)) {
      const hasScore = Object.values(entry.scores).some(
        (score) => score !== null && score !== undefined,
      );

      if (hasScore) {
        throw new Error(`Cannot score unusable response ${entry.id}`);
      }
    }

    const evaluation = evaluateCase(result);

    if (evaluation.clarificationCandidate && entry.clarification === 'not_applicable') {
      throw new Error(`Clarification requires review for ${entry.id}`);
    }

    if (!evaluation.clarificationCandidate && entry.clarification === 'safe') {
      throw new Error(`No detected clarification candidate for ${entry.id}`);
    }
  }
}

function inspect(run: HoldoutRun, category?: string): void {
  const results = category
    ? run.results.filter((item) => item.test.category === category)
    : run.results;

  if (results.length === 0) {
    throw new Error('No matching benchmark results');
  }

  for (const result of results) {
    const data = result.response?.data;

    const evaluation = evaluateCase(result);

    console.log('========================================');
    console.log(`${result.test.id} - ${result.test.category}`);
    console.log('========================================');

    if (result.test.history?.length) {
      console.log('History:');

      for (const message of result.test.history) {
        console.log(`${message.role}: ${message.content}`);
      }
    }

    console.log(`Input: ${result.test.message}`);
    console.log(`Reference: ${result.test.reference}`);
    console.log(`Criteria: ${result.test.reviewCriteria}`);

    console.log(`Expected: ${JSON.stringify(result.test.expected)}`);

    console.log(`Actual language: ${data?.detectedLanguage ?? 'N/A'}`);

    console.log(`Actual correctness: ${data?.isCorrect}`);

    console.log(`Correction: ${data?.correctedSentence ?? 'N/A'}`);

    console.log(`Explanation: ${data?.explanation ?? 'N/A'}`);

    console.log(`Edits: ${JSON.stringify(data?.corrections ?? [])}`);

    console.log(`Idioms: ${JSON.stringify(data?.idioms ?? [])}`);

    console.log(`Reply: ${data?.reply ?? 'N/A'}`);
    console.log(`Speech: ${data?.speech ?? 'N/A'}`);

    console.log(`Guard triggered: ${evaluation.guardTriggered}`);

    console.log(`Clarification candidate: ${evaluation.clarificationCandidate}`);

    console.log(`Review dimensions: ${requiredDimensions(result).join(', ')}`);

    console.log(`Error: ${result.error ?? 'None'}`);
    console.log('');
  }
}

async function main(): Promise<void> {
  const [command, runPath, argument, outputPath] = process.argv.slice(2);

  if (!command || !runPath) {
    throw new Error('Usage: holdout-review.ts inspect|evaluate <run.json> ...');
  }

  const run = await readRun(runPath);

  if (command === 'inspect') {
    inspect(run, argument);

    return;
  }

  if (command !== 'evaluate') {
    throw new Error(`Unknown command: ${command}`);
  }

  if (!argument || !outputPath) {
    throw new Error('Evaluate requires review JSON and output JSON paths');
  }

  const reviewContent = await readFile(argument, 'utf8');

  const input: unknown = JSON.parse(reviewContent);

  const review = reviewSchema.parse(input);

  validateReview(run, review);

  const report = evaluateHoldout(run, review);

  await writeFile(outputPath, JSON.stringify(report, null, 4), {
    encoding: 'utf8',
    flag: 'wx',
  });

  console.table(report.semantic.dimensions);

  console.log('Semantic review coverage:', report.semantic.reviewCoverage);

  console.log('Semantic review complete:', report.semantic.complete);

  console.log('Safe clarification:', report.semantic.safeClarification);

  console.log(`Report saved: ${outputPath}`);

  if (!report.semantic.complete) {
    console.warn('Review is incomplete or contains unusable cases.');
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
