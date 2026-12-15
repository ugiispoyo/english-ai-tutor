import { compactResponseSchema } from './conversation.compact.schema.js';

import type { CompactResponse } from './conversation.compact.schema.js';

import type { ConversationContext } from './conversation.context.js';

export interface ConversationValidationResult {
  data: CompactResponse | null;
  validSchema: boolean;
  normalizedFields: string[];
  validationError: string | null;
}

export class ConversationValidator {
  private normalizePhrase(value: string): string {
    return value
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  private findMissingIdioms(data: CompactResponse, context: ConversationContext): string[] {
    const returnedPhrases = new Set(data.idioms.map((item) => this.normalizePhrase(item.phrase)));

    return context.idiomHints
      .filter((candidate) => {
        const canonical = this.normalizePhrase(candidate.phrase);

        const matched = this.normalizePhrase(candidate.matchedText);

        return !returnedPhrases.has(canonical) && !returnedPhrases.has(matched);
      })
      .map((item) => item.phrase);
  }
  validate(input: unknown, context: ConversationContext): ConversationValidationResult {
    const normalizedFields: string[] = [];

    if (!this.isRecord(input)) {
      return {
        data: null,
        validSchema: false,
        normalizedFields,
        validationError: 'Response must be a JSON object',
      };
    }

    const normalized: Record<string, unknown> = {
      ...input,
    };

    // No correction is required.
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

    // Only default idioms when no candidate is detected.
    if (normalized.idioms === undefined && context.idiomHints.length === 0) {
      normalized.idioms = [];
      normalizedFields.push('idioms');
    }

    const validation = compactResponseSchema.safeParse(normalized);

    if (!validation.success) {
      return {
        data: null,
        validSchema: false,
        normalizedFields,
        validationError: JSON.stringify(validation.error.issues),
      };
    }

    const missingIdioms = this.findMissingIdioms(validation.data, context);

    if (missingIdioms.length > 0) {
      return {
        data: null,
        validSchema: false,
        normalizedFields,
        validationError: `Missing idiom analysis: ${missingIdioms.join(', ')}`,
      };
    }

    return {
      data: validation.data,
      validSchema: true,
      normalizedFields,
      validationError: null,
    };
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }
}

export const conversationValidator = new ConversationValidator();
