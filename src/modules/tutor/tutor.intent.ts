import { conversationLanguageDetector } from '../conversation/conversation.language.js';

import type { TutorIntent } from './tutor.types.js';

export class TutorIntentDetector {
  detect(message: string): TutorIntent {
    const context = conversationLanguageDetector.detect(message);

    switch (context.intent) {
      case 'translation':
        return 'translation';

      case 'language_question':
        return 'language_question';

      default:
        return 'conversation';
    }
  }
}

export const tutorIntentDetector = new TutorIntentDetector();
