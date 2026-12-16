import type { GrammarBenchmarkCase, GrammarCategory } from './grammar.types.js';

type SentencePair = readonly [incorrect: string, corrected: string];

interface DatasetGroup {
  category: GrammarCategory | 'general';
  pairs: readonly SentencePair[];
}

const groups: DatasetGroup[] = [
  {
    category: 'auxiliary',

    pairs: [
      ['I did not understood the question.', 'I did not understand the question.'],
      ['She did not went home.', 'She did not go home.'],
      ["He didn't wrote the report.", "He didn't write the report."],
      ['They do not likes coffee.', 'They do not like coffee.'],
      ["She doesn't speaks English.", "She doesn't speak English."],
    ],
  },
  {
    category: 'modal',

    pairs: [
      ['He can speaks English.', 'He can speak English.'],
      ['She should goes home.', 'She should go home.'],
      ['We must finished the task.', 'We must finish the task.'],
      ['They will came tomorrow.', 'They will come tomorrow.'],
      ["I couldn't understood him.", "I couldn't understand him."],
    ],
  },
  {
    category: 'subject_verb_agreement',

    pairs: [
      ['She work every morning.', 'She works every morning.'],
      ['He go to school.', 'He goes to school.'],
      ['My brother have two children.', 'My brother has two children.'],
      ['Her sister study English.', 'Her sister studies English.'],
      ['The teacher explain the lesson.', 'The teacher explains the lesson.'],
    ],
  },
  {
    category: 'subject_verb_agreement',

    pairs: [
      ['They works together.', 'They work together.'],
      ['We likes this book.', 'We like this book.'],
      ['I goes to work.', 'I go to work.'],
      ['You has a new laptop.', 'You have a new laptop.'],
      ['They studies every evening.', 'They study every evening.'],
    ],
  },
  {
    category: 'subject_verb_agreement',

    pairs: [
      ['I is ready.', 'I am ready.'],
      ['She are busy.', 'She is busy.'],
      ['They is happy.', 'They are happy.'],
      ['We was tired yesterday.', 'We were tired yesterday.'],
      ['You was late yesterday.', 'You were late yesterday.'],
    ],
  },
  {
    category: 'tense',

    pairs: [
      ['I have never saw that movie.', 'I have never seen that movie.'],
      ['She has went home.', 'She has gone home.'],
      ['They have ate breakfast.', 'They have eaten breakfast.'],
      ['He has wrote a report.', 'He has written a report.'],
      ['We have already chose a design.', 'We have already chosen a design.'],
    ],
  },
  {
    category: 'quantifier',

    pairs: [
      ['There are too much people in this room.', 'There are too many people in this room.'],
      ['I have too much books.', 'I have too many books.'],
      ['She asked too much questions.', 'She asked too many questions.'],
      ['We made too much mistakes.', 'We made too many mistakes.'],
      ['There are too much cars on the road.', 'There are too many cars on the road.'],
    ],
  },
  {
    category: 'quantifier',

    pairs: [
      ['There is too many information here.', 'There is too much information here.'],
      ['We have too many furniture.', 'We have too much furniture.'],
      ['There is too many traffic today.', 'There is too much traffic today.'],
      ['She has too many homework.', 'She has too much homework.'],
      ['There is too many equipment here.', 'There is too much equipment here.'],
    ],
  },
  {
    category: 'article',

    pairs: [
      ['I ate a apple.', 'I ate an apple.'],
      ['She bought an car.', 'She bought a car.'],
      ['He waited for a hour.', 'He waited for an hour.'],
      ['It is an university.', 'It is a university.'],
      ['We need a engineer.', 'We need an engineer.'],
    ],
  },
  {
    category: 'tense',

    pairs: [
      ['Yesterday I go to the office.', 'Yesterday I went to the office.'],
      ['Last night I watch a movie.', 'Last night I watched a movie.'],
      ['Yesterday we finish the report.', 'Yesterday we finished the report.'],
      ['Last week they visit their friends.', 'Last week they visited their friends.'],
      ['Yesterday I buy a laptop.', 'Yesterday I bought a laptop.'],
    ],
  },
  {
    category: 'verb_complement',

    pairs: [
      ['I look forward to meet you.', 'I look forward to meeting you.'],
      ['She looks forward to see you.', 'She looks forward to seeing you.'],
      ['We look forward to hear from you.', 'We look forward to hearing from you.'],
      ['I look forward to work with you.', 'I look forward to working with you.'],
      ['They look forward to visit us.', 'They look forward to visiting us.'],
    ],
  },
  {
    category: 'conditional',

    pairs: [
      ['If I will have time, I will call you.', 'If I have time, I will call you.'],
      ['If we will finish early, we will go home.', 'If we finish early, we will go home.'],
      ['If they will arrive early, we will start.', 'If they arrive early, we will start.'],
      ['If you will need help, I will be here.', 'If you need help, I will be here.'],
      ['If I will see him, I will tell him.', 'If I see him, I will tell him.'],
    ],
  },
];

const additionalIncorrect: SentencePair[] = [
  ['I am agree with you.', 'I agree with you.'],
  ['I am agree with this decision.', 'I agree with this decision.'],
  ['I am agree that we should start.', 'I agree that we should start.'],
  ['I have lived here since three years.', 'I have lived here for three years.'],
  ['There is many problems.', 'There are many problems.'],
  ['He suggested to take a break.', 'He suggested taking a break.'],
  ['The informations are useful.', 'The information is useful.'],
  [
    'We need to discuss about the deployment strategy.',
    'We need to discuss the deployment strategy.',
  ],
  ['I am responsible for maintain the API.', 'I am responsible for maintaining the API.'],
  ['He is work every day.', 'He works every day.'],
  ['She enjoys to read books.', 'She enjoys reading books.'],
  ['I have a meeting yesterday.', 'I had a meeting yesterday.'],
  ['This book is more better.', 'This book is better.'],
  ['She is married with him.', 'She is married to him.'],
  ['I want that you help me.', 'I want you to help me.'],
];

const additionalCorrect = [
  'Neither of the answers is correct.',
  'Neither of the options is valid.',
  'Neither of the statements is correct.',
  'Neither of the choices is acceptable.',
  'Neither of the solutions is suitable.',
  'Neither of the answers are correct.',
  'If I were you, I would wait.',
  'I wish I were there.',
  'She read a book yesterday.',
  'I have been working here for three years.',
  'Could you tell me where the station is?',
  'Thanks for letting me know.',
  'The authentication module.',
  'I have a lot of experience.',
  'If you will help me, we can finish earlier.',
];

let sequence = 0;

function nextId(): string {
  sequence++;

  return `G${String(sequence).padStart(3, '0')}`;
}

const pairedCases: GrammarBenchmarkCase[] = groups.flatMap((group) =>
  group.pairs.flatMap(([incorrect, corrected]) => [
    {
      id: nextId(),

      category: group.category,

      text: incorrect,

      expectedCorrect: false,

      expectedCorrection: corrected,
    },
    {
      id: nextId(),

      category: group.category,

      text: corrected,

      expectedCorrect: true,
    },
  ]),
);

const challengeIncorrectCases: GrammarBenchmarkCase[] = additionalIncorrect.map(
  ([incorrect, corrected]) => ({
    id: nextId(),

    category: 'general',

    text: incorrect,

    expectedCorrect: false,

    expectedCorrection: corrected,
  }),
);

const challengeCorrectCases: GrammarBenchmarkCase[] = additionalCorrect.map((text) => ({
  id: nextId(),

  category: 'general',

  text,

  expectedCorrect: true,
}));

export const grammarBenchmarkDataset: GrammarBenchmarkCase[] = [
  ...pairedCases,

  ...challengeIncorrectCases,

  ...challengeCorrectCases,
];
