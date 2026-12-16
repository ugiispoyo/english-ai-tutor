export type GrammarEngineVersion = 'V1' | 'V1.1';

export const GRAMMAR_VERSIONS = {
  BASELINE: 'V1',

  EXPANSION: 'V1.1',
} as const satisfies Record<string, GrammarEngineVersion>;
