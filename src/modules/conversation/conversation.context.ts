import { idiomService } from '../idiom/idiom.service.js';

import { conversationLanguageDetector } from './conversation.language.js';

import { conversationEvidenceEngine } from './conversation.evidence.js';

import type { ContextEvidence } from './conversation.evidence.js';

import type { LanguageContext } from './conversation.language.js';

import type { ConversationMode, ConversationMessage } from './conversation.types.js';

export interface ConversationIdiomHint {
  phrase: string;
  matchedText: string;
  figurativeMeaning: string | null;
  suggestedContext: 'idiomatic' | 'literal' | 'ambiguous';
  evidence: ContextEvidence;
}

export interface ConversationContext {
  language: LanguageContext;
  idiomHints: ConversationIdiomHint[];
  hasHistory: boolean;
}

export class ConversationContextBuilder {
  build(
    message: string,
    mode: ConversationMode,
    history: ConversationMessage[] = [],
  ): ConversationContext {
    const detection = idiomService.detect(message);

    const language = conversationLanguageDetector.detect(message);

    const idiomHints = detection.idioms.map((idiom) => {
      const evidence = conversationEvidenceEngine.resolve(idiom.phrase, message, history);

      const suggestedContext = evidence.source !== 'none' ? evidence.context : idiom.context;

      return {
        phrase: idiom.phrase,
        matchedText: idiom.matchedText,

        suggestedContext,

        figurativeMeaning:
          suggestedContext === 'idiomatic'
            ? mode === 'bilingual'
              ? idiom.meaning.id
              : idiom.meaning.en
            : null,

        evidence,
      };
    });

    return {
      language,
      idiomHints,
      hasHistory: history.length > 0,
    };
  }
}

export const conversationContextBuilder = new ConversationContextBuilder();
