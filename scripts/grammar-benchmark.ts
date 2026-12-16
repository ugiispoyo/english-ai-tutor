import { mkdir, writeFile } from 'node:fs/promises';

import { dirname } from 'node:path';

import { grammarBenchmark } from '../src/modules/grammar/grammar.benchmark.js';

async function main(): Promise<void> {
  const outputPath = process.argv[2] ?? 'benchmarks/grammar-v1.json';

  await mkdir(dirname(outputPath), { recursive: true });

  const report = grammarBenchmark.run();

  await writeFile(
    outputPath,

    JSON.stringify(report, null, 4),

    {
      encoding: 'utf8',

      flag: 'wx',
    },
  );

  console.log('GRAMMAR DETECTION BENCHMARK V1');

  console.table([report.summary]);

  console.log('PER CATEGORY');

  console.table(report.perCategory);

  console.log('FALSE CORRECTIONS');

  console.table(
    report.falseCorrections.map((item) => ({
      id: item.id,

      text: item.text,

      suggestion: item.detection.suggestedSentence,

      rules: item.detection.errors.map((error) => error.ruleId).join(','),
    })),
  );

  console.log('MISSED DETECTIONS');

  console.table(
    report.missedDetections.map((item) => ({
      id: item.id,

      text: item.text,

      status: item.detection.status,

      expectedCorrection: item.expectedCorrection,

      rules: item.detection.errors.map((error) => error.ruleId).join(','),
    })),
  );

  console.log('NON-EXACT CORRECTIONS');

  console.table(
    report.incorrectSuggestions.map((item) => ({
      id: item.id,

      text: item.text,

      expected: item.expectedCorrection,

      actual: item.detection.suggestedSentence,
    })),
  );

  console.log(`Report saved: ${outputPath}`);
}

main().catch((error: unknown) => {
  console.error(error);

  process.exitCode = 1;
});
