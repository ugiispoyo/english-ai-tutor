import type { GrammarToken } from './grammar.types.js';

export function tokenizeGrammar(input: string): GrammarToken[] {
  const tokens: GrammarToken[] = [];

  const pattern = /\p{L}+(?:['’]\p{L}+)*|\p{N}+|[^\s]/gu;

  for (const match of input.matchAll(pattern)) {
    const text = match[0];

    const startIndex = match.index ?? 0;

    tokens.push({
      text,

      normalized: text.normalize('NFKC').toLowerCase().replace(/’/g, "'"),

      startIndex,

      endIndex: startIndex + text.length,
    });
  }

  return tokens;
}
