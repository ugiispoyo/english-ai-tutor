import { countablePluralNouns, findVerb } from './grammar.lexicon.js';

import type { GrammarCategory, GrammarEvidence, GrammarToken } from './grammar.types.js';

type Replacement = string | ((original: string) => string);

interface ExpansionRule {
  id: string;
  category: GrammarCategory;
  pattern: RegExp;
  replacement: Replacement;
  confidence: number;
  reasonEn: string;
  reasonId: string;
}

const gerunds: Readonly<Record<string, string>> = {
  take: 'taking',
  meet: 'meeting',
  see: 'seeing',
  read: 'reading',
  write: 'writing',
  go: 'going',
  work: 'working',
  visit: 'visiting',
  study: 'studying',
  learn: 'learning',
  speak: 'speaking',
  maintain: 'maintaining',
  manage: 'managing',
  build: 'building',
  fix: 'fixing',
  review: 'reviewing',
  test: 'testing',
  develop: 'developing',
};

const gerundVerbs = Object.keys(gerunds).join('|');

const durationNumbers =
  '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|several|many|a few)';

const pluralNouns = [...countablePluralNouns].join('|');

function preserveCase(original: string, replacement: string): string {
  if (!replacement) {
    return replacement;
  }

  if (original === original.toUpperCase()) {
    return replacement.toUpperCase();
  }

  if (/^[A-Z]/.test(original)) {
    return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  }

  return replacement;
}

function toGerund(original: string): string {
  const words = original.toLowerCase().split(/\s+/);

  const verb = words.at(-1) ?? '';

  return Object.hasOwn(gerunds, verb) ? gerunds[verb] : original;
}

/*
 * Pattern contract:
 *
 * Capture group 1: text before the error.
 * Capture group 2: exact error span.
 *
 * Remaining groups must be non-capturing.
 *
 * Rules are deliberately narrow. Unrecognized
 * constructions are left to the conversation model.
 */
const rules: ExpansionRule[] = [
  // GR013 — Since vs for.
  {
    id: 'GR013',

    category: 'tense',

    pattern: new RegExp(
      '^(\\s*(?:i|you|he|she|we|they)\\s+' +
        '(?:have|has|had)\\s+' +
        '(?:lived|worked|stayed|studied)\\s+' +
        '(?:here|there)\\s+)' +
        '(since)' +
        '(?=\\s+' +
        durationNumbers +
        '\\s+(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?)' +
        '[.!?]?\\s*$)',
      'i',
    ),

    replacement: 'for',

    confidence: 0.96,

    reasonEn: 'Use for with a duration and since with a starting point.',

    reasonId: 'Gunakan for untuk durasi dan since untuk titik awal waktu.',
  },

  // GR014 — Existential subject-verb agreement.
  {
    id: 'GR014',

    category: 'subject_verb_agreement',

    pattern: new RegExp(
      '^(\\s*there\\s+)(is)' + '(?=\\s+(?:too\\s+)?many\\s+' + '(?:' + pluralNouns + ')\\b)',
      'i',
    ),

    replacement: 'are',

    confidence: 0.95,

    reasonEn: 'Use there are with plural countable nouns in standard English.',

    reasonId: 'Gunakan there are dengan kata benda jamak dalam standard English.',
  },

  // GR015 — Suggest + gerund.
  {
    id: 'GR015',

    category: 'verb_complement',

    pattern: new RegExp(
      '^(\\s*(?:i|you|he|she|we|they)\\s+' +
        '(?:suggest|suggests|suggested)\\s+)' +
        '(to\\s+(?:' +
        gerundVerbs +
        '))\\b',
      'i',
    ),

    replacement: toGerund,

    confidence: 0.96,

    reasonEn: 'Use a gerund when suggest directly introduces an action.',

    reasonId: 'Gunakan verb-ing ketika suggest langsung diikuti aktivitas yang disarankan.',
  },

  // GR016 — Uncountable noun pluralization.
  // Advisory because "informations" has specialized legal uses.
  {
    id: 'GR016',

    category: 'quantifier',

    pattern: /^(\s*the\s+)(informations\s+are)\b/i,

    replacement: 'information is',

    confidence: 0.82,

    reasonEn: 'Information is normally uncountable in general English.',

    reasonId: 'Dalam bahasa Inggris umum, information biasanya merupakan uncountable noun.',
  },

  // GR017 — Discuss + direct object.
  // Restrict the object to recognized ordinary topics.
  {
    id: 'GR017',

    category: 'verb_complement',

    pattern:
      // eslint-disable-next-line max-len
      /^(\s*(?:i|you|he|she|we|they)\s+(?:(?:need|want|plan|intend|have)\s+to\s+)?(?:discuss|discusses|discussed)\s+)(about)(?=\s+the\s+(?:deployment\s+strategy|issue|problem|plan|project|proposal|report|requirements|design|budget|results|contract)\b)/i,

    replacement: '',

    confidence: 0.94,

    reasonEn: 'Discuss normally takes its topic as a direct object.',

    reasonId: 'Discuss biasanya langsung diikuti topik pembahasan tanpa preposisi about.',
  },

  // GR018 — Preposition + gerund.
  {
    id: 'GR018',

    category: 'verb_complement',

    pattern:
      // eslint-disable-next-line max-len
      /^(\s*(?:i|you|he|she|we|they)\s+(?:am|is|are|was|were)\s+responsible\s+for\s+)(maintain|manage|develop|fix)(?=\s+(?:the|a|an|our|their|my|your)\b)/i,
    replacement: toGerund,

    confidence: 0.96,

    reasonEn: 'Use a gerund when an action follows the preposition for.',

    reasonId: 'Gunakan verb-ing jika aktivitas mengikuti preposisi for.',
  },

  // GR019 — Be + lexical verb.
  // Advisory: simple present and progressive may differ in meaning.
  {
    id: 'GR019',

    category: 'verb_complement',

    pattern:
      // eslint-disable-next-line max-len
      /^(\s*(?:he|she|it)\s+)(is\s+(?:work|study|play|go))(?=\s+(?:every\s+day|every\s+morning|every\s+evening|every\s+week)[.!?]?\s*$)/i,

    replacement: (original) => {
      const verb = original.toLowerCase().split(/\s+/).at(-1);

      return verb ? (findVerb(verb)?.thirdPerson ?? original) : original;
    },

    confidence: 0.8,

    reasonEn: 'A habitual action normally uses the simple present rather than be plus a base verb.',

    reasonId:
      // eslint-disable-next-line max-len
      'Aktivitas rutin biasanya menggunakan simple present, bukan be diikuti kata kerja bentuk dasar.',
  },

  // GR020 — Enjoy + gerund.
  {
    id: 'GR020',

    category: 'verb_complement',

    pattern: new RegExp(
      '^(\\s*(?:i|you|he|she|we|they)\\s+' +
        '(?:enjoy|enjoys|enjoyed)\\s+)' +
        '(to\\s+(?:' +
        gerundVerbs +
        '))\\b',
      'i',
    ),

    replacement: toGerund,

    confidence: 0.96,

    reasonEn: 'Use a gerund after enjoy when describing an activity.',

    reasonId: 'Gunakan verb-ing setelah enjoy ketika menjelaskan suatu aktivitas.',
  },

  // GR021 — Trailing past-time marker.
  // Advisory because historical present can be intentional.
  {
    id: 'GR021',

    category: 'tense',

    pattern:
      // eslint-disable-next-line max-len
      /^(\s*(?:i|you|he|she|we|they)\s+)(have|has)(?=\s+a\s+(?:meeting|class|lesson|discussion|conversation)\s+(?:yesterday|last\s+(?:night|week|month|year))[.!?]?\s*$)/i,

    replacement: 'had',

    confidence: 0.8,

    reasonEn: 'A completed event at an explicit past time normally uses the past tense.',

    reasonId: 'Kejadian yang selesai pada waktu lampau biasanya menggunakan bentuk past tense.',
  },

  // GR022 — Double comparative.
  // Only inspect predicative comparative constructions.
  {
    id: 'GR022',

    category: 'verb_complement',

    pattern:
      // eslint-disable-next-line max-len
      /^(\s*[^.!?,;:]+\s+(?:am|is|are|was|were|seems?|looks?)\s+)(more)(?=\s+(?:better|worse)(?:\s+than\b|[.!?]?\s*$))/i,

    replacement: '',

    confidence: 0.96,

    reasonEn: 'Better and worse are already comparative forms.',

    reasonId: 'Better dan worse sudah merupakan bentuk comparative sehingga tidak memerlukan more.',
  },

  // GR023 — Married + preposition.
  // Advisory because context determines the intended relationship.
  {
    id: 'GR023',

    category: 'verb_complement',

    pattern:
      // eslint-disable-next-line max-len
      /^(\s*(?:i|you|he|she|we|they)\s+(?:am|is|are|was|were)\s+married\s+)(with)(?=\s+(?:him|her|me|you|them)[.!?]?\s*$)/i,

    replacement: 'to',

    confidence: 0.82,

    reasonEn: 'Use married to when referring to a spouse.',

    reasonId: 'Gunakan married to ketika menyatakan hubungan dengan pasangan.',
  },

  // GR024 — Want + object + infinitive.
  {
    id: 'GR024',

    category: 'verb_complement',

    pattern: new RegExp(
      '^(\\s*(?:i|you|he|she|we|they)\\s+' +
        '(?:want|wants|wanted)\\s+)' +
        '(that\\s+(?:i|you|he|she|we|they)\\s+' +
        '(?:' +
        gerundVerbs +
        '|help|call|come|finish|start|stay|wait))\\b',
      'i',
    ),

    replacement: (original) => {
      const words = original.toLowerCase().split(/\s+/);

      const pronoun = words[1];

      const verb = words[2];

      const objects: Readonly<Record<string, string>> = {
        i: 'me',
        you: 'you',
        he: 'him',
        she: 'her',
        we: 'us',
        they: 'them',
      };

      if (!pronoun || !verb) {
        return original;
      }

      const object = objects[pronoun];

      if (!object) {
        return original;
      }

      return `${object} to ${verb}`;
    },

    confidence: 0.94,

    reasonEn: 'Use want plus an object and a to-infinitive for a desired action by someone.',

    reasonId:
      // eslint-disable-next-line max-len
      'Gunakan want + object + to-infinitive untuk menyatakan tindakan yang diinginkan dari seseorang.',
  },
];

export function collectExpansionEvidence(input: string): GrammarEvidence[] {
  const evidence: GrammarEvidence[] = [];

  for (const rule of rules) {
    const match = rule.pattern.exec(input);

    if (!match || !match[2]) {
      continue;
    }

    const original = match[2];

    const startIndex = match.index + match[1].length;

    const endIndex = startIndex + original.length;

    const rawReplacement =
      typeof rule.replacement === 'function' ? rule.replacement(original) : rule.replacement;

    const replacement = preserveCase(original, rawReplacement);

    if (original === replacement) {
      continue;
    }

    evidence.push({
      ruleId: rule.id,

      category: rule.category,

      original,

      replacement,

      startIndex,

      endIndex,

      confidence: rule.confidence,

      explanation: {
        en: rule.reasonEn,

        id: rule.reasonId,
      },
    });
  }

  return evidence;
}

/*
 * Narrow ambiguity exceptions for existing V1 rules.
 *
 * A verb dictionary can also contain forms that function
 * as nouns. Avoid definite corrections in recognized
 * noun constructions.
 *
 * Original V1 behavior is preserved by applying these
 * exceptions exclusively in V1.1.
 */
export function filterLegacyAmbiguities(
  evidence: GrammarEvidence[],
  tokens: GrammarToken[],
): GrammarEvidence[] {
  return evidence.filter((item) => {
    const index = tokens.findIndex((token) => token.startIndex === item.startIndex);

    if (index < 0) {
      return true;
    }

    const original = tokens[index].normalized;

    const next = tokens[index + 1]?.normalized;

    const afterNext = tokens[index + 2]?.normalized;

    // "I have saw blades."
    // Saw is a noun modifying blades.
    if (
      item.ruleId === 'GR005' &&
      original === 'saw' &&
      (next === 'blades' || next === 'teeth' || next === 'parts')
    ) {
      return false;
    }

    // "I did works of charity."
    // Works is used as a plural noun.
    if (
      item.ruleId === 'GR001' &&
      original === 'works' &&
      next === 'of' &&
      (afterNext === 'art' ||
        afterNext === 'charity' ||
        afterNext === 'mercy' ||
        afterNext === 'service')
    ) {
      return false;
    }

    return true;
  });
}
