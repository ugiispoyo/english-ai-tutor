import { idiomDataset } from './idiom.dataset.js';

import type { IdiomContext, IdiomEntry, IdiomMatch } from './idiom.types.js';

interface CompiledIdiom {
  entry: IdiomEntry;
  regex: RegExp;
}

interface ContextRule {
  idiomatic: RegExp[];
  literal: RegExp[];
}

const contextRules: Record<string, ContextRule> = {
  IDIOM_001: {
    idiomatic: [/\b(?:exam|test|task|assignment|challenge|homework)\b/i],
    literal: [/\b(?:ate|eat|eating|bought|buy|baked|bake|slice|served)\b/i],
  },

  IDIOM_002: {
    idiomatic: [/\b(?:audition|performance|show|stage|good luck)\b/i],
    literal: [/\b(?:accident|injury|fracture|hospital|fall)\b/i],
  },

  IDIOM_004: {
    idiomatic: [/\b(?:secret|truth|surprise|confidential)\b/i],
    literal: [/\b(?:kitchen|floor|bowl|plate|cooking)\b/i],
  },

  IDIOM_008: {
    idiomatic: [/\b(?:meeting|conversation|joke|introduce|party)\b/i],
    literal: [/\b(?:frozen|lake|hammer|ice cubes)\b/i],
  },

  IDIOM_013: {
    idiomatic: [/\b(?:team|agree|understand|meeting|requirements)\b/i],
    literal: [/\b(?:book|document|paragraph|printed|chapter)\b/i],
  },

  IDIOM_039: {
    idiomatic: [/\b(?:decision|choose|choice|opinion|undecided)\b/i],
    literal: [/\b(?:garden|wooden|yard|climb|watching)\b/i],
  },

  IDIOM_041: {
    idiomatic: [/\b(?:opportunity|chance|investment|deal)\b/i],
    literal: [/\b(?:ferry|harbor|harbour|dock|port|island)\b/i],
  },
};

export class IdiomDetector {
  private readonly compiledIdioms: CompiledIdiom[];

  constructor() {
    this.compiledIdioms = idiomDataset.map((entry) => ({
      entry,
      regex: new RegExp(`\\b(?:${entry.pattern})\\b`, 'gi'),
    }));
  }

  detect(text: string): IdiomMatch[] {
    const normalized = this.normalize(text);

    const matches: IdiomMatch[] = [];

    for (const item of this.compiledIdioms) {
      for (const match of normalized.matchAll(item.regex)) {
        const startIndex = match.index;

        const endIndex = startIndex + match[0].length;

        const localContext = this.getLocalContext(normalized, startIndex, endIndex);

        const context = this.classifyContext(item.entry.id, localContext);

        matches.push({
          id: item.entry.id,

          phrase: item.entry.phrase,

          matchedText: text.slice(startIndex, endIndex),

          category: item.entry.category,

          meaning: item.entry.meaning,

          example: item.entry.example,

          context,

          requiresContextValidation: context === 'ambiguous',

          startIndex,
          endIndex,
        });
      }
    }

    return this.removeOverlappingMatches(matches);
  }

  private normalize(text: string): string {
    return text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s/g, ' ');
  }

  private getLocalContext(text: string, startIndex: number, endIndex: number): string {
    const before = text.slice(Math.max(0, startIndex - 100), startIndex);

    const after = text.slice(endIndex, endIndex + 100);

    const previousSentence = before.split(/[.!?;]/).pop() ?? '';

    const nextSentence = after.split(/[.!?;]/)[0] ?? '';

    return previousSentence + text.slice(startIndex, endIndex) + nextSentence;
  }

  private classifyContext(idiomId: string, text: string): IdiomContext {
    const rule = contextRules[idiomId];

    if (!rule) {
      return 'ambiguous';
    }

    const hasIdiomaticContext = rule.idiomatic.some((pattern) => pattern.test(text));

    const hasLiteralContext = rule.literal.some((pattern) => pattern.test(text));

    if (hasIdiomaticContext && !hasLiteralContext) {
      return 'idiomatic';
    }

    if (hasLiteralContext && !hasIdiomaticContext) {
      return 'literal';
    }

    return 'ambiguous';
  }

  private removeOverlappingMatches(matches: IdiomMatch[]): IdiomMatch[] {
    const sorted = [...matches].sort((a, b) => {
      if (a.startIndex === b.startIndex) {
        return b.endIndex - a.endIndex;
      }

      return a.startIndex - b.startIndex;
    });

    const results: IdiomMatch[] = [];

    for (const item of sorted) {
      const previous = results[results.length - 1];

      if (previous && item.startIndex < previous.endIndex) {
        continue;
      }

      results.push(item);
    }

    return results;
  }
}

export const idiomDetector = new IdiomDetector();
