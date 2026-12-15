import type { LanguageBenchmarkCase, SupportedLanguage } from './language.types.js';

type Category = LanguageBenchmarkCase['category'];

function createCases(
  category: Category,
  language: SupportedLanguage,
  texts: string[],
  start: number,
): LanguageBenchmarkCase[] {
  return texts.map((text, index) => ({
    id: `L${String(start + index).padStart(3, '0')}`,
    category,
    text,
    expected: language,
  }));
}

const english = createCases(
  'english',
  'en',
  [
    'I went to the supermarket this afternoon.',
    'She has been waiting for an hour.',
    'We should finish the report tomorrow.',
    'They are building a new house.',
    'Could you help me with this?',
    'He did not receive the document.',
    'The weather was nice yesterday.',
    'I have a problem with my laptop.',
    'Our server is working normally.',
    'The API returns an unexpected response.',

    // Incorrect English grammar must still be English.
    'My sister have a new job.',
    'He did not went to school.',
    'There is many students in the classroom.',
    'I am agree with your suggestion.',
    'She can speaks English.',
    'We was very busy yesterday.',
    'I have never eat this food.',
    'He go to the office every morning.',

    // Short and conversational.
    'Hello',
    'Thanks',
    'Yes',
    'Good evening.',
    'Not really.',
    "I'm ready.",
    "I haven't finished yet.",
  ],
  1,
);

const indonesian = createCases(
  'indonesian',
  'id',
  [
    'Saya pergi ke kantor tadi pagi.',
    'Aku sedang membaca buku.',
    'Dia belum pulang dari sekolah.',
    'Kami akan pergi besok.',
    'Mereka sudah menyelesaikan pekerjaan.',
    'Kamu bisa membantu saya?',
    'Saya ingin belajar setiap hari.',
    'Hari ini cuacanya sangat bagus.',
    'Saya sedang memperbaiki bug.',
    'Server saya belum bisa dijalankan.',
    'API ini mengembalikan data yang salah.',
    'Tolong periksa database itu.',
    'Saya sudah deploy ke server.',
    'Tim kami sedang review pull request.',
    'Laptop saya tidak bisa digunakan.',
    'Gue lagi kerja nih.',
    'Aku nggak tahu jawabannya.',
    'Kok masih belum bisa ya?',
    'Udah bagus banget.',
    'Boleh coba lagi nanti?',
    'Halo',
    'Iya',
    'Maaf',
    'Selamat pagi.',
    'Terima kasih.',
  ],
  26,
);

const mixed = createCases(
  'mixed',
  'mixed',
  [
    'Saya sudah selesai, but I need your help.',
    'I am working sekarang dan belum selesai.',
    'Aku mau makan because I am hungry.',
    'We need to finish this, tapi waktunya kurang.',
    'Saya belum tahu what we should do.',
    'He is my friend dan dia tinggal di Jakarta.',
    'I have a question tentang pekerjaan saya.',
    'Mereka sudah pulang, but we are still here.',
    'I want to learn, tapi saya tidak punya waktu.',
    'Saya sedang belajar and I really enjoy it.',
    'We can start besok kalau kamu sudah siap.',
    'Aku tidak mengerti what you mean.',
    'They have arrived, tetapi kami belum siap.',
    'I will call you nanti setelah saya pulang.',
    'Saya masih bekerja because the task is difficult.',
    'She is very happy karena dia sudah selesai.',
    'Aku belum makan, and I am really hungry.',
    'This is my book dan itu buku kamu.',
    'Saya mau istirahat, but we have more work.',
    'I need your help karena saya tidak paham.',
  ],
  51,
);

const unknown = createCases(
  'unknown',
  'unknown',
  [
    '12345',
    '...',
    '👍',
    'API',
    'JSON',
    'ESP32',
    'MongoDB',
    'Jakarta',
    'Ruma',
    'https://example.com',
    'hello@example.com',
    'OK',
    'xyzabc',
    'こんにちは',
    '你好',
  ],
  71,
);

const indonesianQuestions = createCases(
  'language_question',
  'id',
  [
    'Apa arti kata consistent?',
    'Apa perbedaan antara choose dan select?',
    'Apa arti "I have been working"?',
    'Kenapa harus menggunakan has?',
    'Bagaimana cara mengatakan saya ingin pulang?',
    'Bahasa Inggrisnya saya sedang makan apa?',
    'Tolong terjemahkan kalimat ini.',
    'Apa maksud dari kata "appropriate"?',
    'Apa bedanya "do" dan "does"?',
    'Tolong jelaskan penggunaan present perfect.',
  ],
  86,
);

const englishQuestions = createCases(
  'language_question',
  'en',
  [
    'What does "terima kasih" mean?',
    'What is the meaning of "selamat pagi"?',
    'How do I say "saya ingin makan" in English?',
    'What is the difference between make and do?',
    'When should I use the word reliable?',
  ],
  96,
);

export const languageBenchmarkDataset: LanguageBenchmarkCase[] = [
  ...english,
  ...indonesian,
  ...mixed,
  ...unknown,
  ...indonesianQuestions,
  ...englishQuestions,
];
