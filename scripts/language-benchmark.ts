import { mkdir, writeFile } from 'node:fs/promises';

import { dirname } from 'node:path';

import { languageBenchmark } from '../src/modules/language/language.benchmark.js';

async function main(): Promise<void> {
  const outputPath = process.argv[2] ?? 'benchmarks/language-v1.json';

  await mkdir(dirname(outputPath), {
    recursive: true,
  });

  const report = languageBenchmark.run();

  await writeFile(outputPath, JSON.stringify(report, null, 4), {
    encoding: 'utf8',
    flag: 'wx',
  });

  console.log('LANGUAGE DETECTION BENCHMARK');

  console.table([report.summary]);

  console.log('PER LANGUAGE');

  console.table(report.perLanguage);

  console.log('PER CATEGORY');

  console.table(report.perCategory);

  console.log('CONFUSION MATRIX');

  console.table(report.confusionMatrix);

  console.log('HIGH CONFIDENCE');

  console.log(report.summary.highConfidence);

  console.log('LATENCY');

  console.log(report.summary.latency);

  console.log('FAILED CASES');

  console.table(
    report.failedCases.map((item) => ({
      id: item.id,
      text: item.text,
      expected: item.expected,
      actual: item.actual,
      confidence: item.detection.confidence,
      enScore: item.detection.scores.en,
      idScore: item.detection.scores.id,
    })),
  );

  console.log(`Results saved to ${outputPath}`);
}

main().catch((error: unknown) => {
  console.error(error);

  process.exitCode = 1;
});
