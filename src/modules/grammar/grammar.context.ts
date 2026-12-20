import { GRAMMAR_CONFIG } from './grammar.config.js';

import type { GrammarDetectionResult, GrammarEvidence } from './grammar.types.js';

interface ContextRule {
  id: string;

  ruleId: string | null;

  pattern: RegExp;

  guidance: string;
}

export interface GrammarContextHint {
  id: string;

  ruleId: string | null;

  construction: string;

  startIndex: number;

  endIndex: number;

  guidance: string;
}

export interface SuppressedGrammarEvidence {
  contextId: string;

  evidence: GrammarEvidence;
}

export interface ContextualGrammarResult {
  detection: GrammarDetectionResult;

  hints: GrammarContextHint[];

  suppressed: SuppressedGrammarEvidence[];
}

// ==========================================
// 1. CONTEXT RULES
// ==========================================

const contextRules: readonly ContextRule[] = [
  {
    id: 'GC001',

    ruleId: 'GR005',

    pattern: /\b(?:have|has|had)\s+(saw)\s+(?:blades|teeth|parts)\b/dgi,

    guidance: 'Saw may be a noun modifying a tool component. Do not assume present perfect.',
  },

  {
    id: 'GC002',

    ruleId: 'GR001',

    pattern: /\bdid\s+(works)\s+of\s+(?:art|charity|mercy|service)\b/dgi,

    guidance: 'Works may be a plural noun and did may be the main verb.',
  },

  {
    id: 'GC003',

    ruleId: 'GR012',

    pattern: /^\s*if\s+you\s+(will)\s+help\s+(?:me|us)\s*,\s*(?:we|i)\s+can\b/dgi,

    guidance: 'Will may express willingness here. Do not remove it automatically.',
  },

  {
    id: 'GC004',

    ruleId: 'GR016',

    pattern: new RegExp(
      '^\\s*the\\s+(informations\\s+are)\\s+(?:pending|filed)\\s+' +
        '(?:before|in|with)\\s+(?:the\\s+)?(?:court|magistrate)\\b',
      'dgi',
    ),

    guidance: 'Informations may be a specialized legal plural. Preserve the legal meaning.',
  },

  {
    id: 'GC005',

    ruleId: 'GR013',

    pattern: new RegExp(
      '\\b(since)\\s+(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten)\\s+' +
        '(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?)\\s+ago\\b',
      'dgi',
    ),

    guidance: 'Since plus a time expression ending in ago can refer to a starting point.',
  },

  {
    id: 'GC006',

    ruleId: null,

    pattern: new RegExp(
      '^\\s*neither of the (?:answers|options|statements|choices|solutions) ' +
        '(is|are) (?:correct|valid|acceptable|available|suitable)[.!]?\\s*$',
      'dgi',
    ),

    guidance: 'Both singular and plural agreement with neither of can be valid.',
  },
];

// ==========================================
// 2. COLLECT CONTEXT HINTS
// ==========================================

function collectHints(input: string): GrammarContextHint[] {
  const hints: GrammarContextHint[] = [];

  for (const rule of contextRules) {
    for (const match of input.matchAll(rule.pattern)) {
      const span = match.indices?.[1];

      if (!span) {
        continue;
      }

      hints.push({
        id: rule.id,

        ruleId: rule.ruleId,

        construction: match[0].trim(),

        startIndex: span[0],

        endIndex: span[1],

        guidance: rule.guidance,
      });
    }
  }

  return hints.sort((a, b) => a.startIndex - b.startIndex);
}

// ==========================================
// 3. FILTER GRAMMAR EVIDENCE
// ==========================================

export function filterGrammarContext(detection: GrammarDetectionResult): ContextualGrammarResult {
  const unchanged: ContextualGrammarResult = {
    detection,

    hints: [],

    suppressed: [],
  };

  const input = detection.original;

  const hasQuotedExample =
    /["“”`]/.test(input) || /(?:^|\s)['‘][^'’]+['’](?=\s|[?.!,;:]|$)/.test(input);

  if (detection.status === 'skipped' || hasQuotedExample) {
    return unchanged;
  }

  const hints = collectHints(input);

  const suppressed: SuppressedGrammarEvidence[] = [];

  const errors = detection.errors.filter((error) => {
    const hint = hints.find(
      (item) =>
        item.ruleId === error.ruleId &&
        item.startIndex === error.startIndex &&
        item.endIndex === error.endIndex &&
        input.slice(error.startIndex, error.endIndex) === error.original,
    );

    if (!hint) {
      return true;
    }

    suppressed.push({
      contextId: hint.id,
      evidence: error,
    });

    return false;
  });

  if (suppressed.length === 0) {
    return {
      detection,
      hints,
      suppressed,
    };
  }

  // Recalculate the effective decision using retained evidence.

  const strong = errors.filter((error) => error.confidence >= GRAMMAR_CONFIG.MIN_RULE_CONFIDENCE);

  const removedStrong = suppressed.some(
    (item) => item.evidence.confidence >= GRAMMAR_CONFIG.MIN_RULE_CONFIDENCE,
  );

  return {
    hints,

    suppressed,

    detection: {
      ...detection,

      errors,

      status: strong.length > 0 ? 'incorrect' : 'uncertain',

      confidence: Math.max(0, ...errors.map((item) => item.confidence)),

      isCorrect: strong.length > 0 ? false : null,

      suggestedSentence: removedStrong ? null : detection.suggestedSentence,
    },
  };
}

// ==========================================
// 4. BUILD CONTEXT PROMPT
// ==========================================

export function buildGrammarContextPrompt(result: ContextualGrammarResult): string {
  if (result.hints.length === 0) {
    return '';
  }

  const contexts = result.hints
    .slice(0, GRAMMAR_CONFIG.MAX_PROMPT_EVIDENCE)
    .map(({ id, construction, guidance }) => ({
      id,
      construction,
      guidance,
    }));

  return [
    'LOCAL GRAMMAR CONTEXT:',

    'These contextual hints are not proof that the whole sentence is correct.',

    'Preserve intended meaning and review other independent errors.',

    JSON.stringify(contexts),
  ].join('\n');
}
