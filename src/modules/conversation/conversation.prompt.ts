import { buildBasePrompt } from './prompts/base.prompt.js';
import { buildGrammarPrompt } from './prompts/grammar.prompt.js';
import { buildLanguagePrompt } from './prompts/language.prompt.js';
import { buildIdiomPrompt } from './prompts/idiom.prompt.js';

import type { ConversationContext } from './conversation.context.js';

import type { ConversationMode, EnglishLevel } from './conversation.types.js';

export type PromptModule = 'base' | 'grammar' | 'language' | 'idiom';

export interface PromptBuildResult {
  prompt: string;
  modules: PromptModule[];
  characters: number;
}

export function buildTutorPrompt(
  mode: ConversationMode,
  level: EnglishLevel,
  context: ConversationContext,
): PromptBuildResult {
  const modules: PromptModule[] = ['base'];

  const parts: string[] = [buildBasePrompt(mode, level)];

  const isLanguageQuestion =
    context.language.language === 'id' && context.language.intent !== 'unknown';

  if (isLanguageQuestion) {
    modules.push('language');

    parts.push(buildLanguagePrompt(mode, context.language));
  } else {
    modules.push('grammar');

    parts.push(buildGrammarPrompt(mode));
  }

  if (context.idiomHints.length > 0) {
    modules.push('idiom');

    parts.push(buildIdiomPrompt(mode, context));
  }

  const prompt = parts.join('\n\n');

  return {
    prompt,
    modules,
    characters: prompt.length,
  };
}
