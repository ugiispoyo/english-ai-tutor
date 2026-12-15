import type { ConversationContext } from '../conversation.context.js';

import type { ConversationMode } from '../conversation.types.js';

export function buildIdiomPrompt(mode: ConversationMode, context: ConversationContext): string {
  const language = mode === 'bilingual' ? 'Indonesian' : 'English';

  return [
    'IDIOM MODULE',

    'Resolve each candidate using the current message and history.',
    'Local context evidence is a hint, not a guaranteed answer.',
    'Check whether the evidence refers to the current expression.',

    'Use exactly one context value:',
    'idiomatic: figurative usage.',
    'literal: ordinary or physical usage.',
    'ambiguous: insufficient or conflicting evidence.',

    'Do not assume figurative usage just because a phrase is an idiom.',
    'Without sufficient context, describe both possible meanings.',

    'Report relevant candidates even when used literally.',
    'Use the canonical dictionary phrase.',

    `Use ${language} for idiom meanings.`,
    'Use English for reply.',
    'Ask a neutral question when the meaning is ambiguous.',
    'Valid idioms are not grammar mistakes.',

    'Context evidence:',
    JSON.stringify(context.idiomHints),
  ].join('\n');
}
