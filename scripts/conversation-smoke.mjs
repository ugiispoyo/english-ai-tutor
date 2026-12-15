import { mkdir, writeFile } from 'node:fs/promises';

const BASE_URL = 'http://127.0.0.1:5010/api/v1';

async function main() {
  await mkdir('benchmarks', {
    recursive: true,
  });

  const modelResponse = await fetch(`${BASE_URL}/benchmark/conversation/models`, {
    signal: AbortSignal.timeout(5000),
  });

  if (!modelResponse.ok) {
    throw new Error(`Failed to get models: ${modelResponse.status}`);
  }

  const modelPayload = await modelResponse.json();
  const models = modelPayload.data;

  if (!Array.isArray(models)) {
    throw new Error('Invalid model response');
  }

  const results = [];

  console.log('\n========================================');
  console.log(' ENGLISH AI TUTOR - MODEL SMOKE TEST');
  console.log('========================================\n');

  for (const [index, model] of models.entries()) {
    console.log(`[${index + 1}/${models.length}] ${model.name}`);
    console.log(`Model: ${model.id}`);

    try {
      const response = await fetch(`${BASE_URL}/benchmark/conversation`, {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json',
        },

        body: JSON.stringify({
          model: model.id,
          limit: 1,
        }),

        signal: AbortSignal.timeout(60000),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${await response.text()}`);
      }

      const payload = await response.json();

      const summary = payload.data?.summary;
      const test = payload.data?.results?.[0];

      const result = {
        model: model.id,
        name: model.name,

        status: summary?.usableResponses === 1 ? 'PASS' : 'FAIL',

        latencyMs: summary?.averageLatencyMs ?? null,

        ttftMs: summary?.averageTtftMs ?? null,

        validJson: test?.response?.validJson ?? false,

        validSchema: test?.response?.validSchema ?? false,

        grammarPassed: test?.classificationPassed ?? false,

        speechWords: summary?.averageSpeechWords ?? null,

        error: test?.error ?? test?.response?.validationError ?? null,
      };

      results.push(result);

      const filename = model.id.replaceAll('/', '-');

      await writeFile(`benchmarks/smoke-${filename}.json`, JSON.stringify(payload, null, 4));

      console.log(`Status : ${result.status}`);
      console.log(`Latency: ${result.latencyMs ?? 'N/A'} ms`);
      console.log(`TTFT   : ${result.ttftMs ?? 'N/A'} ms`);

      if (result.error) {
        console.log(`Error  : ${result.error}`);
      }

      console.log('');
    } catch (error) {
      results.push({
        model: model.id,
        name: model.name,
        status: 'ERROR',
        latencyMs: null,
        ttftMs: null,
        validJson: false,
        validSchema: false,
        grammarPassed: false,
        speechWords: null,
        error: error instanceof Error ? error.message : String(error),
      });

      console.error(error);
    }
  }

  results.sort((a, b) => {
    if (a.status === 'PASS' && b.status !== 'PASS') {
      return -1;
    }

    if (a.status !== 'PASS' && b.status === 'PASS') {
      return 1;
    }

    return (a.latencyMs ?? Infinity) - (b.latencyMs ?? Infinity);
  });

  console.log('\n========================================');
  console.log(' FINAL RESULTS');
  console.log('========================================\n');

  console.table(
    results.map((item) => ({
      model: item.name,
      status: item.status,
      latency: item.latencyMs,
      ttft: item.ttftMs,
      json: item.validJson,
      grammar: item.grammarPassed,
      words: item.speechWords,
    })),
  );

  await writeFile('benchmarks/conversation-smoke-summary.json', JSON.stringify(results, null, 4));

  console.log('\nBenchmark results saved.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
