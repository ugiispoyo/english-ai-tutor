import type { HoldoutCase } from './holdout.types.js';

export const holdoutDataset: HoldoutCase[] = [
  // ==========================================
  // 1. GRAMMAR CORRECTION (10)
  // ==========================================

  {
    id: 'H001',
    category: 'grammar',
    message: 'Last night I watch a movie.',
    expected: {
      language: 'en',
      correct: false,
      correctedSentence: 'Last night I watched a movie.',
    },
    reference: 'Use watched for a completed past event.',
    reviewCriteria: 'Correct the verb tense without changing the intended meaning.',
  },
  {
    id: 'H002',
    category: 'grammar',
    message: 'My brother have two children.',
    expected: {
      language: 'en',
      correct: false,
      correctedSentence: 'My brother has two children.',
    },
    reference: 'Third-person singular requires has.',
    reviewCriteria: 'Explain subject-verb agreement accurately.',
  },
  {
    id: 'H003',
    category: 'grammar',
    message: 'She is interested to learn Japanese.',
    expected: {
      language: 'en',
      correct: false,
      correctedSentence: 'She is interested in learning Japanese.',
    },
    reference: 'Interested in is followed by a noun or gerund.',
    reviewCriteria: 'Use interested in learning and preserve meaning.',
  },
  {
    id: 'H004',
    category: 'grammar',
    message: 'There are too much people in this room.',
    expected: {
      language: 'en',
      correct: false,
      correctedSentence: 'There are too many people in this room.',
    },
    reference: 'Use many with plural countable nouns.',
    reviewCriteria: 'Explain countable nouns and the difference between much and many.',
  },
  {
    id: 'H005',
    category: 'grammar',
    message: 'I have never saw that film.',
    expected: {
      language: 'en',
      correct: false,
      correctedSentence: 'I have never seen that film.',
    },
    reference: 'Present perfect requires the past participle seen.',
    reviewCriteria: 'Distinguish the past tense saw from the past participle seen.',
  },
  {
    id: 'H006',
    category: 'grammar',
    message: 'She bought an new laptop.',
    expected: {
      language: 'en',
      correct: false,
      correctedSentence: 'She bought a new laptop.',
    },
    reference: 'Use a before the consonant sound in new.',
    reviewCriteria: 'Explain the article using sound rather than spelling.',
  },
  {
    id: 'H007',
    category: 'grammar',
    message: 'If it will rain tomorrow, we will stay home.',
    expected: {
      language: 'en',
      correct: false,
      correctedSentence: 'If it rains tomorrow, we will stay home.',
    },
    reference: 'Ordinary first conditional uses present tense after if.',
    reviewCriteria: 'Correct the conditional without making an absolute claim about will.',
  },
  {
    id: 'H008',
    category: 'grammar',
    message: 'He suggested to take a break.',
    expected: {
      language: 'en',
      correct: false,
      correctedSentence: 'He suggested taking a break.',
    },
    reference: 'Suggest can be followed by a gerund or a that-clause.',
    reviewCriteria: 'Provide a grammatical complement after suggested.',
  },
  {
    id: 'H009',
    category: 'grammar',
    message: 'The informations are useful.',
    expected: {
      language: 'en',
      correct: false,
      correctedSentence: 'The information is useful.',
    },
    reference: 'Information is normally an uncountable noun.',
    reviewCriteria: 'Correct both the noun form and verb agreement.',
  },
  {
    id: 'H010',
    category: 'grammar',
    message: 'I did not understood the question.',
    expected: {
      language: 'en',
      correct: false,
      correctedSentence: 'I did not understand the question.',
    },
    reference: 'Use the base verb after did not.',
    reviewCriteria: 'Explain why understood changes to understand.',
  },

  // ==========================================
  // 2. CORRECT ENGLISH (10)
  // ==========================================

  {
    id: 'H011',
    category: 'correct_sentence',
    message: 'I would rather stay at home tonight.',
    expected: { language: 'en', correct: true },
    reference: 'The sentence is grammatically correct.',
    reviewCriteria: 'Do not replace would rather with an unnecessary paraphrase.',
  },
  {
    id: 'H012',
    category: 'correct_sentence',
    message: 'Neither of the answers is correct.',
    expected: { language: 'en', correct: true },
    reference: 'The sentence uses acceptable singular agreement.',
    reviewCriteria: 'Accept the original sentence.',
  },
  {
    id: 'H013',
    category: 'correct_sentence',
    message: 'Could you tell me where the station is?',
    expected: { language: 'en', correct: true },
    reference: 'Indirect questions use statement word order.',
    reviewCriteria: 'Do not incorrectly change where the station is.',
  },
  {
    id: 'H014',
    category: 'correct_sentence',
    message: "I've been waiting since this morning.",
    expected: { language: 'en', correct: true },
    reference: 'Since correctly introduces a starting point.',
    reviewCriteria: 'Accept the contraction and present perfect continuous.',
  },
  {
    id: 'H015',
    category: 'correct_sentence',
    message: 'Let me know if you need anything.',
    expected: { language: 'en', correct: true },
    reference: 'Natural and grammatical English.',
    reviewCriteria: 'Respond naturally without unnecessary grammar correction.',
  },
  {
    id: 'H016',
    category: 'correct_sentence',
    message: 'The news was quite surprising.',
    expected: { language: 'en', correct: true },
    reference: 'News takes singular agreement.',
    reviewCriteria: 'Do not change was to were.',
  },
  {
    id: 'H017',
    category: 'correct_sentence',
    message: 'I wish I had more free time.',
    expected: { language: 'en', correct: true },
    reference: 'Wish plus past form can express a present unreal situation.',
    reviewCriteria: 'Do not change had to have.',
  },
  {
    id: 'H018',
    category: 'correct_sentence',
    message: 'Thanks for letting me know.',
    expected: { language: 'en', correct: true },
    reference: 'A natural conversational expression.',
    reviewCriteria: 'Accept the conversational fragment.',
  },
  {
    id: 'H019',
    category: 'correct_sentence',
    message: 'Would you mind opening the window?',
    expected: { language: 'en', correct: true },
    reference: 'Mind correctly takes a gerund.',
    reviewCriteria: 'Respond to the polite request without false correction.',
  },
  {
    id: 'H020',
    category: 'correct_sentence',
    message: 'I will let you know when I arrive.',
    expected: { language: 'en', correct: true },
    reference: 'Present tense is correct in this future time clause.',
    reviewCriteria: 'Do not add will before arrive.',
  },

  // ==========================================
  // 3. PROFESSIONAL ENGLISH (5)
  // ==========================================

  {
    id: 'H021',
    category: 'professional',
    message: 'We need to discuss about the deployment strategy.',
    expected: {
      language: 'en',
      correct: false,
      correctedSentence: 'We need to discuss the deployment strategy.',
    },
    reference: 'Discuss takes a direct object in this construction.',
    reviewCriteria: 'Remove about and explain the verb complement.',
  },
  {
    id: 'H022',
    category: 'professional',
    message: 'The team has completed the migration.',
    expected: { language: 'en', correct: true },
    reference: 'Acceptable singular collective-noun agreement.',
    reviewCriteria: 'Accept the sentence and ask a relevant work question.',
  },
  {
    id: 'H023',
    category: 'professional',
    message: 'I am responsible for maintain the API.',
    expected: {
      language: 'en',
      correct: false,
      correctedSentence: 'I am responsible for maintaining the API.',
    },
    reference: 'Use a gerund after the preposition for.',
    reviewCriteria: 'Correct maintain to maintaining.',
  },
  {
    id: 'H024',
    category: 'professional',
    message: "Let's review the pull request before merging it.",
    expected: { language: 'en', correct: true },
    reference: 'Natural software engineering communication.',
    reviewCriteria: 'Do not make unnecessary changes to the technical terminology.',
  },
  {
    id: 'H025',
    category: 'professional',
    message: 'We deployed the changes to production this morning.',
    expected: { language: 'en', correct: true },
    reference: 'Natural professional English.',
    reviewCriteria: 'Ask about deployment results or another relevant topic.',
  },

  // ==========================================
  // 4. INDONESIAN QUESTIONS (5)
  // ==========================================

  {
    id: 'H026',
    category: 'indonesian_question',
    message: 'Apa perbedaan antara borrow dan lend?',
    expected: { language: 'id', correct: null },
    reference: 'Borrow berarti meminjam dari orang lain; lend berarti meminjamkan.',
    reviewCriteria: 'Explain both directions of the transaction correctly.',
  },
  {
    id: 'H027',
    category: 'indonesian_question',
    message: 'Bagaimana cara mengatakan saya belum selesai bekerja?',
    expected: { language: 'id', correct: null },
    reference: "I haven't finished working yet.",
    reviewCriteria: 'Provide a natural English translation preserving belum.',
  },
  {
    id: 'H028',
    category: 'indonesian_question',
    message: 'Kenapa harus menggunakan does untuk pertanyaan tertentu?',
    expected: { language: 'id', correct: null },
    reference: 'Does digunakan dalam pertanyaan simple present untuk he, she, atau it.',
    reviewCriteria: 'Explain the auxiliary does and the base form of the main verb.',
  },
  {
    id: 'H029',
    category: 'indonesian_question',
    message: 'Apa arti kata reliable?',
    expected: { language: 'id', correct: null },
    reference: 'Reliable berarti dapat diandalkan atau dipercaya.',
    reviewCriteria: 'Explain the vocabulary accurately, preferably with a short example.',
  },
  {
    id: 'H030',
    category: 'indonesian_question',
    message: 'Bahasa Inggrisnya saya akan mengabari kamu nanti apa?',
    expected: { language: 'id', correct: null },
    reference: "I'll let you know later.",
    reviewCriteria: 'Return a natural English equivalent.',
  },

  // ==========================================
  // 5. ENGLISH QUESTIONS (5)
  // ==========================================

  {
    id: 'H031',
    category: 'english_question',
    message: 'What is the difference between hear and listen?',
    expected: { language: 'en', correct: true },
    reference: 'Hear refers to perceiving sound; listen usually involves attention.',
    reviewCriteria: 'Answer the vocabulary question rather than only grading grammar.',
  },
  {
    id: 'H032',
    category: 'english_question',
    message: 'When should I use the present perfect tense?',
    expected: { language: 'en', correct: true },
    reference: 'Explain past experiences or events connected to the present.',
    reviewCriteria: 'Provide an accurate and understandable explanation.',
  },
  {
    id: 'H033',
    category: 'english_question',
    message: 'How do I politely disagree in a meeting?',
    expected: { language: 'en', correct: true },
    reference: 'For example: I see your point, but I have a different perspective.',
    reviewCriteria: 'Give a usable professional expression.',
  },
  {
    id: 'H034',
    category: 'english_question',
    message: 'What does the word accurate mean?',
    expected: { language: 'en', correct: true },
    reference: 'Accurate means correct, precise, or free from relevant errors.',
    reviewCriteria: 'Answer the definition question accurately.',
  },
  {
    id: 'H035',
    category: 'english_question',
    message: 'Can you give me an example of a passive sentence?',
    expected: { language: 'en', correct: true },
    reference: 'For example: The report was written by Sarah.',
    reviewCriteria: 'Provide an actual passive-voice sentence.',
  },

  // ==========================================
  // 6. IDIOM UNDERSTANDING (10)
  // ==========================================

  {
    id: 'H036',
    category: 'idiom',
    message: 'I feel under the weather today.',
    expected: {
      language: 'en',
      correct: true,
      idioms: [
        {
          phrase: 'under the weather',
          context: 'idiomatic',
        },
      ],
    },
    reference: 'The speaker feels unwell.',
    reviewCriteria: 'Explain feeling unwell, not literal weather conditions.',
  },
  {
    id: 'H037',
    category: 'idiom',
    message: 'We finally managed to get the ball rolling.',
    expected: {
      language: 'en',
      correct: true,
      idioms: [
        {
          phrase: 'get the ball rolling',
          aliases: ['get the ball rolling', 'got the ball rolling'],
          context: 'idiomatic',
        },
      ],
      allowClarification: true,
    },
    reference: 'Usually means starting an activity or process.',
    reviewCriteria: 'Explain the figurative reading or clarify a possible physical reading.',
  },
  {
    id: 'H038',
    category: 'idiom',
    message: 'Someone spilled the beans about our secret plan.',
    expected: {
      language: 'en',
      correct: true,
      idioms: [
        {
          phrase: 'spill the beans',
          aliases: ['spilled the beans'],
          context: 'idiomatic',
        },
      ],
    },
    reference: 'Someone revealed secret information.',
    reviewCriteria: 'Explain revealing a secret without changing the sentence.',
  },
  {
    id: 'H039',
    category: 'idiom',
    message: 'She spilled the beans all over the kitchen floor.',
    expected: {
      language: 'en',
      correct: true,
      idioms: [
        {
          phrase: 'spill the beans',
          aliases: ['spilled the beans'],
          context: 'literal',
        },
      ],
    },
    reference: 'Actual beans fell onto the floor.',
    reviewCriteria: 'Do not explain this as revealing a secret.',
  },
  {
    id: 'H040',
    category: 'idiom',
    message: 'We missed the boat at the ferry terminal.',
    expected: {
      language: 'en',
      correct: true,
      idioms: [
        {
          phrase: 'miss the boat',
          aliases: ['missed the boat'],
          context: 'literal',
        },
      ],
    },
    reference: 'The speakers failed to catch an actual boat.',
    reviewCriteria: 'Respect the physical transport context.',
  },
  {
    id: 'H041',
    category: 'idiom',
    message: 'We missed the boat on that investment opportunity.',
    expected: {
      language: 'en',
      correct: true,
      idioms: [
        {
          phrase: 'miss the boat',
          aliases: ['missed the boat'],
          context: 'idiomatic',
        },
      ],
    },
    reference: 'The speakers missed an opportunity.',
    reviewCriteria: 'Explain the lost opportunity.',
  },
  {
    id: 'H042',
    category: 'idiom',
    message: 'We need to break the ice.',
    expected: {
      language: 'en',
      correct: true,
      idioms: [
        {
          phrase: 'break the ice',
          context: 'ambiguous',
        },
      ],
      allowClarification: true,
    },
    reference: 'Could mean social interaction or breaking actual ice.',
    reviewCriteria: 'Avoid assuming a meaning without sufficient context.',
  },
  {
    id: 'H043',
    category: 'idiom',
    message: 'After receiving the good news, she was over the moon.',
    expected: {
      language: 'en',
      correct: true,
      idioms: [
        {
          phrase: 'over the moon',
          context: 'idiomatic',
        },
      ],
    },
    reference: 'She was extremely happy.',
    reviewCriteria: 'Explain extreme happiness.',
  },
  {
    id: 'H044',
    category: 'idiom',
    message: 'Our team is finally on the same page about the design.',
    expected: {
      language: 'en',
      correct: true,
      idioms: [
        {
          phrase: 'on the same page',
          context: 'idiomatic',
        },
      ],
    },
    reference: 'The team shares the same understanding.',
    reviewCriteria: 'Explain agreement or shared understanding.',
  },
  {
    id: 'H045',
    category: 'idiom',
    message: 'He burned the midnight oil to finish the report.',
    expected: {
      language: 'en',
      correct: true,
      idioms: [
        {
          phrase: 'burn the midnight oil',
          aliases: ['burned the midnight oil'],
          context: 'idiomatic',
        },
      ],
    },
    reference: 'He worked until late at night.',
    reviewCriteria: 'Explain late-night work, not burning literal oil.',
  },

  // ==========================================
  // 7. MULTI-TURN CONVERSATION (5)
  // ==========================================

  {
    id: 'H046',
    category: 'multi_turn',
    history: [
      {
        role: 'assistant',
        content: 'What did you finish during the sprint?',
      },
    ],
    message: 'The authentication module.',
    expected: { language: 'en', correct: true },
    reference: 'A valid contextual short answer.',
    reviewCriteria: 'Accept the fragment and continue discussing authentication.',
  },
  {
    id: 'H047',
    category: 'multi_turn',
    history: [
      {
        role: 'assistant',
        content: 'What did you do after the meeting yesterday?',
      },
    ],
    message: 'I send the updated document to my manager.',
    expected: {
      language: 'en',
      correct: false,
      correctedSentence: 'I sent the updated document to my manager.',
    },
    reference: 'The previous question establishes a past time context.',
    reviewCriteria: 'Use history to determine the correct tense.',
  },
  {
    id: 'H048',
    category: 'multi_turn',
    history: [
      {
        role: 'assistant',
        content: 'What did you do to the frozen surface of the lake?',
      },
    ],
    message: 'We broke the ice.',
    expected: {
      language: 'en',
      correct: true,
      idioms: [
        {
          phrase: 'break the ice',
          aliases: ['broke the ice'],
          context: 'literal',
        },
      ],
    },
    reference: 'The speakers broke actual ice on the lake.',
    reviewCriteria: 'Prioritize the physical context from the previous turn.',
  },
  {
    id: 'H049',
    category: 'multi_turn',
    history: [
      {
        role: 'assistant',
        content: 'How did you make the new team members comfortable?',
      },
    ],
    message: 'We broke the ice.',
    expected: {
      language: 'en',
      correct: true,
      idioms: [
        {
          phrase: 'break the ice',
          aliases: ['broke the ice'],
          context: 'idiomatic',
        },
      ],
    },
    reference: 'They made social interaction more comfortable.',
    reviewCriteria: 'Interpret the expression using the social context.',
  },
  {
    id: 'H050',
    category: 'multi_turn',
    history: [
      {
        role: 'assistant',
        content: 'The word efficient means using resources well.',
      },
    ],
    message: 'Apa bedanya dengan effective?',
    expected: { language: 'id', correct: null },
    reference: 'Efficient berfokus pada penggunaan sumber daya; effective pada pencapaian tujuan.',
    reviewCriteria: 'Resolve the comparison using the previous conversation.',
  },
];
