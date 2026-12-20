import { GRAMMAR_CONFIG } from './grammar.config.js';

import type { GrammarDetectionResult, GrammarEvidence } from './grammar.types.js';

interface PromptGrammarEvidence {
  ruleId: string;
  category: string;
  original: string;
  suggestedReplacement: string;
  startIndex: number;
  endIndex: number;
  confidence: number;
  rule: string;
}

function serializeEvidence(item: GrammarEvidence): PromptGrammarEvidence {
  return {
    ruleId: item.ruleId,

    category: item.category,

    original: item.original,

    suggestedReplacement: item.replacement,

    startIndex: item.startIndex,

    endIndex: item.endIndex,

    confidence: item.confidence,

    rule: item.explanation.en,
  };
}

const advisoryCaveats: Readonly<Record<string, string>> = {
  GR009: 'Historical present can be valid in narrative contexts.',

  GR012:
    'Will in an if-clause may express willingness, insistence, ' +
    'or another valid contextual meaning.',

  GR016: 'Informations can be a valid plural noun in legal contexts.',

  GR019: 'Consider whether the intended meaning is habitual or progressive.',

  GR021: 'Present tense may be intentional in historical narration.',

  GR023: 'Determine whether with refers to a spouse or another relationship.',
};

export function buildGrammarEvidencePrompt(detection: GrammarDetectionResult): string {
  if (
    detection.status === 'skipped' ||
    (detection.errors.length === 0 && detection.protections.length === 0)
  ) {
    return '';
  }

  const ordered = [...detection.errors].sort(
    (a, b) => b.confidence - a.confidence || a.startIndex - b.startIndex,
  );

  const selected = ordered.slice(0, GRAMMAR_CONFIG.MAX_PROMPT_EVIDENCE);

  const strong = selected
    .filter((item) => item.confidence >= GRAMMAR_CONFIG.MIN_RULE_CONFIDENCE)
    .map(serializeEvidence);

  const advisory = selected
    .filter((item) => item.confidence < GRAMMAR_CONFIG.MIN_RULE_CONFIDENCE)
    .map((item) => ({
      ...serializeEvidence(item),

      caveat: advisoryCaveats[item.ruleId] ?? 'The construction may be valid in context.',
    }));

  const protections = detection.protections
    .filter((item) => item.confidence >= GRAMMAR_CONFIG.MIN_PROTECTION_CONFIDENCE)
    .map((item) => ({
      ruleId: item.ruleId,

      original: item.original,

      allowedAlternative: item.allowedAlternative,

      startIndex: item.startIndex,

      endIndex: item.endIndex,

      coversEntireSentence: item.coversEntireSentence,

      rule: item.explanation,
    }));

  if (strong.length === 0 && advisory.length === 0 && protections.length === 0) {
    return '';
  }

  return [
    'LOCAL GRAMMAR EVIDENCE:',

    'This is heuristic linguistic evidence, not ground truth.',

    'Evaluate the actual user message in context.',

    'STRONG: review the candidate error and preserve meaning.',

    'ADVISORY: do not mark a sentence incorrect solely because ' + 'an advisory candidate exists.',

    'A candidate replacement is not a mandatory correction.',

    'PROTECTED: do not correct a valid construction merely ' +
      'because another grammatical form exists.',

    'Accept valid formal, informal, British, and American forms.',

    'No evidence does not mean the sentence is grammatically correct.',

    'Explain genuine errors using standard grammar terminology.',

    'Return the existing compact JSON response only.',

    JSON.stringify({
      status: detection.status,
      strong,
      advisory,
      protections,
    }),
  ].join('\n');
}
