export type SupportedLanguage = 'en' | 'id' | 'mixed' | 'unknown';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export interface LanguageEvidence {
  language: 'en' | 'id';
  source: 'function_word' | 'vocabulary' | 'pattern';
  value: string;
  weight: number;
}

export interface LanguageScores {
  en: number;
  id: number;
}

export interface LanguageDetectionResult {
  language: SupportedLanguage;
  confidence: number;
  confidenceLevel: ConfidenceLevel;

  scores: LanguageScores;
  evidence: LanguageEvidence[];

  tokenCount: number;
  informativeTokenCount: number;

  processingTimeMs: number;
}

export interface LanguageConsistencyResult {
  data: unknown;

  status: 'unchanged' | 'agreement' | 'repaired' | 'conflict';

  warnings: string[];
}

export interface LanguageBenchmarkCase {
  id: string;

  category: 'english' | 'indonesian' | 'mixed' | 'unknown' | 'language_question';

  text: string;

  expected: SupportedLanguage;
}
