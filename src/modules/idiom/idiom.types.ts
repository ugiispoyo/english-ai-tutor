export type IdiomCategory =
  'daily_conversation' | 'workplace' | 'emotion' | 'social' | 'decision' | 'time' | 'effort';

export type IdiomContext = 'idiomatic' | 'literal' | 'ambiguous';

export interface IdiomEntry {
  id: string;
  phrase: string;
  category: IdiomCategory;
  meaning: {
    en: string;
    id: string;
  };
  pattern: string;
  example: string;
  verified: boolean;
}

export interface IdiomMatch {
  id: string;
  phrase: string;
  matchedText: string;
  category: IdiomCategory;
  meaning: {
    en: string;
    id: string;
  };
  example: string;
  context: IdiomContext;
  requiresContextValidation: boolean;
  startIndex: number;
  endIndex: number;
}

export interface IdiomDetectionResult {
  original: string;
  hasIdiomCandidates: boolean;
  totalDetected: number;
  idioms: IdiomMatch[];
  metrics: {
    processingTimeMs: number;
    dictionarySize: number;
  };
}
