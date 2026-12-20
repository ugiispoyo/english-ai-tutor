export type GrammarEngineVersion = 'V1' | 'V1.1';

export type GrammarEngineMode = 'off' | GrammarEngineVersion;

export const GRAMMAR_VERSIONS = {
  BASELINE: 'V1',
  EXPANSION: 'V1.1',
} as const satisfies Record<string, GrammarEngineVersion>;

export function parseGrammarEngineMode(value: string | undefined): GrammarEngineMode {
  const normalized = value?.trim() ?? 'off';

  switch (normalized) {
    case 'off':
    case 'V1':
    case 'V1.1':
      return normalized;

    default:
      throw new Error(
        `Invalid GRAMMAR_ENGINE_MODE: ${normalized}. ` + 'Expected off, V1, or V1.1.',
      );
  }
}
