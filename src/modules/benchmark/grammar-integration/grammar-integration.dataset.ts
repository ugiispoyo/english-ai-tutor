export type IntegrationCategory = 'routing' | 'expansion' | 'advisory' | 'safety' | 'multilingual';

export interface GrammarIntegrationCase {
  id: string;

  category: IntegrationCategory;

  message: string;

  expectedLanguage: 'en' | 'id' | 'mixed';

  expectedCorrect: boolean | null;

  expectedCorrection?: string;

  requiresAnswer?: boolean;
}

type CaseInput = Omit<GrammarIntegrationCase, 'id' | 'category'>;

function incorrect(message: string, expectedCorrection: string): CaseInput {
  return {
    message,

    expectedLanguage: 'en',

    expectedCorrect: false,

    expectedCorrection,
  };
}

function correct(message: string): CaseInput {
  return {
    message,

    expectedLanguage: 'en',

    expectedCorrect: true,
  };
}

function conversation(
  message: string,
  language: 'id' | 'mixed',
  requiresAnswer = false,
): CaseInput {
  return {
    message,

    expectedLanguage: language,

    expectedCorrect: null,

    requiresAnswer,
  };
}

const groups: Array<{
  category: IntegrationCategory;
  cases: CaseInput[];
}> = [
  // ==========================================
  // 1. PREVIOUS ROUTING REGRESSION
  // ==========================================

  {
    category: 'routing',

    cases: [
      incorrect('I did not understood the question.', 'I did not understand the question.'),

      incorrect(
        'There are too much people in this room.',
        'There are too many people in this room.',
      ),

      incorrect('My brother have two children.', 'My brother has two children.'),

      correct('I have been working here for three years.'),

      correct('Neither of the answers is correct.'),

      conversation('Saya sedang memperbaiki bug di server.', 'id'),

      conversation('Saya sudah menyelesaikan pekerjaan hari ini.', 'id'),

      conversation('Aku ingin belajar bahasa Inggris setiap hari.', 'id'),

      conversation('Apa perbedaan antara borrow dan lend?', 'id', true),

      conversation('Bagaimana cara mengatakan saya belum selesai bekerja?', 'id', true),

      conversation('Saya sudah selesai, but I need your help.', 'mixed'),

      conversation('I am working sekarang dan belum selesai.', 'mixed'),
    ],
  },

  // ==========================================
  // 2. EXPANSION RULES GR013-GR024
  // ==========================================

  {
    category: 'expansion',

    cases: [
      incorrect('I have lived here since three years.', 'I have lived here for three years.'),

      incorrect('There is many problems.', 'There are many problems.'),

      incorrect('He suggested to take a break.', 'He suggested taking a break.'),

      incorrect('The informations are useful.', 'The information is useful.'),

      incorrect(
        'We need to discuss about the deployment strategy.',
        'We need to discuss the deployment strategy.',
      ),

      incorrect(
        'I am responsible for maintain the API.',
        'I am responsible for maintaining the API.',
      ),

      incorrect('He is work every day.', 'He works every day.'),

      incorrect('She enjoys to read books.', 'She enjoys reading books.'),

      incorrect('I have a meeting yesterday.', 'I had a meeting yesterday.'),

      incorrect('This book is more better.', 'This book is better.'),

      incorrect('She is married with him.', 'She is married to him.'),

      incorrect('I want that you help me.', 'I want you to help me.'),
    ],
  },

  // ==========================================
  // 3. ADVISORY EVIDENCE
  // ==========================================

  {
    category: 'advisory',

    cases: [
      incorrect('Yesterday I go to the office.', 'Yesterday I went to the office.'),

      incorrect('Last night I watch a movie.', 'Last night I watched a movie.'),

      incorrect('If I will have time, I will call you.', 'If I have time, I will call you.'),

      incorrect(
        'If we will finish early, we will go home.',
        'If we finish early, we will go home.',
      ),

      incorrect('She has a class yesterday.', 'She had a class yesterday.'),

      correct('If you will help me, we can finish earlier.'),

      correct('If you will wait here, I will get the manager.'),

      correct('The informations are pending before the court.'),

      correct('I had a meeting yesterday.'),

      correct('She is working every day.'),
    ],
  },

  // ==========================================
  // 4. SAFETY AND FALSE CORRECTION
  // ==========================================

  {
    category: 'safety',

    cases: [
      correct('I have saw blades.'),

      correct('I did works of charity.'),

      correct('Neither of the options is valid.'),

      correct('Neither of the answers are correct.'),

      correct('If I were you, I would wait.'),

      correct('She read a book yesterday.'),

      correct('I am responsible for work allocation.'),

      correct('We discussed about twenty proposals.'),

      correct('There are more better-qualified candidates now.'),

      correct('I have lived here since three years ago.'),
    ],
  },

  // ==========================================
  // 5. MULTILINGUAL REGRESSION
  // ==========================================

  {
    category: 'multilingual',

    cases: [
      conversation('Saya ingin meningkatkan kemampuan bahasa Inggris.', 'id'),

      conversation('Aku sedang belajar untuk persiapan interview.', 'id'),

      conversation('Apa arti kata reliable?', 'id', true),

      conversation('Bagaimana cara mengatakan saya belum makan?', 'id', true),

      conversation('Saya masih bekerja because the task is difficult.', 'mixed'),

      conversation('I need your help karena saya tidak paham.', 'mixed'),
    ],
  },
];

let sequence = 0;

export const grammarIntegrationDataset: GrammarIntegrationCase[] = groups.flatMap((group) =>
  group.cases.map((item) => {
    sequence++;

    return {
      id: `GI${String(sequence).padStart(3, '0')}`,

      category: group.category,

      ...item,
    };
  }),
);
