export type GrammarStatus = 'valid' | 'incorrect' | 'uncertain' | 'skipped';

export type GrammarCategory =
  | 'subject_verb_agreement'
  | 'auxiliary'
  | 'modal'
  | 'tense'
  | 'article'
  | 'quantifier'
  | 'conditional'
  | 'verb_complement'
  | 'valid_construction';

export interface GrammarToken {
  text: string;
  normalized: string;
  startIndex: number;
  endIndex: number;
}

export interface GrammarEvidence {
  ruleId: string;

  category: GrammarCategory;

  original: string;

  replacement: string;

  startIndex: number;

  endIndex: number;

  confidence: number;

  explanation: {
    en: string;
    id: string;
  };
}

export interface GrammarProtection {
  ruleId: string;

  original: string;

  allowedAlternative: string;

  startIndex: number;

  endIndex: number;

  coversEntireSentence: boolean;

  confidence: number;

  explanation: string;
}

export interface GrammarDetectionResult {
  original: string;

  status: GrammarStatus;

  confidence: number;

  isCorrect: boolean | null;

  errors: GrammarEvidence[];

  protections: GrammarProtection[];

  suggestedSentence: string | null;

  tokenCount: number;

  processingTimeMs: number;
}

export interface GrammarBenchmarkCase {
  id: string;

  category: GrammarCategory | 'general';

  text: string;

  expectedCorrect: boolean;

  expectedCorrection?: string;
}
