import type { LanguageDetectionResult } from '../language/language.types.js';

import type { ConversationContext } from './conversation.context.js';

export type ConversationRoutingVersion = 'V7.2.1' | 'V7.3';

export type ConversationRoute =
  'baseline' | 'english' | 'indonesian_conversation' | 'indonesian_question' | 'mixed';

export interface ConversationRoutingDecision {
  version: ConversationRoutingVersion;

  route: ConversationRoute;

  language: 'en' | 'id' | 'mixed' | 'unknown';

  confidence: number;

  allowEmptyIndonesianExplanation: boolean;

  enforceLanguage: boolean;
}

export function resolveConversationRoute(
  context: ConversationContext,
  detection?: LanguageDetectionResult,
  version: ConversationRoutingVersion = 'V7.2.1',
): ConversationRoutingDecision {
  const baseline: ConversationRoutingDecision = {
    version,

    route: 'baseline',

    language: detection?.language ?? 'unknown',

    confidence: detection?.confidence ?? 0,

    allowEmptyIndonesianExplanation: false,

    enforceLanguage: false,
  };

  if (version === 'V7.2.1' || !detection) {
    return baseline;
  }

  if (
    detection.language === 'mixed' &&
    detection.confidenceLevel !== 'low' &&
    detection.scores.en >= 4 &&
    detection.scores.id >= 4
  ) {
    return {
      ...baseline,

      route: 'mixed',
    };
  }

  if (detection.confidenceLevel !== 'high' || detection.informativeTokenCount < 3) {
    return baseline;
  }

  if (detection.language === 'en') {
    return {
      ...baseline,

      route: 'english',

      enforceLanguage: detection.scores.id === 0,
    };
  }

  if (detection.language === 'id') {
    const isQuestion =
      context.language.intent === 'language_question' || context.language.intent === 'translation';

    return {
      ...baseline,

      route: isQuestion ? 'indonesian_question' : 'indonesian_conversation',

      allowEmptyIndonesianExplanation: !isQuestion,

      enforceLanguage: detection.scores.en === 0,
    };
  }

  return baseline;
}
