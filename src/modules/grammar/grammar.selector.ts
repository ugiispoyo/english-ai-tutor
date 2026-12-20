import { grammarDetector, grammarDetectorV11 } from './grammar.detector.js';

import type { GrammarDetectionResult } from './grammar.types.js';

import type { GrammarEngineMode } from './grammar.version.js';

import type { LanguageDetectionResult } from '../language/language.types.js';

export function selectGrammarDetector(mode: GrammarEngineMode) {
  switch (mode) {
    case 'V1':
      return grammarDetector;

    case 'V1.1':
      return grammarDetectorV11;

    case 'off':
      return undefined;
  }
}

export function detectGrammarForConversation(
  message: string,
  mode: GrammarEngineMode,
  languageDetection?: LanguageDetectionResult,
): GrammarDetectionResult | undefined {
  const detector = selectGrammarDetector(mode);

  if (!detector) {
    return undefined;
  }

  if (
    !languageDetection ||
    languageDetection.language !== 'en' ||
    languageDetection.confidenceLevel !== 'high' ||
    languageDetection.informativeTokenCount < 3
  ) {
    return undefined;
  }

  return detector.detect(message, 'en');
}
