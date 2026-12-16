import { compactResponseSchema } from './conversation.compact.schema.js';

import type { CompactResponse, CompactResponseSchema } from './conversation.compact.schema.js';

import type { ConversationContext } from './conversation.context.js';

export interface ConversationValidationResult {
  data: CompactResponse | null;

  validSchema: boolean;

  normalizedFields: string[];

  validationError: string | null;
}

export class ConversationValidator {
  validate(
    input: unknown,
    context: ConversationContext,
    schema: CompactResponseSchema = compactResponseSchema,
  ): ConversationValidationResult {
    const normalizedFields: string[] = [];

    if (!this.isRecord(input)) {
      return this.invalid(
        'Response must be a JSON object',

        normalizedFields,
      );
    }

    const normalized: Record<string, unknown> = {
      ...input,
    };

    if (normalized.correct === true || normalized.correct === null) {
      if (normalized.fix === undefined) {
        normalized.fix = null;

        normalizedFields.push('fix');
      }

      if (normalized.edits === undefined) {
        normalized.edits = [];

        normalizedFields.push('edits');
      }
    }

    if (normalized.idioms === undefined && context.idiomHints.length === 0) {
      normalized.idioms = [];

      normalizedFields.push('idioms');
    }

    const validation = schema.safeParse(normalized);

    if (!validation.success) {
      return this.invalid(
        JSON.stringify(validation.error.issues),

        normalizedFields,
      );
    }

    const missingIdioms = this.findMissingIdioms(
      validation.data,

      context,
    );

    if (missingIdioms.length > 0) {
      return this.invalid(
        `Missing idiom analysis: ${missingIdioms.join(', ')}`,

        normalizedFields,
      );
    }

    return {
      data: validation.data,

      validSchema: true,

      normalizedFields,

      validationError: null,
    };
  }

  private findMissingIdioms(data: CompactResponse, context: ConversationContext): string[] {
    return context.idiomHints
      .filter((hint) => {
        const canonical = this.normalizePhrase(hint.phrase);

        const matched = this.normalizePhrase(hint.matchedText);

        return !data.idioms.some((idiom) => {
          const phrase = this.normalizePhrase(idiom.phrase);

          return phrase === canonical || phrase === matched;
        });
      })
      .map((hint) => hint.phrase);
  }

  private normalizePhrase(value: string): string {
    return value
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[’‘]/g, "'")
      .replace(/[^\p{L}\p{N}']+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private invalid(
    validationError: string,
    normalizedFields: string[],
  ): ConversationValidationResult {
    return {
      data: null,

      validSchema: false,

      normalizedFields,

      validationError,
    };
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }
}

export const conversationValidator = new ConversationValidator();
