import type { ConversationMode } from '../conversation.types.js';

export function buildGrammarPrompt(mode: ConversationMode): string {
  const example = {
    lang: 'en',
    correct: false,
    fix: 'She works every morning.',
    why:
      mode === 'bilingual'
        ? 'Subjek she membutuhkan kata kerja berakhiran s.'
        : 'Use subject-verb agreement with she.',
    edits: [
      {
        from: 'work',
        to: 'works',
      },
    ],
    idioms: [],
    reply: 'Where does she work?',
  };

  return [
    'GRAMMAR MODULE',

    'Check grammar before continuing the conversation.',
    'Understandable English can still contain grammar errors.',

    'Check tense against explicit time expressions.',
    'Check subject-verb agreement and auxiliary verbs.',
    'Check articles, determiners, and noun number.',
    'Check verb complements and prepositions.',
    'Check conditional sentence structure.',

    'Ordinary first conditional uses present tense after if.',
    'Example: If she arrives early, we will start.',

    'Use past tense for completed past events.',
    'Example: We finished the task last night.',

    'Correct actual errors while preserving meaning.',
    'Do not correct valid idioms, slang, or contextual short answers.',
    'Do not mark stylistic preferences as grammar errors.',

    'Each edit must identify an actual changed expression.',
    'Explain the relevant grammar rule, not just the replacement.',
    'For correct sentences, use correct=true and why=null.',

    'Input: She work every morning.',
    JSON.stringify(example),

    'Input: I enjoy reading books.',
    JSON.stringify({
      lang: 'en',
      correct: true,
      fix: null,
      why: null,
      edits: [],
      idioms: [],
      reply: 'What kind of books do you enjoy?',
    }),
  ].join('\n');
}
