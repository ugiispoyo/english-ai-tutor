import { readFile } from 'node:fs/promises';

function percent(passed, total) {
  return total === 0 ? null : Number(((passed / total) * 100).toFixed(2));
}

function average(values) {
  return values.length === 0
    ? null
    : Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2));
}

function median(values) {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

async function evaluate(filename) {
  const payload = JSON.parse(await readFile(filename, 'utf8'));

  const results = payload.data.results;

  const total = results.length;

  const providerFailures = results.filter((item) => item.response === null);

  const timeouts = providerFailures.filter((item) => /timeout|timed out/i.test(item.error ?? ''));

  const received = results.filter((item) => item.response !== null);

  const usable = received.filter((item) => item.response.validSchema && item.response.complete);

  const schemaFailures = received.filter((item) => !item.response.validSchema);

  const grammarCases = results.filter((item) => item.expectedCorrect === false);

  const usableGrammar = grammarCases.filter(
    (item) => item.response?.validSchema && item.response?.complete,
  );

  const grammarPassed = grammarCases.filter((item) => item.classificationPassed);

  const correctCases = results.filter((item) => item.expectedCorrect === true);

  const usableCorrect = correctCases.filter(
    (item) => item.response?.validSchema && item.response?.complete,
  );

  const correctPassed = correctCases.filter((item) => item.classificationPassed);

  const idiomCases = results.filter((item) => item.idiomPassed !== null);

  const idiomPassed = idiomCases.filter((item) => item.idiomPassed === true);

  const bilingualCases = results.filter((item) => item.category === 'bilingual');

  const latencies = received.map((item) => item.response.metrics.totalTimeMs);

  return {
    file: filename,
    total,

    provider: {
      received: received.length,
      failed: providerFailures.length,
      timeouts: timeouts.length,
      successRate: percent(received.length, total),
    },

    validation: {
      schemaFailures: schemaFailures.length,
      usableResponses: usable.length,

      schemaRateAmongReceived: percent(received.length - schemaFailures.length, received.length),

      endToEndUsableRate: percent(usable.length, total),
    },

    grammar: {
      total: grammarCases.length,
      usable: usableGrammar.length,
      passed: grammarPassed.length,

      endToEndAccuracy: percent(grammarPassed.length, grammarCases.length),

      accuracyAmongUsable: percent(grammarPassed.length, usableGrammar.length),

      coverage: percent(usableGrammar.length, grammarCases.length),
    },

    correctSentence: {
      total: correctCases.length,
      usable: usableCorrect.length,
      passed: correctPassed.length,

      endToEndAccuracy: percent(correctPassed.length, correctCases.length),

      accuracyAmongUsable: percent(correctPassed.length, usableCorrect.length),
    },

    idiom: {
      total: idiomCases.length,
      passed: idiomPassed.length,

      accuracy: percent(idiomPassed.length, idiomCases.length),
    },

    bilingual: {
      total: bilingualCases.length,

      classificationAccuracy: percent(
        bilingualCases.filter((item) => item.classificationPassed).length,
        bilingualCases.length,
      ),
    },

    latency: {
      averageMs: average(latencies),
      medianMs: median(latencies),

      benchmarkWallTimePerAttemptMs:
        total > 0 ? Number((payload.data.summary.totalBenchmarkTimeMs / total).toFixed(2)) : null,
    },

    failedCases: results
      .filter((item) => !item.classificationPassed || item.idiomPassed === false)
      .map((item) => ({
        id: item.id,
        category: item.category,
        message: item.message,

        reason:
          item.response === null
            ? 'PROVIDER_FAILURE'
            : !item.response.validSchema
              ? 'VALIDATION_FAILURE'
              : !item.response.complete
                ? 'INCOMPLETE_RESPONSE'
                : 'CLASSIFICATION_FAILURE',

        error: item.error ?? item.response?.validationError ?? null,
      })),
  };
}

async function main() {
  const files = process.argv.slice(2);

  if (files.length === 0) {
    throw new Error('Provide benchmark JSON files');
  }

  const reports = [];

  for (const file of files) {
    reports.push(await evaluate(file));
  }

  console.log(JSON.stringify(reports, null, 4));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
