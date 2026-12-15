import type { CompactResponse } from './conversation.compact.schema.js';
import type { ConversationContext } from './conversation.context.js';
import type { ConversationMode } from './conversation.types.js';

export interface IdiomGuardResult {
  data: CompactResponse;
  warnings: string[];
}

export class ConversationIdiomGuard {
  apply(
    data: CompactResponse,
    context: ConversationContext,
    mode: ConversationMode,
  ): IdiomGuardResult {
    const warnings: string[] = [];

    // Avoid interfering with grammar corrections
    // and direct language questions.
    if (data.correct !== true || context.language.intent !== 'unknown') {
      return {
        data,
        warnings,
      };
    }

    const idioms = data.idioms.map((idiom) => {
      const candidate = context.idiomHints.find(
        (item) =>
          this.normalize(item.phrase) === this.normalize(idiom.phrase) ||
          this.normalize(item.matchedText) === this.normalize(idiom.phrase),
      );

      if (!candidate) {
        return idiom;
      }

      const evidence = candidate.evidence;

      if (evidence.source !== 'none' && evidence.context !== idiom.context) {
        warnings.push(`Context conflict: ${idiom.phrase}`);

        return {
          ...idiom,
          context: 'ambiguous' as const,
          meaning: this.ambiguousMeaning(mode),
        };
      }

      return idiom;
    });

    if (warnings.length === 0) {
      return {
        data,
        warnings,
      };
    }

    return {
      data: {
        ...data,
        idioms,
        why:
          mode === 'bilingual'
            ? 'Makna ungkapan ini perlu dipastikan dari konteks.'
            : 'The intended meaning needs clarification.',
        reply: 'Could you clarify what you mean?',
      },
      warnings,
    };
  }

  private ambiguousMeaning(mode: ConversationMode): string {
    return mode === 'bilingual'
      ? 'Makna literal atau figuratif perlu dipastikan.'
      : 'The literal or figurative meaning needs clarification.';
  }

  private normalize(value: string): string {
    return value.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ');
  }
}

export const conversationIdiomGuard = new ConversationIdiomGuard();
