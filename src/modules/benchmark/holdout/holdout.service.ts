import { performance } from 'node:perf_hooks';
import { mkdir, writeFile, rename } from 'node:fs/promises';
import { dirname } from 'node:path';

import { conversationService } from '../../conversation/conversation.service.js';

import { holdoutDataset } from './holdout.dataset.js';
import { evaluateCase } from './holdout.evaluator.js';

import type { HoldoutCase, HoldoutResult, HoldoutRun } from './holdout.types.js';

const MODEL = 'nvidia/nemotron-3.5-lightning-30b-a3b' as const;

const VERSION = 'V7.2.1';

const MAX_CONSECUTIVE_FAILURES = 3;

export class HoldoutBenchmarkService {
  async run(outputPath: string, caseIds?: string[]): Promise<HoldoutRun> {
    const dataset = this.selectDataset(caseIds);

    const run: HoldoutRun = {
      version: VERSION,
      model: MODEL,
      mode: 'bilingual',
      level: 'B1',
      startedAt: new Date().toISOString(),
      finishedAt: null,
      expectedTotal: dataset.length,
      results: [],
    };

    let consecutiveFailures = 0;

    await mkdir(dirname(outputPath), {
      recursive: true,
    });

    await this.save(outputPath, run);

    for (const [index, test] of dataset.entries()) {
      console.log(`[${index + 1}/${dataset.length}] ` + `${test.id} - ${test.category}`);

      console.log(`Input: ${test.message}`);

      const result = await this.execute(test);

      run.results.push(result);

      const evaluation = evaluateCase(result);

      if (result.response === null) {
        consecutiveFailures++;
      } else {
        consecutiveFailures = 0;
      }

      console.log(`Result: ${evaluation.automatedPassed ? 'PASS' : 'FAIL'}`);

      console.log(`Latency: ${result.wallTimeMs} ms`);

      if (result.error) {
        console.log(`Error: ${result.error}`);
      }

      if (result.response?.validationError) {
        console.log(`Validation: ${result.response.validationError}`);
      }

      console.log('');

      await this.save(outputPath, run);

      if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
        console.warn('Benchmark stopped after consecutive request failures.');

        console.warn(`Partial results saved to ${outputPath}`);

        return run;
      }
    }

    run.finishedAt = new Date().toISOString();

    await this.save(outputPath, run);

    return run;
  }

  private async execute(test: HoldoutCase): Promise<HoldoutResult> {
    const startedAt = performance.now();

    try {
      const response = await conversationService.generate({
        model: MODEL,
        message: test.message,
        mode: 'bilingual',
        level: 'B1',
        history: test.history ?? [],
      });

      return {
        test,
        response,
        error: null,
        wallTimeMs: Math.round(performance.now() - startedAt),
      };
    } catch (error: unknown) {
      return {
        test,
        response: null,
        error: error instanceof Error ? error.message : String(error),

        wallTimeMs: Math.round(performance.now() - startedAt),
      };
    }
  }

  private selectDataset(caseIds?: string[]): HoldoutCase[] {
    if (!caseIds?.length) {
      return holdoutDataset;
    }

    const unknown = caseIds.filter((id) => !holdoutDataset.some((test) => test.id === id));

    if (unknown.length > 0) {
      throw new Error(`Unknown holdout cases: ${unknown.join(', ')}`);
    }

    const selected = new Set(caseIds);

    return holdoutDataset.filter((test) => selected.has(test.id));
  }

  private async save(outputPath: string, run: HoldoutRun): Promise<void> {
    const temporaryPath = `${outputPath}.tmp`;

    await writeFile(temporaryPath, JSON.stringify(run, null, 4), 'utf8');

    await rename(temporaryPath, outputPath);
  }
}

export const holdoutBenchmarkService = new HoldoutBenchmarkService();
