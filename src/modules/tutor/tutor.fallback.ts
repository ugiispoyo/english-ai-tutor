import type { ConversationMode } from '../conversation/conversation.types.js';

import type { TutorData, TutorFallbackReason } from './tutor.types.js';

export class TutorFallbackBuilder {
  build(mode: ConversationMode, reason: TutorFallbackReason): TutorData {
    const message = this.getMessage(mode, reason);

    return {
      detectedLanguage: null,

      isCorrect: null,

      correctedSentence: null,

      naturalAlternative: null,

      corrections: [],

      idioms: [],

      explanation: '',

      reply: 'Could you try again?',

      speech: message,
    };
  }

  private getMessage(mode: ConversationMode, reason: TutorFallbackReason): string {
    const bilingual = mode === 'bilingual';

    switch (reason) {
      case 'DEADLINE_EXCEEDED':
      case 'PROVIDER_TIMEOUT':
        return bilingual
          ? 'Maaf, respons saya belum siap. Could you try again?'
          : 'Sorry, my response is taking too long. Could you try again?';

      case 'PROVIDER_RATE_LIMIT':
        return bilingual
          ? 'Maaf, layanan sedang sibuk. Please try again shortly.'
          : 'The service is busy. Please try again shortly.';

      case 'INVALID_JSON':
      case 'INVALID_SCHEMA':
      case 'INCOMPLETE_RESPONSE':
        return bilingual
          ? 'Maaf, saya belum bisa memberikan jawaban yang tepat. Could you try again?'
          : 'Sorry, I could not prepare a reliable answer. Could you try again?';

      default:
        return bilingual
          ? 'Maaf, layanan sedang mengalami gangguan. Could you try again?'
          : 'Sorry, the service is unavailable. Could you try again?';
    }
  }
}

export const tutorFallbackBuilder = new TutorFallbackBuilder();
