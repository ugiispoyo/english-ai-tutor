import { isEnglishEligible } from '../language/language.eligibility.js';

import type { LanguageDetectionResult } from '../language/language.types.js';

import { grammarDetector, grammarDetectorV11 } from './grammar.detector.js';

import type { GrammarDetector } from './grammar.detector.js';

import type { GrammarDetectionResult } from './grammar.types.js';

import type { GrammarEngineMode } from './grammar.version.js';

export type { GrammarEngineMode } from './grammar.version.js';

export function selectGrammarDetector(mode: GrammarEngineMode): GrammarDetector | undefined {
  switch (mode) {
    case 'V1':
      return grammarDetector;

    case 'V1.1':
      return grammarDetectorV11;

    case 'off':
    default:
      return undefined;
  }
}

export function detectGrammarForConversation(
  message: string,
  mode: GrammarEngineMode,
  language?: LanguageDetectionResult,
): GrammarDetectionResult | undefined {
  const detector = selectGrammarDetector(mode);

  if (!detector) {
    return undefined;
  }

  if (!language || !isEnglishEligible(language)) {
    return undefined;
  }

  return detector.detect(message);
}
