import type { IdiomContext } from '../idiom/idiom.types.js';

interface ExpectedMatch {
  id: string;
  context: IdiomContext;
}

interface IdiomBenchmarkCase {
  id: string;
  text: string;
  expected: ExpectedMatch[];
}

export const idiomBenchmarkDataset: IdiomBenchmarkCase[] = [
  {
    id: 'I001',
    text: 'The exam was a piece of cake.',
    expected: [{ id: 'IDIOM_001', context: 'idiomatic' }],
  },
  {
    id: 'I002',
    text: 'I ate a piece of cake.',
    expected: [{ id: 'IDIOM_001', context: 'literal' }],
  },
  {
    id: 'I003',
    text: 'It is a piece of cake.',
    expected: [{ id: 'IDIOM_001', context: 'ambiguous' }],
  },
  {
    id: 'I004',
    text: 'Break a leg at your performance tonight!',
    expected: [{ id: 'IDIOM_002', context: 'idiomatic' }],
  },
  {
    id: 'I005',
    text: 'You could break a leg in an accident.',
    expected: [{ id: 'IDIOM_002', context: 'literal' }],
  },
  {
    id: 'I006',
    text: 'She spilled the beans about the secret.',
    expected: [{ id: 'IDIOM_004', context: 'idiomatic' }],
  },
  {
    id: 'I007',
    text: 'He spilled the beans on the kitchen floor.',
    expected: [{ id: 'IDIOM_004', context: 'literal' }],
  },
  {
    id: 'I008',
    text: 'He told a joke to break the ice.',
    expected: [{ id: 'IDIOM_008', context: 'idiomatic' }],
  },
  {
    id: 'I009',
    text: 'They used a hammer to break the ice.',
    expected: [{ id: 'IDIOM_008', context: 'literal' }],
  },
  {
    id: 'I010',
    text: 'We missed the boat on that opportunity.',
    expected: [{ id: 'IDIOM_041', context: 'idiomatic' }],
  },
  {
    id: 'I011',
    text: 'We missed the boat at the harbor.',
    expected: [{ id: 'IDIOM_041', context: 'literal' }],
  },
  {
    id: 'I012',
    text: 'He lost his cool.',
    expected: [{ id: 'IDIOM_029', context: 'idiomatic' }],
  },
  {
    id: 'I013',
    text: 'Let us call it a day.',
    expected: [{ id: 'IDIOM_015', context: 'idiomatic' }],
  },
  {
    id: 'I014',
    text: 'The exam was a piece of cake. We can call it a day.',
    expected: [
      { id: 'IDIOM_001', context: 'idiomatic' },
      { id: 'IDIOM_015', context: 'idiomatic' },
    ],
  },
  {
    id: 'I015',
    text: 'I am currently working on the backend API.',
    expected: [],
  },
  {
    id: 'I016',
    text: 'Yesterday, I went to the office.',
    expected: [],
  },
  {
    id: 'I017',
    text: 'I would like to eat some cake.',
    expected: [],
  },
  {
    id: 'I018',
    text: 'We need to discuss the API contract first.',
    expected: [],
  },
  {
    id: 'I019',
    text: 'THE EXAM WAS A PIECE OF CAKE.',
    expected: [{ id: 'IDIOM_001', context: 'idiomatic' }],
  },
  {
    id: 'I020',
    text: 'I ate a piece of cake. The exam was a piece of cake.',
    expected: [
      { id: 'IDIOM_001', context: 'literal' },
      { id: 'IDIOM_001', context: 'idiomatic' },
    ],
  },
];
