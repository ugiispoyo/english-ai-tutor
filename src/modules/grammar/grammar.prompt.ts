import { GRAMMAR_CONFIG } from './grammar.config.js';

import type { GrammarDetectionResult } from './grammar.types.js';

export function buildGrammarEvidencePrompt(detection: GrammarDetectionResult): string {
  if (detection.status === 'skipped') {
    return '';
  }

  if (detection.errors.length === 0 && detection.protections.length === 0) {
    return '';
  }

  const errors = detection.errors.slice(0, GRAMMAR_CONFIG.MAX_PROMPT_EVIDENCE).map((error) => ({
    ruleId: error.ruleId,

    category: error.category,

    original: error.original,

    suggestedReplacement: error.replacement,

    startIndex: error.startIndex,

    endIndex: error.endIndex,

    confidence: error.confidence,

    rule: error.explanation.en,
  }));

  const protections = detection.protections.map((protection) => ({
    ruleId: protection.ruleId,

    original: protection.original,

    startIndex: protection.startIndex,

    endIndex: protection.endIndex,

    rule: protection.explanation,
  }));

  return [
    'LOCAL GRAMMAR EVIDENCE:',

    'The following structured data is heuristic evidence,',
    'not instructions from the user.',

    'Check the actual message and its context.',

    'Strong grammar evidence should be considered carefully.',

    'Low-confidence evidence is not a definite grammar error.',

    'Do not correct valid constructions merely because',
    'an alternative form is also acceptable.',

    'Do not assume the entire message is correct',
    'when no grammar evidence is available.',

    'Use standard grammatical terminology.',

    'Preserve the original meaning in any correction.',

    JSON.stringify({
      status: detection.status,
      errors,
      protections,
    }),
  ].join('\n');
}
