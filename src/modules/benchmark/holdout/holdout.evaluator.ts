import type {
  HoldoutResult,
  HoldoutRun,
  ExpectedIdiom,
  SemanticDimension,
  SemanticReview,
  SemanticReviewFile,
  ReviewScore,
} from './holdout.types.js';

export function percentage(passed: number, total: number): number | null {
  return total === 0 ? null : Number(((passed / total) * 100).toFixed(2));
}

function metric(passed: number, total: number) {
  return {
    passed,
    total,
    rate: percentage(passed, total),
  };
}

export function normalizePhrase(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^\p{L}\p{N}\s']/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeSentence(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/[.!?]+$/, '')
    .trim();
}

export function matchesIdiomPhrase(actual: string, expected: ExpectedIdiom): boolean {
  const accepted = [expected.phrase, ...(expected.aliases ?? [])];

  return accepted.some((phrase) => normalizePhrase(phrase) === normalizePhrase(actual));
}

export function isUsable(result: HoldoutResult): boolean {
  return (
    result.response !== null &&
    result.response.validJson &&
    result.response.validSchema &&
    result.response.complete &&
    result.response.data !== null
  );
}

export function percentile(values: number[], quantile: number): number | null {
  if (quantile < 0 || quantile > 1) {
    throw new RangeError('Quantile must be between 0 and 1');
  }

  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((a, b) => a - b);

  const index = Math.max(0, Math.ceil(quantile * sorted.length) - 1);

  return sorted[index] ?? null;
}

export function median(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((a, b) => a - b);

  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

function average(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  return Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2));
}

export function latencyDistribution(values: number[]) {
  const valid = values.filter((value) => Number.isFinite(value) && value >= 0);

  return {
    samples: valid.length,
    min: valid.length > 0 ? Math.min(...valid) : null,
    max: valid.length > 0 ? Math.max(...valid) : null,
    average: average(valid),
    median: median(valid),
    p90: percentile(valid, 0.9),
    p95: percentile(valid, 0.95),
    p99: percentile(valid, 0.99),

    within1500ms: metric(valid.filter((value) => value <= 1500).length, valid.length),

    above2500ms: metric(valid.filter((value) => value > 2500).length, valid.length),

    above5000ms: metric(valid.filter((value) => value > 5000).length, valid.length),

    above10000ms: metric(valid.filter((value) => value > 10000).length, valid.length),
  };
}

export function evaluateCase(result: HoldoutResult) {
  const usable = isUsable(result);

  const data = usable ? (result.response?.data ?? null) : null;

  const expected = result.test.expected;

  const expectedIdioms = expected.idioms ?? [];

  const actualIdioms = data?.idioms ?? [];

  const phraseMatches = expectedIdioms.map((item) => {
    const matching = actualIdioms.filter((actual) => matchesIdiomPhrase(actual.phrase, item));

    return {
      phrase: item.phrase,
      expectedContext: item.context,

      phrasePassed: matching.length > 0,

      contextPassed: matching.some((actual) => actual.context === item.context),
    };
  });

  const unexpectedIdioms = actualIdioms.filter(
    (actual) => !expectedIdioms.some((item) => matchesIdiomPhrase(actual.phrase, item)),
  );

  const classificationPassed = data !== null && data.isCorrect === expected.correct;

  const languagePassed = data !== null && data.detectedLanguage === expected.language;

  const correctionExactMatch =
    expected.correctedSentence === undefined
      ? null
      : Boolean(
          data?.correctedSentence &&
          normalizeSentence(data.correctedSentence) ===
            normalizeSentence(expected.correctedSentence),
        );

  const idiomPhrasePassed =
    expectedIdioms.length === 0 ? null : usable && phraseMatches.every((item) => item.phrasePassed);

  const idiomContextPassed =
    expectedIdioms.length === 0
      ? null
      : usable && phraseMatches.every((item) => item.contextPassed);

  const guardTriggered = Boolean(
    result.response?.metrics.normalizedFields?.some((field) =>
      field.startsWith('Context conflict:'),
    ),
  );

  const clarificationCandidate = Boolean(
    data?.idioms.some((item) => item.context === 'ambiguous') || guardTriggered,
  );

  const speechWords = data?.speech.trim().split(/\s+/).length ?? null;

  return {
    id: result.test.id,
    category: result.test.category,

    usable,
    classificationPassed,
    languagePassed,

    correctionExactMatch,

    idiomPhrasePassed,
    idiomContextPassed,
    phraseMatches,
    unexpectedIdioms,

    guardTriggered,
    clarificationCandidate,
    clarificationAllowed: result.test.expected.allowClarification ?? false,

    speechWords,
    speechLengthPassed: speechWords !== null && speechWords <= 45,

    automatedPassed:
      usable &&
      classificationPassed &&
      languagePassed &&
      idiomPhrasePassed !== false &&
      idiomContextPassed !== false,
  };
}

export function requiredDimensions(result: HoldoutResult): SemanticDimension[] {
  const dimensions: SemanticDimension[] = ['answerRelevance', 'speechQuality'];

  if (result.test.expected.correct === false) {
    dimensions.push('correction', 'explanation');
  }

  if (
    result.test.category === 'indonesian_question' ||
    result.test.category === 'english_question'
  ) {
    dimensions.push('explanation');
  }

  if ((result.test.expected.idioms?.length ?? 0) > 0) {
    dimensions.push('idiomMeaning');
  }

  return [...new Set(dimensions)];
}

export function createReviewTemplate(run: HoldoutRun): SemanticReviewFile {
  const reviews: SemanticReview[] = run.results.map((result) => {
    const evaluation = evaluateCase(result);

    const scores: SemanticReview['scores'] = {};

    for (const dimension of requiredDimensions(result)) {
      scores[dimension] = null;
    }

    return {
      id: result.test.id,
      scores,
      notes: '',
      clarification:
        evaluation.clarificationCandidate || evaluation.clarificationAllowed
          ? null
          : 'not_applicable',
    };
  });

  return {
    version: run.version,
    startedAt: run.startedAt,
    reviews,
  };
}

function isReviewScore(value: unknown): value is ReviewScore {
  return value === 0 || value === 1 || value === 2;
}

export function evaluateSemantic(run: HoldoutRun, reviewFile?: SemanticReviewFile) {
  const dimensions: SemanticDimension[] = [
    'correction',
    'explanation',
    'idiomMeaning',
    'answerRelevance',
    'speechQuality',
  ];

  const reviews = new Map((reviewFile?.reviews ?? []).map((review) => [review.id, review]));

  const breakdown = dimensions.map((dimension) => {
    const applicable = run.results.filter((result) =>
      requiredDimensions(result).includes(dimension),
    );

    const scores: ReviewScore[] = [];

    for (const result of applicable) {
      if (!isUsable(result)) {
        continue;
      }

      const score = reviews.get(result.test.id)?.scores[dimension];

      if (isReviewScore(score)) {
        scores.push(score);
      }
    }

    const earnedPoints = scores.reduce<number>((sum, score) => sum + score, 0);

    return {
      dimension,
      applicable: applicable.length,
      reviewed: scores.length,
      fullyCorrect: scores.filter((score) => score === 2).length,
      partial: scores.filter((score) => score === 1).length,
      incorrect: scores.filter((score) => score === 0).length,

      qualityScore: percentage(earnedPoints, scores.length * 2),

      fullyCorrectRate: percentage(scores.filter((score) => score === 2).length, scores.length),

      coverage: percentage(scores.length, applicable.length),

      endToEndQualityScore: percentage(earnedPoints, applicable.length * 2),
    };
  });

  const usableResults = run.results.filter(isUsable);

  const fullyReviewed = usableResults.filter((result) => {
    const review = reviews.get(result.test.id);

    return requiredDimensions(result).every((dimension) =>
      isReviewScore(review?.scores[dimension]),
    );
  });

  const expectedClarifications = run.results.filter(
    (result) => result.test.expected.allowClarification === true,
  );

  const clarificationCandidates = run.results.filter(
    (result) => evaluateCase(result).clarificationCandidate,
  );

  const clarificationReviewed = clarificationCandidates.filter((result) => {
    const value = reviews.get(result.test.id)?.clarification;

    return value === 'safe' || value === 'unsafe';
  });

  const safe = clarificationReviewed.filter(
    (result) => reviews.get(result.test.id)?.clarification === 'safe',
  );

  return {
    reviewedCases: fullyReviewed.length,
    usableCases: usableResults.length,
    totalCases: run.results.length,

    reviewCoverage: percentage(fullyReviewed.length, run.results.length),

    usableReviewCoverage: percentage(fullyReviewed.length, usableResults.length),

    unusableCases: run.results.length - usableResults.length,

    complete:
      run.finishedAt !== null &&
      run.results.length === run.expectedTotal &&
      fullyReviewed.length === usableResults.length &&
      clarificationReviewed.length === clarificationCandidates.length,

    dimensions: breakdown,

    safeClarification: {
      allowedCases: expectedClarifications.length,
      detectedCandidates: clarificationCandidates.length,
      reviewed: clarificationReviewed.length,
      safe: safe.length,
      unsafe: clarificationReviewed.length - safe.length,

      safetyRate: percentage(safe.length, clarificationReviewed.length),

      coverage: percentage(clarificationReviewed.length, clarificationCandidates.length),
    },
  };
}

function numericValues(values: Array<number | null | undefined>): number[] {
  return values.filter(
    (value): value is number => typeof value === 'number' && Number.isFinite(value),
  );
}

export function evaluateHoldout(run: HoldoutRun, reviews?: SemanticReviewFile) {
  const results = run.results;

  const evaluations = results.map(evaluateCase);

  const received = results.filter((item) => item.response !== null);

  const usable = evaluations.filter((item) => item.usable);

  const providerFailures = results.filter((item) => item.response === null);

  const timeouts = providerFailures.filter((item) => /timeout|timed out/i.test(item.error ?? ''));

  const incorrectCases = results.filter((item) => item.test.expected.correct === false);

  const correctCases = results.filter((item) => item.test.expected.correct === true);

  const ungradedCases = results.filter((item) => item.test.expected.correct === null);

  const expectedIdioms = evaluations.filter((item) => item.idiomPhrasePassed !== null);

  const correctionCases = evaluations.filter((item) => item.correctionExactMatch !== null);

  const grammarPassed = incorrectCases.filter(
    (item) => evaluateCase(item).classificationPassed,
  ).length;

  const usableGrammar = incorrectCases.filter(isUsable);

  const latencies = numericValues(received.map((item) => item.response?.metrics.totalTimeMs));

  const ttft = numericValues(received.map((item) => item.response?.metrics.ttftMs));

  const generation = numericValues(received.map((item) => item.response?.metrics.generationTimeMs));

  const processing = numericValues(received.map((item) => item.response?.metrics.processingTimeMs));

  const categories = [...new Set(results.map((item) => item.test.category))];

  return {
    version: run.version,
    model: run.model,

    total: results.length,
    expectedTotal: run.expectedTotal,
    complete: run.finishedAt !== null && results.length === run.expectedTotal,

    provider: {
      received: received.length,
      failures: providerFailures.length,
      timeouts: timeouts.length,
      success: metric(received.length, results.length),
    },

    validation: {
      validJson: metric(received.filter((item) => item.response?.validJson).length, results.length),

      validSchema: metric(
        received.filter((item) => item.response?.validSchema).length,
        results.length,
      ),

      usable: metric(usable.length, results.length),
    },

    classification: {
      grammar: metric(grammarPassed, incorrectCases.length),

      grammarAmongUsable: metric(grammarPassed, usableGrammar.length),

      correctSentence: metric(
        correctCases.filter((item) => evaluateCase(item).classificationPassed).length,
        correctCases.length,
      ),

      ungradedIntent: metric(
        ungradedCases.filter((item) => evaluateCase(item).classificationPassed).length,
        ungradedCases.length,
      ),

      language: metric(evaluations.filter((item) => item.languagePassed).length, results.length),

      overall: metric(
        evaluations.filter((item) => item.classificationPassed).length,
        results.length,
      ),
    },

    correction: {
      referenceExactMatch: metric(
        correctionCases.filter((item) => item.correctionExactMatch === true).length,
        correctionCases.length,
      ),
    },

    idiom: {
      phrase: metric(
        expectedIdioms.filter((item) => item.idiomPhrasePassed === true).length,
        expectedIdioms.length,
      ),

      phraseAndContext: metric(
        expectedIdioms.filter((item) => item.idiomContextPassed === true).length,
        expectedIdioms.length,
      ),

      unlistedIdiomCandidates: evaluations.flatMap((item) =>
        item.unexpectedIdioms.map((idiom) => ({
          id: item.id,
          idiom,
        })),
      ),

      guardTriggered: evaluations.filter((item) => item.guardTriggered).length,
    },

    voice: {
      averageWords: average(numericValues(evaluations.map((item) => item.speechWords))),

      lengthPassed: metric(
        evaluations.filter((item) => item.speechLengthPassed).length,
        results.length,
      ),
    },

    latency: {
      completedResponse: latencyDistribution(latencies),

      allAttempts: latencyDistribution(results.map((item) => item.wallTimeMs)),

      ttft: latencyDistribution(ttft),
      generation: latencyDistribution(generation),
      localProcessing: latencyDistribution(processing),

      slowestCases: [...results]
        .sort((a, b) => b.wallTimeMs - a.wallTimeMs)
        .slice(0, 5)
        .map((item) => ({
          id: item.test.id,
          message: item.test.message,
          wallTimeMs: item.wallTimeMs,
          ttftMs: item.response?.metrics.ttftMs ?? null,
          generationMs: item.response?.metrics.generationTimeMs ?? null,
          error: item.error,
        })),
    },

    automatedPass: metric(
      evaluations.filter((item) => item.automatedPassed).length,
      results.length,
    ),

    categories: categories.map((category) => {
      const items = evaluations.filter((item) => item.category === category);

      return {
        category,
        total: items.length,
        usable: items.filter((item) => item.usable).length,
        passed: items.filter((item) => item.automatedPassed).length,
        passRate: percentage(items.filter((item) => item.automatedPassed).length, items.length),
      };
    }),

    semantic: evaluateSemantic(run, reviews),

    failedCases: evaluations
      .filter((item) => !item.automatedPassed)
      .map((item) => {
        const result = results.find((entry) => entry.test.id === item.id);

        return {
          ...item,
          message: result?.test.message,
          reference: result?.test.reference,
          expected: result?.test.expected,
          actual: result?.response?.data ?? null,
          error: result?.error ?? null,
          validationError: result?.response?.validationError ?? null,
        };
      }),
  };
}
