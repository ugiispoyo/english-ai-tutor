import type { CompactResponse } from '../conversation/conversation.compact.schema.js';

import type { ContextualGrammarResult } from './grammar.context.js';

import { normalizeCorrectionText as normalize } from './grammar.correction-consistency.js';

type Edit = CompactResponse['edits'][number];

interface Candidate {
  replacement: string;

  edits: Edit[];

  allowUnchangedFix?: boolean;

  naturalAlternative?: boolean;
}

interface ProtectionRule {
  id: string;

  contextId: string;

  pattern: RegExp;

  candidates: (match: RegExpExecArray) => Candidate[];
}

export interface ContextualProtectionResult {
  data: CompactResponse;

  status: 'unchanged' | 'protected';

  protectionId: string | null;

  naturalAlternative: string | null;

  warnings: string[];
}

// ==========================================
// 1. CANDIDATE FACTORY
// ==========================================

function candidate(
  replacement: string,
  from: string,
  to: string,
  options: Pick<Candidate, 'allowUnchangedFix' | 'naturalAlternative'> = {},
): Candidate {
  return {
    replacement,

    edits: [
      {
        from,
        to,
      },
    ],

    ...options,
  };
}

// ==========================================
// 2. CONTEXTUAL PROTECTION RULES
// ==========================================

const rules: readonly ProtectionRule[] = [
  // ========================================
  // GP002 — SAW AS A NOUN MODIFIER
  // ========================================

  {
    id: 'GP002',

    contextId: 'GC001',

    pattern: new RegExp(
      '^(?:(?:I|You|We|They) have|(?:He|She|It) has|' +
        '(?:I|You|He|She|It|We|They) had) ' +
        '(saw) (?:blades|teeth|parts)[.!]?$',
      'd',
    ),

    candidates: () => [
      candidate('seen', 'saw', 'seen'),

      candidate('saws', 'saw', 'saws', {
        allowUnchangedFix: true,
      }),
    ],
  },

  // ========================================
  // GP003 — WORKS AS A PLURAL NOUN
  // ========================================

  {
    id: 'GP003',

    contextId: 'GC002',

    pattern: /^(?:I|You|He|She|We|They) did (works of charity)[.!]?$/d,

    candidates: () => [
      // NEW: false correction from actual LS012
      
      candidate('work of charity', 'works', 'work'),

      // Variant 1:
      // Model reports the complete phrase replacement.

      candidate(
        'charity work',

        'works of charity',

        'charity work',

        {
          naturalAlternative: true,
        },
      ),

      // Variant 2:
      // Model reports only the noun replacement,
      // but the full fix contains the phrase rewrite.

      candidate(
        'charity work',

        'works',

        'work',

        {
          naturalAlternative: true,
        },
      ),
    ],
  },

  // ========================================
  // GP004 — WILL EXPRESSING WILLINGNESS
  // ========================================

  {
    id: 'GP004',

    contextId: 'GC003',

    pattern: new RegExp(
      '^If you (will help) (?:me|us), (?:we|I) can ' +
        '(?:finish|start) (?:earlier|early|today)[.!]?$',
      'd',
    ),

    candidates: () => [
      candidate('help', 'will help', 'help'),

      candidate('help', 'you will', 'you'),

      candidate('help', 'you will help', 'you help'),
    ],
  },

  // ========================================
  // GP005 — SPECIALIZED LEGAL PLURAL
  // ========================================

  {
    id: 'GP005',

    contextId: 'GC004',

    pattern: new RegExp(
      '^The (informations are) ' +
        '(?:pending before|filed in|filed with) ' +
        'the (?:court|magistrate)[.!]?$',
      'd',
    ),

    candidates: () => [
      candidate('information is', 'informations are', 'information is'),

      candidate('information is', 'informations', 'information'),

      {
        replacement: 'information is',

        edits: [
          {
            from: 'informations',
            to: 'information',
          },
          {
            from: 'are',
            to: 'is',
          },
        ],
      },
    ],
  },

  // ========================================
  // GP006 — SINCE + TIME EXPRESSION + AGO
  // ========================================

  {
    id: 'GP006',

    contextId: 'GC005',

    pattern: new RegExp(
      '^(?:(?:I|You|We|They) have|(?:He|She|It) has) ' +
        '(?:lived|worked|stayed|studied) (?:here|there) ' +
        '(since ((?:one|1) (?:day|week|month|year)|' +
        '(?:two|three|four|five|six|seven|eight|nine|ten|[2-9]|[1-9]\\d+) ' +
        '(?:days|weeks|months|years)) ago)[.!]?$',
      'd',
    ),

    candidates: (match) => [
      candidate(`for ${match[2]}`, match[1], `for ${match[2]}`, {
        naturalAlternative: true,
      }),
    ],
  },

  // ========================================
  // GP007 — NEITHER OF + PLURAL AGREEMENT
  // ========================================

  {
    id: 'GP007',

    contextId: 'GC006',

    pattern: new RegExp(
      '^Neither of the ' +
        '(?:answers|options|statements|choices|solutions) ' +
        '(are) (?:correct|valid|acceptable|available|suitable)[.!]?$',
      'd',
    ),

    candidates: () => [candidate('is', 'are', 'is')],
  },
];

// ==========================================
// 3. EXACT EDIT MATCHING
// ==========================================

function sameEdits(actual: Edit[], expected: Edit[]): boolean {
  const keys = (edits: Edit[]) =>
    edits.map(({ from, to }) => JSON.stringify([normalize(from), normalize(to)])).sort();

  return JSON.stringify(keys(actual)) === JSON.stringify(keys(expected));
}

// ==========================================
// 4. CONTEXTUAL RESPONSE GUARD
// ==========================================

export function applyContextualGrammarProtection(
  data: CompactResponse,

  context?: ContextualGrammarResult,
): ContextualProtectionResult {
  const unchanged: ContextualProtectionResult = {
    data,

    status: 'unchanged',

    protectionId: null,

    naturalAlternative: null,

    warnings: [],
  };

  // Do not override independent grammar errors.

  if (
    !context ||
    data.lang !== 'en' ||
    data.correct !== false ||
    !data.fix ||
    context.detection.status === 'skipped' ||
    context.detection.status === 'incorrect' ||
    context.detection.errors.length > 0
  ) {
    return unchanged;
  }

  const original = normalize(context.detection.original);

  const fix = normalize(data.fix);

  for (const rule of rules) {
    // A matching context hint is required.

    if (!context.hints.some((hint) => hint.id === rule.contextId)) {
      continue;
    }

    // Validate the entire original sentence.

    const match = rule.pattern.exec(original);

    const span = match?.indices?.[1];

    if (!match || !span) {
      continue;
    }

    for (const item of rule.candidates(match)) {
      // Reconstruct the complete expected fix.

      const expectedFix = original.slice(0, span[0]) + item.replacement + original.slice(span[1]);

      // Both edits and full correction must match.

      if (
        !sameEdits(data.edits, item.edits) ||
        (fix !== expectedFix && !(item.allowUnchangedFix && fix === original))
      ) {
        continue;
      }

      // The model incorrectly rejected a valid
      // contextual construction.

      return {
        data: {
          ...data,

          correct: true,

          fix: null,

          why: '',

          edits: [],

          // Remove the old reply because it may
          // contain the false grammar assumption.

          reply: 'Could you tell me more?',
        },

        status: 'protected',

        protectionId: rule.id,

        naturalAlternative: item.naturalAlternative ? expectedFix : null,

        warnings: [`False correction prevented: ${rule.id}`],
      };
    }
  }

  return unchanged;
}
