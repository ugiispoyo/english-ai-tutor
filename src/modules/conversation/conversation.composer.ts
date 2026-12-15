import type { CompactResponse } from './conversation.compact.schema.js';
import type { TutorResponse } from './conversation.schema.js';
import type { ConversationMode } from './conversation.types.js';

export class ConversationComposer {
  compose(data: CompactResponse, mode: ConversationMode): TutorResponse {
    return {
      detectedLanguage: data.lang,

      isCorrect: data.correct,

      correctedSentence: data.correct === false ? data.fix : null,

      naturalAlternative: null,

      corrections: data.edits.map((edit) => ({
        original: edit.from,
        corrected: edit.to,
        reason: data.why,
      })),

      idioms: data.idioms,

      explanation: data.why,

      reply: data.reply,

      speech: this.buildSpeech(data, mode),
    };
  }

  private buildSpeech(data: CompactResponse, mode: ConversationMode): string {
    const parts: string[] = [];

    if (data.correct === false && data.fix) {
      const introduction = mode === 'bilingual' ? 'Kalimat yang benar adalah' : 'You should say';

      parts.push(this.withPunctuation(`${introduction}: ${data.fix}`));
    }

    if (data.why.trim()) {
      parts.push(this.withPunctuation(data.why));
    } else {
      const idiomExplanation = this.buildIdiomExplanation(data, mode);

      if (idiomExplanation) {
        parts.push(idiomExplanation);
      }
    }

    parts.push(data.reply.trim());

    return parts.join(' ');
  }

  private buildIdiomExplanation(data: CompactResponse, mode: ConversationMode): string {
    const idiom = data.idioms.find((item) => item.context !== 'literal');

    if (!idiom) {
      return '';
    }

    if (idiom.context === 'ambiguous') {
      return mode === 'bilingual'
        ? 'Ungkapan ini bisa memiliki beberapa arti tergantung konteks.'
        : 'This expression can have different meanings depending on context.';
    }

    const explanation =
      mode === 'bilingual'
        ? `${idiom.phrase} artinya ${idiom.meaning}`
        : `${idiom.phrase} means ${idiom.meaning}`;

    return this.withPunctuation(explanation);
  }

  private withPunctuation(value: string): string {
    const text = value.trim();

    return /[.!?]$/.test(text) ? text : `${text}.`;
  }
}

export const conversationComposer = new ConversationComposer();
