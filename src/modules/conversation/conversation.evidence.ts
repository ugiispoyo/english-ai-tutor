import type { ConversationMessage } from './conversation.types.js';

export type EvidenceContext = 'idiomatic' | 'literal' | 'ambiguous';

export interface ContextEvidence {
  context: EvidenceContext;
  source: 'message' | 'history' | 'none';
  confidence: 'high' | 'low';
}

interface EvidenceRule {
  idiomatic: RegExp;
  literal: RegExp;
}

export class ConversationEvidenceEngine {
  private readonly rules: Record<string, EvidenceRule> = {
    'a piece of cake': {
      idiomatic:
        /\b(?:easy|difficult|difficulty|hard|challenge|task|exam|test|homework|assignment)\b/i,
      literal: /\b(?:eat|ate|eating|dessert|plate|slice|bake|baked|flavor|flavour|taste|bakery)\b/i,
    },

    'break the ice': {
      idiomatic: /\b(?:meeting|conversation|introduce|awkward|social|joke|comfortable)\b/i,
      literal: /\b(?:frozen|lake|hammer|freezer|surface|temperature|ice cubes)\b/i,
    },

    'spill the beans': {
      idiomatic: /\b(?:secret|truth|confidential|reveal|surprise)\b/i,
      literal: /\b(?:kitchen|bowl|plate|floor|cooking|container)\b/i,
    },

    'miss the boat': {
      idiomatic: /\b(?:opportunity|chance|investment|deadline)\b/i,
      literal: /\b(?:ferry|harbor|harbour|dock|port|sail|departure)\b/i,
    },
  };

  resolve(phrase: string, message: string, history: ConversationMessage[] = []): ContextEvidence {
    const rule = this.rules[phrase.toLowerCase()];

    if (!rule) {
      return this.unknown();
    }

    const currentEvidence = this.evaluate(message, rule);

    if (currentEvidence === 'conflict') {
      return this.unknown();
    }

    if (currentEvidence !== 'ambiguous') {
      return {
        context: currentEvidence,
        source: 'message',
        confidence: 'high',
      };
    }

    // Only inspect the latest conversational turn.
    const latest = history.at(-1);

    if (!latest) {
      return this.unknown();
    }

    const historyEvidence = this.evaluate(latest.content, rule);

    if (historyEvidence !== 'ambiguous' && historyEvidence !== 'conflict') {
      return {
        context: historyEvidence,
        source: 'history',
        confidence: 'low',
      };
    }

    return this.unknown();
  }

  private evaluate(text: string, rule: EvidenceRule): EvidenceContext | 'conflict' {
    const literal = rule.literal.test(text);
    const idiomatic = rule.idiomatic.test(text);

    if (literal && idiomatic) {
      return 'conflict';
    }

    if (literal) {
      return 'literal';
    }

    if (idiomatic) {
      return 'idiomatic';
    }

    return 'ambiguous';
  }

  private unknown(): ContextEvidence {
    return {
      context: 'ambiguous',
      source: 'none',
      confidence: 'low',
    };
  }
}

export const conversationEvidenceEngine = new ConversationEvidenceEngine();
