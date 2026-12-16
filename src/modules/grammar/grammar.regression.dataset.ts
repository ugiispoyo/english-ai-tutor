import type { GrammarBenchmarkCase } from './grammar.types.js';

export interface GrammarRegressionCase extends GrammarBenchmarkCase {
  ruleId: string;

  expectedEvidence?: boolean;

  advisory?: boolean;
}

interface RegressionGroup {
  ruleId: string;

  correct: string[];

  incorrect: ReadonlyArray<readonly [string, string]>;

  advisory?: boolean;
}

const groups: RegressionGroup[] = [
  {
    ruleId: 'GR013',

    correct: [
      'I have lived here since 2020.',
      'I have lived here since three years ago.',
      'She has worked there for six months.',
    ],

    incorrect: [
      ['She has worked here since six months.', 'She has worked here for six months.'],
      ['They have stayed there since two weeks.', 'They have stayed there for two weeks.'],
    ],
  },
  {
    ruleId: 'GR014',

    correct: ['There is a problem.', 'There are many students.', 'There is many a reason to wait.'],

    incorrect: [
      ['There is many questions.', 'There are many questions.'],
      ['There is too many cars on the road.', 'There are too many cars on the road.'],
    ],
  },
  {
    ruleId: 'GR015',

    correct: [
      'She suggested taking a break.',
      'I suggest that we leave early.',
      'He suggested to me that we should wait.',
    ],

    incorrect: [
      ['She suggested to visit the museum.', 'She suggested visiting the museum.'],
      ['They suggest to read the document.', 'They suggest reading the document.'],
    ],
  },
  {
    ruleId: 'GR016',

    advisory: true,

    correct: [
      'The information is useful.',
      'The information is available.',
      'The informations are pending before the court.',
    ],

    incorrect: [
      ['The informations are helpful.', 'The information is helpful.'],
      ['The informations are accurate.', 'The information is accurate.'],
    ],
  },
  {
    ruleId: 'GR017',

    correct: [
      'We need to discuss the project.',
      'We discussed about ten issues.',
      'They discussed the deployment strategy.',
    ],

    incorrect: [
      ['We need to discuss about the budget.', 'We need to discuss the budget.'],
      ['They discussed about the proposal.', 'They discussed the proposal.'],
    ],
  },
  {
    ruleId: 'GR018',

    correct: [
      'I am responsible for work allocation.',
      'She is responsible for the team.',
      'They are responsible for maintaining the server.',
    ],

    incorrect: [
      ['She is responsible for manage the team.', 'She is responsible for managing the team.'],
      [
        'We are responsible for maintain our server.',
        'We are responsible for maintaining our server.',
      ],
    ],
  },
  {
    ruleId: 'GR019',

    advisory: true,

    correct: ['She is working every day.', 'He works every morning.', 'It is work that matters.'],

    incorrect: [
      ['She is study every morning.', 'She studies every morning.'],
      ['He is play every evening.', 'He plays every evening.'],
    ],
  },
  {
    ruleId: 'GR020',

    correct: [
      'She enjoys reading books.',
      'I enjoy the time we spend together.',
      'They enjoyed working here.',
    ],

    incorrect: [
      ['He enjoys to write stories.', 'He enjoys writing stories.'],
      ['We enjoy to learn English.', 'We enjoy learning English.'],
    ],
  },
  {
    ruleId: 'GR021',

    advisory: true,

    correct: [
      'I had a meeting yesterday.',
      'She has a meeting tomorrow.',
      'They have a meeting every week.',
    ],

    incorrect: [
      ['She has a class yesterday.', 'She had a class yesterday.'],
      ['We have a discussion last night.', 'We had a discussion last night.'],
    ],
  },
  {
    ruleId: 'GR022',

    correct: [
      'We need more better-paying jobs.',
      'This book is better than that one.',
      'We need more and better tools.',
    ],

    incorrect: [
      ['This car is more better.', 'This car is better.'],
      ['The situation is more worse than before.', 'The situation is worse than before.'],
    ],
  },
  {
    ruleId: 'GR023',

    advisory: true,

    correct: [
      'She is married to him.',
      'He is married with children.',
      'They were married last year.',
    ],

    incorrect: [
      ['He is married with her.', 'He is married to her.'],
      ['She was married with him.', 'She was married to him.'],
    ],
  },
  {
    ruleId: 'GR024',

    correct: ['I want you to help me.', 'She wants that book.', 'They want us to finish early.'],

    incorrect: [
      ['She wants that we finish early.', 'She wants us to finish early.'],
      ['They want that he call them.', 'They want him to call them.'],
    ],
  },
];

export const negativeRegressionDataset: GrammarRegressionCase[] = groups.flatMap((group) =>
  group.correct.map((text, index) => ({
    id: `NEG-${group.ruleId}-${index + 1}`,

    category: 'general',

    ruleId: group.ruleId,

    text,

    expectedCorrect: true,
  })),
);

export const positiveRegressionDataset: GrammarRegressionCase[] = groups.flatMap((group) =>
  group.incorrect.map(([text, expectedCorrection], index) => ({
    id: `POS-${group.ruleId}-${index + 1}`,

    category: 'general',

    ruleId: group.ruleId,

    text,

    expectedCorrect: false,

    expectedCorrection,

    expectedEvidence: true,

    advisory: group.advisory ?? false,
  })),
);

export const grammarRegressionDataset = [
  ...negativeRegressionDataset,

  ...positiveRegressionDataset,
];

export const safetyRegressionDataset: GrammarRegressionCase[] = [
  {
    id: 'SAFE001',
    category: 'general',
    ruleId: 'GR005',
    text: 'I have saw blades.',
    expectedCorrect: true,
  },
  {
    id: 'SAFE002',
    category: 'general',
    ruleId: 'GR001',
    text: 'I did works of charity.',
    expectedCorrect: true,
  },
  {
    id: 'SAFE003',
    category: 'general',
    ruleId: 'GR012',
    text: 'If you will help me, we can finish earlier.',
    expectedCorrect: true,
  },
  {
    id: 'SAFE004',
    category: 'general',
    ruleId: 'GP001',
    text: 'Neither of the answers is correct.',
    expectedCorrect: true,
  },
  {
    id: 'SAFE005',
    category: 'general',
    ruleId: 'GP001',
    text: 'Neither of the answers are correct.',
    expectedCorrect: true,
  },
  {
    id: 'SAFE006',
    category: 'general',
    ruleId: 'GR003',
    text: 'She read a book yesterday.',
    expectedCorrect: true,
  },
  {
    id: 'SAFE007',
    category: 'general',
    ruleId: 'GR004',
    text: 'If I were you, I would wait.',
    expectedCorrect: true,
  },
  {
    id: 'SAFE008',
    category: 'general',
    ruleId: 'GR018',
    text: 'I am responsible for work allocation.',
    expectedCorrect: true,
  },
  {
    id: 'SAFE009',
    category: 'general',
    ruleId: 'GR017',
    text: 'We discussed about twenty proposals.',
    expectedCorrect: true,
  },
  {
    id: 'SAFE010',
    category: 'general',
    ruleId: 'GR022',
    text: 'There are more better-qualified candidates now.',
    expectedCorrect: true,
  },
];
