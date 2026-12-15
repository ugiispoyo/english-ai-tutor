export type LanguageHint = 'id' | 'unknown';

export type IntentHint = 'language_question' | 'translation' | 'unknown';

export interface LanguageContext {
  language: LanguageHint;
  intent: IntentHint;
}

export class ConversationLanguageDetector {
  private readonly questionPatterns = [
    /\b(?:apa|apakah)\s+(?:arti|maksud|beda|perbedaan)\b/i,
    /\b(?:kenapa|mengapa)\s+(?:harus|perlu|pakai|menggunakan)\b/i,
    /\b(?:bagaimana|gimana)\s+cara\b/i,
    /\b(?:jelaskan|tolong jelaskan)\b/i,
    /\b(?:artinya|maksudnya)\s+apa\b/i,
  ];

  private readonly translationPatterns = [
    /\b(?:bagaimana|gimana)\s+cara\s+(?:mengatakan|bilang)\b/i,
    /\b(?:tolong\s+)?(?:terjemahkan|artikan)\b/i,
    /\b(?:bahasa inggrisnya|bahasa indonesianya)\b/i,
    /\bdalam bahasa (?:inggris|indonesia)\b/i,
  ];

  detect(message: string): LanguageContext {
    const text = message.normalize('NFKC').trim().toLowerCase();

    if (this.translationPatterns.some((pattern) => pattern.test(text))) {
      return {
        language: 'id',
        intent: 'translation',
      };
    }

    if (this.questionPatterns.some((pattern) => pattern.test(text))) {
      return {
        language: 'id',
        intent: 'language_question',
      };
    }

    return {
      language: 'unknown',
      intent: 'unknown',
    };
  }
}

export const conversationLanguageDetector = new ConversationLanguageDetector();
