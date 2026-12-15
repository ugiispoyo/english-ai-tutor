export type Language = 'en' | 'id';

export type LanguagePair = 'en-id' | 'id-en';

export interface TranslationInput {
  text: string;
  sourceLanguage: Language;
  targetLanguage: Language;
}

export interface TranslationMetrics {
  ttftMs: number | null;
  totalTimeMs: number;
  generationTimeMs: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  tokensPerSecond: number | null;
  chunks: number;
  characters: number;
}

export interface TranslationResult {
  model: string;
  original: string;
  translated: string;
  sourceLanguage: Language;
  targetLanguage: Language;
  languagePair: LanguagePair;
  metrics: TranslationMetrics;
}
