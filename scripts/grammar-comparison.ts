import { mkdir, writeFile } from 'node:fs/promises';

import { dirname } from 'node:path';

import { runGrammarComparison } from '../src/modules/grammar/grammar.comparison.js';

async function main(): Promise<void> {
  const outputPath = process.argv[2] ?? 'benchmarks/grammar-comparison-v1-v1.1.json';

  await mkdir(dirname(outputPath), {
    recursive: true,
  });

  const report = runGrammarComparison();

  await writeFile(
    outputPath,

    JSON.stringify(report, null, 4),

    {
      encoding: 'utf8',
      flag: 'wx',
    },
  );

  console.log('\nGRAMMAR ENGINE V1 VS V1.1');

  for (const [name, suite] of Object.entries(report.suites)) {
    console.log(`\nSUITE: ${name.toUpperCase()}`);

    const versions = [suite.baseline.summary, suite.expansion.summary];

    console.table(
      versions.map((item) => ({
        version: item.version,

        total: item.total,

        detected: item.truePositive,

        falsePositive: item.falsePositive,

        falseNegative: item.falseNegative,

        precision: item.errorPrecision,

        recall: item.errorRecall,

        evidenceRecall: item.evidenceRecall,

        advisoryOnly: item.advisoryOnly,

        falseCorrectionRate: item.falseCorrectionRate,

        exactCorrection: item.exactCorrectionAmongDetected,

        coverage: item.decisionCoverage,

        averageMs: item.averageLatencyMs,

        p95Ms: item.p95LatencyMs,
      })),
    );

    console.log('CHANGES');

    console.log(
      JSON.stringify(
        suite.changes,

        null,

        4,
      ),
    );
  }

  console.log('\nEXPANSION RULE COVERAGE');

  console.table(report.ruleCoverage);

  console.log('\nV1.1 FALSE CORRECTIONS');

  const falseCorrections = Object.entries(report.suites).flatMap(([suite, data]) =>
    data.expansion.falseCorrections.map((item) => ({
      suite,

      id: item.test.id,

      text: item.test.text,

      suggestion: item.detection.suggestedSentence,

      rules: item.detection.errors.map((error) => error.ruleId).join(','),
    })),
  );

  console.table(falseCorrections);

  console.log('\nV1.1 REMAINING ORIGINAL MISSED DETECTIONS');

  console.table(
    report.suites.original.expansion.missedDetections.map((item) => ({
      id: item.test.id,

      text: item.test.text,

      status: item.detection.status,

      confidence: item.detection.confidence,

      hasEvidence: item.evidencePresent,

      rules: item.detection.errors.map((error) => error.ruleId).join(','),

      expected: item.test.expectedCorrection,
    })),
  );

  console.log(`\nReport saved: ${outputPath}`);
}

main().catch((error: unknown) => {
  console.error(error);

  process.exitCode = 1;
});
