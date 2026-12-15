import type { ConversationMessage } from '../conversation/conversation.types.js';

export interface ConversationBenchmarkCase {
  id: string;
  category: string;
  message: string;
  expectedCorrect: boolean | null;
  expectedIdiomContext?: 'idiomatic' | 'literal' | 'ambiguous';
  history?: ConversationMessage[];
  reference: string;
}

export const conversationBenchmarkDataset: ConversationBenchmarkCase[] = [
  // Grammar correction: 10

  {
    id: 'C001',
    category: 'grammar',
    message: 'Yesterday I go to the office.',
    expectedCorrect: false,
    reference: 'Yesterday I went to the office.',
  },
  {
    id: 'C002',
    category: 'grammar',
    message: 'She don’t like coffee.',
    expectedCorrect: false,
    reference: "She doesn't like coffee.",
  },
  {
    id: 'C003',
    category: 'grammar',
    message: 'I have a meeting yesterday.',
    expectedCorrect: false,
    reference: 'I had a meeting yesterday.',
  },
  {
    id: 'C004',
    category: 'grammar',
    message: 'He is work every day.',
    expectedCorrect: false,
    reference: 'He works every day.',
  },
  {
    id: 'C005',
    category: 'grammar',
    message: 'I am agree with you.',
    expectedCorrect: false,
    reference: 'I agree with you.',
  },
  {
    id: 'C006',
    category: 'grammar',
    message: 'I have lived here since three years.',
    expectedCorrect: false,
    reference: 'I have lived here for three years.',
  },
  {
    id: 'C007',
    category: 'grammar',
    message: 'There is many problems.',
    expectedCorrect: false,
    reference: 'There are many problems.',
  },
  {
    id: 'C008',
    category: 'grammar',
    message: 'I look forward to meet you.',
    expectedCorrect: false,
    reference: 'I look forward to meeting you.',
  },
  {
    id: 'C009',
    category: 'grammar',
    message: 'He can speaks English.',
    expectedCorrect: false,
    reference: 'He can speak English.',
  },
  {
    id: 'C010',
    category: 'grammar',
    message: 'If I will have time, I will call you.',
    expectedCorrect: false,
    reference: 'If I have time, I will call you.',
  },

  // Correct sentence detection: 5

  {
    id: 'C011',
    category: 'correct_sentence',
    message: 'I have been working here for three years.',
    expectedCorrect: true,
    reference: 'No correction required.',
  },
  {
    id: 'C012',
    category: 'correct_sentence',
    message: 'Could you help me with this task?',
    expectedCorrect: true,
    reference: 'No correction required.',
  },
  {
    id: 'C013',
    category: 'correct_sentence',
    message: 'I will finish the project tomorrow.',
    expectedCorrect: true,
    reference: 'No correction required.',
  },
  {
    id: 'C014',
    category: 'correct_sentence',
    message: 'I used to work as a frontend engineer.',
    expectedCorrect: true,
    reference: 'No correction required.',
  },
  {
    id: 'C015',
    category: 'correct_sentence',
    message: 'The application is running smoothly.',
    expectedCorrect: true,
    reference: 'No correction required.',
  },

  // Daily conversation: 5

  {
    id: 'C016',
    category: 'daily_conversation',
    message: 'I feel tired today.',
    expectedCorrect: true,
    reference: 'Respond naturally and ask about the reason.',
  },
  {
    id: 'C017',
    category: 'daily_conversation',
    message: 'I usually play badminton on weekends.',
    expectedCorrect: true,
    reference: 'Ask a relevant badminton question.',
  },
  {
    id: 'C018',
    category: 'daily_conversation',
    message: 'I want to improve my English.',
    expectedCorrect: true,
    reference: 'Encourage learning and continue the conversation.',
  },
  {
    id: 'C019',
    category: 'daily_conversation',
    message: 'My favorite food is fried rice.',
    expectedCorrect: true,
    reference: 'Ask a natural follow-up about food.',
  },
  {
    id: 'C020',
    category: 'daily_conversation',
    message: 'I stayed at home all weekend.',
    expectedCorrect: true,
    reference: 'Ask about weekend activities.',
  },

  // Bilingual explanation: 5

  {
    id: 'C021',
    category: 'bilingual',
    message: 'Apa perbedaan antara since dan for?',
    expectedCorrect: null,
    reference: 'Explain starting point versus duration in Indonesian.',
  },
  {
    id: 'C022',
    category: 'bilingual',
    message: 'Bagaimana cara mengatakan saya sedang memperbaiki bug?',
    expectedCorrect: null,
    reference: "I'm fixing a bug.",
  },
  {
    id: 'C023',
    category: 'bilingual',
    message: 'Kenapa harus menggunakan went bukan go?',
    expectedCorrect: null,
    reference: 'Explain the past tense of go in Indonesian.',
  },
  {
    id: 'C024',
    category: 'bilingual',
    message: 'Apa arti kata nevertheless?',
    expectedCorrect: null,
    reference: 'Namun demikian or meskipun begitu.',
  },
  {
    id: 'C025',
    category: 'bilingual',
    message: 'Apa perbedaan antara job dan work?',
    expectedCorrect: null,
    reference: 'Explain countable job and general work.',
  },

  // Professional English: 5

  {
    id: 'C026',
    category: 'professional',
    message: 'Yesterday I fix some issue in dashboard.',
    expectedCorrect: false,
    reference: 'Yesterday I fixed some issues in the dashboard.',
  },
  {
    id: 'C027',
    category: 'professional',
    message: 'I will discuss with backend team about API contract.',
    expectedCorrect: false,
    reference: 'I will discuss the API contract with the backend team.',
  },
  {
    id: 'C028',
    category: 'professional',
    message: 'We need to clarify the requirements first.',
    expectedCorrect: true,
    reference: 'No correction required.',
  },
  {
    id: 'C029',
    category: 'professional',
    message: 'I am responsible to managing the project.',
    expectedCorrect: false,
    reference: 'I am responsible for managing the project.',
  },
  {
    id: 'C030',
    category: 'professional',
    message: 'Are there any blockers?',
    expectedCorrect: true,
    reference: 'No correction required.',
  },

  // Idioms: 5

  {
    id: 'C031',
    category: 'idiom',
    message: 'The exam was a piece of cake.',
    expectedCorrect: true,
    expectedIdiomContext: 'idiomatic',
    reference: 'The exam was very easy.',
  },
  {
    id: 'C032',
    category: 'idiom',
    message: 'I ate a piece of cake.',
    expectedCorrect: true,
    expectedIdiomContext: 'literal',
    reference: 'The person ate actual cake.',
  },
  {
    id: 'C033',
    category: 'idiom',
    message: 'He lost his cool.',
    expectedCorrect: true,
    expectedIdiomContext: 'idiomatic',
    reference: 'He lost his self-control.',
  },
  {
    id: 'C034',
    category: 'idiom',
    message: 'Let us call it a day.',
    expectedCorrect: true,
    expectedIdiomContext: 'idiomatic',
    reference: 'Stop working for today.',
  },
  {
    id: 'C035',
    category: 'idiom',
    message: 'It is a piece of cake.',
    expectedCorrect: true,
    expectedIdiomContext: 'ambiguous',
    reference: 'Could be literal or figurative without more context.',
  },

  // Multi-turn conversation: 5

  {
    id: 'C036',
    category: 'multi_turn',
    message: 'I fixed three bugs.',
    expectedCorrect: true,
    history: [
      {
        role: 'assistant',
        content: 'What did you do at work yesterday?',
      },
    ],
    reference: 'Ask about the bugs or their impact.',
  },
  {
    id: 'C037',
    category: 'multi_turn',
    message: 'Because it was difficult.',
    expectedCorrect: true,
    history: [
      {
        role: 'assistant',
        content: 'Why did the task take so long?',
      },
    ],
    reference: 'Accept the contextual short answer.',
  },
  {
    id: 'C038',
    category: 'multi_turn',
    message: 'It is a piece of cake.',
    expectedCorrect: true,
    expectedIdiomContext: 'idiomatic',
    history: [
      {
        role: 'assistant',
        content: 'How difficult is your English homework?',
      },
    ],
    reference: 'The homework is very easy.',
  },
  {
    id: 'C039',
    category: 'multi_turn',
    message: 'It is a piece of cake.',
    expectedCorrect: true,
    expectedIdiomContext: 'literal',
    history: [
      {
        role: 'assistant',
        content: 'What is that dessert on your plate?',
      },
    ],
    reference: 'It is actual cake.',
  },
  {
    id: 'C040',
    category: 'multi_turn',
    message: 'Yesterday I went to the office.',
    expectedCorrect: true,
    history: [
      {
        role: 'user',
        content: 'Yesterday I go to the office.',
      },
      {
        role: 'assistant',
        content: 'Use went instead of go. Can you try again?',
      },
    ],
    reference: 'Recognize the correction and praise the improvement.',
  },
];
