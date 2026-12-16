import {
  findVerb,
  countablePluralNouns,
  uncountableNouns,
  singularSubjects,
} from './grammar.lexicon.js';

import type {
  GrammarCategory,
  GrammarEvidence,
  GrammarProtection,
  GrammarToken,
} from './grammar.types.js';

type RuleEmitter = (
  ruleId: string,
  category: GrammarCategory,
  token: GrammarToken,
  replacement: string,
  reasonEn: string,
  reasonId: string,
  confidence?: number,
) => void;

function preserveCase(original: string, replacement: string): string {
  if (original === original.toUpperCase()) {
    return replacement.toUpperCase();
  }

  if (/^[A-Z]/.test(original)) {
    return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  }

  return replacement;
}

const doAuxiliaries = new Set(['do', 'does', 'did', "don't", "doesn't", "didn't"]);

const modalVerbs = new Set([
  'can',
  'could',
  'will',
  'would',
  'should',
  'must',
  'might',
  'may',
  'shall',
  "can't",
  "couldn't",
  "won't",
  "wouldn't",
  "shouldn't",
  "mustn't",
]);

const perfectAuxiliaries = new Set(['have', 'has', 'had', "haven't", "hasn't", "hadn't"]);

const interveningWords = new Set(['not', 'never', 'already', 'just', 'ever', 'really', 'always']);

const vowelSoundWords = new Set([
  'apple',
  'orange',
  'egg',
  'idea',
  'umbrella',
  'hour',
  'honest',
  'engineer',
  'office',
  'answer',
  'old',
]);

const consonantSoundWords = new Set([
  'car',
  'book',
  'house',
  'laptop',
  'teacher',
  'student',
  'dog',
  'cat',
  'university',
  'user',
  'European'.toLowerCase(),
  'new',
]);

function nextVerbIndex(tokens: GrammarToken[], start: number): number {
  let index = start;

  while (index < tokens.length && interveningWords.has(tokens[index].normalized)) {
    index++;
  }

  return index;
}

function applyAuxiliaryRules(tokens: GrammarToken[], emit: RuleEmitter): void {
  for (let i = 0; i < tokens.length - 1; i++) {
    const auxiliary = tokens[i].normalized;

    const isDo = doAuxiliaries.has(auxiliary);

    const isModal = modalVerbs.has(auxiliary);

    if (!isDo && !isModal) {
      continue;
    }

    // Conservative: only inspect auxiliaries following
    // explicit pronoun subjects.
    const previous = tokens[i - 1]?.normalized;

    if (!previous || !/^(i|you|he|she|it|we|they)$/.test(previous)) {
      continue;
    }

    const index = nextVerbIndex(tokens, i + 1);

    const target = tokens[index];

    if (!target) {
      continue;
    }

    const verb = findVerb(target.normalized);

    if (!verb || target.normalized === verb.base) {
      continue;
    }

    emit(
      isDo ? 'GR001' : 'GR002',

      isDo ? 'auxiliary' : 'modal',

      target,

      verb.base,

      isDo
        ? 'Use the base verb after do, does, or did.'
        : 'Use the base verb after a modal auxiliary.',

      isDo
        ? 'Gunakan kata kerja bentuk dasar (V1) setelah do, does, atau did.'
        : 'Gunakan kata kerja bentuk dasar (V1) setelah modal verb.',

      0.97,
    );
  }
}

function applySubjectVerbRules(tokens: GrammarToken[], emit: RuleEmitter): void {
  const first = tokens[0]?.normalized;

  if (!first) {
    return;
  }

  let subjectType: 'singular' | 'plural' | null = null;

  let verbIndex = 1;

  if (/^(he|she|it)$/.test(first)) {
    subjectType = 'singular';
  } else if (/^(i|you|we|they)$/.test(first)) {
    subjectType = 'plural';
  } else if (
    /^(my|your|his|her|our|their|the)$/.test(first) &&
    singularSubjects.has(tokens[1]?.normalized ?? '')
  ) {
    subjectType = 'singular';

    verbIndex = 2;
  }

  if (!subjectType) {
    return;
  }

  const target = tokens[verbIndex];

  if (!target) {
    return;
  }

  const verb = findVerb(target.normalized);

  if (!verb) {
    return;
  }

  if (
    subjectType === 'singular' &&
    target.normalized === verb.base &&
    verb.base !== verb.thirdPerson &&
    verb.base !== verb.past
  ) {
    emit(
      'GR003',
      'subject_verb_agreement',
      target,
      verb.thirdPerson,
      'A third-person singular subject takes a singular present-tense verb.',
      // eslint-disable-next-line max-len
      'Subjek orang ketiga tunggal menggunakan bentuk kata kerja present dengan -s/-es atau bentuk khusus seperti has.',
      0.96,
    );
  }

  if (
    subjectType === 'plural' &&
    target.normalized === verb.thirdPerson &&
    verb.thirdPerson !== verb.base
  ) {
    emit(
      'GR003',
      'subject_verb_agreement',
      target,
      verb.base,
      'Use the base present-tense verb with I, you, we, or they.',
      'Gunakan bentuk dasar kata kerja simple present dengan subjek I, you, we, atau they.',
      0.96,
    );
  }
}

function applyBeRules(tokens: GrammarToken[], emit: RuleEmitter): void {
  const subject = tokens[0]?.normalized;

  const target = tokens[1];

  if (!subject || !target) {
    return;
  }

  const be = target.normalized;

  if (!/^(am|is|are|was|were)$/.test(be)) {
    return;
  }

  let replacement: string | null = null;

  if (/^(am|is|are)$/.test(be)) {
    if (subject === 'i') {
      replacement = 'am';
    } else if (/^(he|she|it)$/.test(subject)) {
      replacement = 'is';
    } else if (/^(you|we|they)$/.test(subject)) {
      replacement = 'are';
    }
  }

  // Only enforce the unambiguous plural past cases.
  // Do not change "I were" or "he were" automatically,
  // because they may belong to subjunctive constructions.
  if (be === 'was' && /^(you|we|they)$/.test(subject)) {
    replacement = 'were';
  }

  if (replacement && replacement !== be) {
    emit(
      'GR004',
      'subject_verb_agreement',
      target,
      replacement,
      'The form of be must agree with its subject.',
      'Bentuk kata kerja be harus sesuai dengan subjeknya.',
      0.97,
    );
  }
}

function applyPerfectRules(tokens: GrammarToken[], emit: RuleEmitter): void {
  for (let i = 1; i < tokens.length - 1; i++) {
    const auxiliary = tokens[i].normalized;

    const subject = tokens[i - 1].normalized;

    if (!perfectAuxiliaries.has(auxiliary) || !/^(i|you|he|she|it|we|they)$/.test(subject)) {
      continue;
    }

    const index = nextVerbIndex(tokens, i + 1);

    const target = tokens[index];

    if (!target) {
      continue;
    }

    const verb = findVerb(target.normalized);

    if (!verb) {
      continue;
    }

    // Only detect unmistakable past/participle mismatch.
    // Do not treat lexical "have" as an auxiliary blindly.
    if (
      target.normalized === verb.past &&
      verb.past !== verb.base &&
      verb.past !== verb.participle
    ) {
      emit(
        'GR005',
        'tense',
        target,
        verb.participle,
        'Perfect constructions require a past participle.',
        'Perfect tense menggunakan past participle (V3) setelah have, has, atau had.',
        0.96,
      );
    }
  }
}

function applyQuantifierRules(tokens: GrammarToken[], emit: RuleEmitter): void {
  for (let i = 0; i < tokens.length - 1; i++) {
    const quantifier = tokens[i];

    const noun = tokens[i + 1].normalized;

    if (quantifier.normalized === 'much' && countablePluralNouns.has(noun)) {
      emit(
        'GR006',
        'quantifier',
        quantifier,
        'many',
        'Use many with plural countable nouns.',
        'Gunakan many untuk kata benda jamak yang dapat dihitung.',
        0.98,
      );
    }

    if (quantifier.normalized === 'many' && uncountableNouns.has(noun)) {
      emit(
        'GR007',
        'quantifier',
        quantifier,
        'much',
        'Use much with uncountable nouns.',
        'Gunakan much untuk kata benda yang tidak dapat dihitung.',
        0.96,
      );
    }
  }
}

function applyArticleRules(tokens: GrammarToken[], emit: RuleEmitter): void {
  for (let i = 0; i < tokens.length - 1; i++) {
    const article = tokens[i];

    const word = tokens[i + 1].normalized;

    let replacement: string | null = null;

    if (article.normalized === 'a' && vowelSoundWords.has(word)) {
      replacement = 'an';
    }

    if (article.normalized === 'an' && consonantSoundWords.has(word)) {
      replacement = 'a';
    }

    if (replacement) {
      emit(
        'GR008',
        'article',
        article,
        replacement,
        'Choose a or an according to the initial sound.',
        'Gunakan a sebelum bunyi konsonan dan an sebelum bunyi vokal.',
        0.97,
      );
    }
  }
}

function applyPastTimeRules(tokens: GrammarToken[], emit: RuleEmitter): void {
  // A deliberately narrow rule for explicit past-time markers.
  const first = tokens[0]?.normalized;

  const second = tokens[1]?.normalized;

  const third = tokens[2]?.normalized;

  let verbIndex: number | null = null;

  if (first === 'yesterday' && /^(i|we|they|you)$/.test(second ?? '')) {
    verbIndex = 2;
  }

  if (
    first === 'last' &&
    /^(night|week|month|year)$/.test(second ?? '') &&
    /^(i|we|they|you)$/.test(third ?? '')
  ) {
    verbIndex = 3;
  }

  if (verbIndex === null) {
    return;
  }

  const target = tokens[verbIndex];

  if (!target) {
    return;
  }

  const verb = findVerb(target.normalized);

  if (verb && target.normalized === verb.base && verb.past !== verb.base) {
    emit(
      'GR009',
      'tense',
      target,
      verb.past,
      'A completed past event normally uses the simple past.',
      'Kejadian yang selesai pada waktu lampau biasanya menggunakan simple past.',
      0.8,
    );
  }
}

function applyComplementRules(tokens: GrammarToken[], emit: RuleEmitter): void {
  const gerunds: Readonly<Record<string, string>> = {
    meet: 'meeting',
    see: 'seeing',
    hear: 'hearing',
    work: 'working',
    visit: 'visiting',
    learn: 'learning',
    study: 'studying',
    speak: 'speaking',
    read: 'reading',
    write: 'writing',
  };

  for (let i = 0; i < tokens.length - 3; i++) {
    if (
      /^(look|looks|looking)$/.test(tokens[i].normalized) &&
      tokens[i + 1].normalized === 'forward' &&
      tokens[i + 2].normalized === 'to'
    ) {
      const target = tokens[i + 3];

      const replacement = Object.hasOwn(gerunds, target.normalized)
        ? gerunds[target.normalized]
        : undefined;

      if (replacement) {
        emit(
          'GR010',
          'verb_complement',
          target,
          replacement,
          'Use a gerund after look forward to.',
          'Gunakan bentuk verb-ing setelah look forward to.',
          0.97,
        );
      }
    }
  }
}

function applyFixedConstructionRules(tokens: GrammarToken[], emit: RuleEmitter): void {
  const first = tokens[0];

  const second = tokens[1];

  const third = tokens[2];

  if (first?.normalized === 'i' && second?.normalized === 'am' && third?.normalized === 'agree') {
    emit(
      'GR011',
      'verb_complement',
      second,
      '',
      'Agree is a lexical verb and does not require am here.',
      'Agree merupakan kata kerja sehingga tidak membutuhkan am pada konstruksi ini.',
      0.96,
    );
  }
}

function applyConditionalRules(tokens: GrammarToken[], emit: RuleEmitter): void {
  if (
    tokens[0]?.normalized !== 'if' ||
    !/^(i|you|we|they)$/.test(tokens[1]?.normalized ?? '') ||
    tokens[2]?.normalized !== 'will'
  ) {
    return;
  }

  const target = tokens[2];

  const next = tokens[3];

  if (next && findVerb(next.normalized)?.base === next.normalized) {
    emit(
      'GR012',
      'conditional',
      target,
      '',
      'Ordinary first conditionals normally use the present tense in the if-clause.',
      'First conditional biasanya menggunakan simple present pada if-clause.',
      0.75,
    );
  }
}

export function collectGrammarEvidence(tokens: GrammarToken[]): GrammarEvidence[] {
  const evidence: GrammarEvidence[] = [];

  const emit: RuleEmitter = (
    ruleId,
    category,
    token,
    replacement,
    reasonEn,
    reasonId,
    confidence = 0.9,
  ) => {
    evidence.push({
      ruleId,
      category,

      original: token.text,

      replacement: preserveCase(token.text, replacement),

      startIndex: token.startIndex,

      endIndex: token.endIndex,

      confidence,

      explanation: {
        en: reasonEn,
        id: reasonId,
      },
    });
  };

  applyAuxiliaryRules(tokens, emit);
  applySubjectVerbRules(tokens, emit);
  applyBeRules(tokens, emit);
  applyPerfectRules(tokens, emit);
  applyQuantifierRules(tokens, emit);
  applyArticleRules(tokens, emit);
  applyPastTimeRules(tokens, emit);
  applyComplementRules(tokens, emit);
  applyFixedConstructionRules(tokens, emit);
  applyConditionalRules(tokens, emit);

  return evidence;
}

export function collectGrammarProtections(input: string): GrammarProtection[] {
  const protections: GrammarProtection[] = [];

  // Protect a recognized complete, simple construction.
  // Do not generalize this to an arbitrary longer sentence.
  const pattern =
    // eslint-disable-next-line max-len
    /^\s*Neither of the (?:answers|options|statements|choices|solutions) (is) (?:correct|valid|acceptable|available|suitable)[.!]?\s*$/i;

  const match = pattern.exec(input);

  if (match) {
    const original = match[1];

    const startIndex = input.toLowerCase().indexOf(' is ') + 1;

    protections.push({
      ruleId: 'GP001',

      original,

      allowedAlternative: 'are',

      startIndex,

      endIndex: startIndex + original.length,

      coversEntireSentence: true,

      confidence: 0.99,

      explanation: 'Singular agreement after neither of is valid in standard English.',
    });
  }

  return protections;
}
