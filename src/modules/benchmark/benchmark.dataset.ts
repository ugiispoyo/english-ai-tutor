import type { TranslationInput } from '../translation/translation.types.js';

export interface BenchmarkCase extends TranslationInput {
  id: string;
  category: string;
  expected: string;
}

export const benchmarkDataset: BenchmarkCase[] = [
  {
    id: 'T001',
    category: 'daily_conversation',
    text: 'How was your day?',
    sourceLanguage: 'en',
    targetLanguage: 'id',
    expected: 'Bagaimana harimu?',
  },
  {
    id: 'T002',
    category: 'daily_conversation',
    text: 'Saya ingin belajar bahasa Inggris setiap hari.',
    sourceLanguage: 'id',
    targetLanguage: 'en',
    expected: 'I want to learn English every day.',
  },
  {
    id: 'T003',
    category: 'past_tense',
    text: 'Yesterday, I went to the office.',
    sourceLanguage: 'en',
    targetLanguage: 'id',
    expected: 'Kemarin, saya pergi ke kantor.',
  },
  {
    id: 'T004',
    category: 'future_tense',
    text: 'Besok saya akan menghadiri rapat.',
    sourceLanguage: 'id',
    targetLanguage: 'en',
    expected: 'Tomorrow, I will attend a meeting.',
  },
  {
    id: 'T005',
    category: 'workplace',
    text: 'We need to discuss the API contract first.',
    sourceLanguage: 'en',
    targetLanguage: 'id',
    expected: 'Kita perlu membahas kontrak API terlebih dahulu.',
  },
  {
    id: 'T006',
    category: 'technical',
    text: 'Saya sedang memperbaiki bug pada sistem pembayaran.',
    sourceLanguage: 'id',
    targetLanguage: 'en',
    expected: 'I am fixing a bug in the payment system.',
  },
  {
    id: 'T007',
    category: 'idiom',
    text: 'The exam was a piece of cake.',
    sourceLanguage: 'en',
    targetLanguage: 'id',
    expected: 'Ujian itu sangat mudah.',
  },
  {
    id: 'T008',
    category: 'professional',
    text: 'Could you clarify the requirements?',
    sourceLanguage: 'en',
    targetLanguage: 'id',
    expected: 'Bisakah Anda memperjelas persyaratannya?',
  },
  {
    id: 'T009',
    category: 'grammar',
    text: 'Saya sudah bekerja di perusahaan ini selama tiga tahun.',
    sourceLanguage: 'id',
    targetLanguage: 'en',
    expected: 'I have been working at this company for three years.',
  },
  {
    id: 'T010',
    category: 'workplace',
    text: 'Apakah ada kendala yang menghambat pekerjaanmu?',
    sourceLanguage: 'id',
    targetLanguage: 'en',
    expected: 'Are there any blockers preventing you from working?',
  },
];
