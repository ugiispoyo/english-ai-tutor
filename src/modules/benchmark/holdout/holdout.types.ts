import type {
  ConversationMessage,
  ConversationMode,
  EnglishLevel,
} from '../../conversation/conversation.types.js';

import type { ConversationResult } from '../../conversation/conversation.service.js';

export type HoldoutCategory =
  | 'grammar'
  | 'correct_sentence'
  | 'professional'
  | 'indonesian_question'
  | 'english_question'
  | 'idiom'
  | 'multi_turn';

export type ExpectedLanguage = 'en' | 'id' | 'mixed';

export type ExpectedIdiomContext = 'idiomatic' | 'literal' | 'ambiguous';

export type SemanticDimension =
  'correction' | 'explanation' | 'idiomMeaning' | 'answerRelevance' | 'speechQuality';

export type ReviewScore = 0 | 1 | 2;

export type SemanticScores = Partial<Record<SemanticDimension, ReviewScore | null>>;

export interface ExpectedIdiom {
  phrase: string;
  aliases?: string[];
  context: ExpectedIdiomContext;
}

export interface HoldoutExpectation {
  language: ExpectedLanguage;
  correct: boolean | null;
  correctedSentence?: string;
  idioms?: ExpectedIdiom[];
  allowClarification?: boolean;
}

export interface HoldoutCase {
  id: string;
  category: HoldoutCategory;
  message: string;
  expected: HoldoutExpectation;
  reference: string;
  reviewCriteria: string;
  history?: ConversationMessage[];
}

export interface HoldoutResult {
  test: HoldoutCase;
  response: ConversationResult | null;
  error: string | null;
  wallTimeMs: number;
}

export interface HoldoutRun {
  version: string;
  model: string;
  mode: ConversationMode;
  level: EnglishLevel;
  startedAt: string;
  finishedAt: string | null;
  expectedTotal: number;
  results: HoldoutResult[];
}

export interface SemanticReview {
  id: string;
  scores: SemanticScores;
  notes: string;
  clarification: 'safe' | 'unsafe' | 'not_applicable' | null;
}

export interface SemanticReviewFile {
  version: string;
  startedAt: string;
  reviews: SemanticReview[];
}
