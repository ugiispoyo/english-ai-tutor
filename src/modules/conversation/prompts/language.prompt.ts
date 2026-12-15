import type { ConversationMode } from '../conversation.types.js';

import type { LanguageContext } from '../conversation.language.js';

export function buildLanguagePrompt(mode: ConversationMode, context: LanguageContext): string {
  const language = mode === 'bilingual' ? 'Indonesian' : 'English';

  const example = {
    lang: 'id',
    correct: null,
    fix: null,
    why:
      mode === 'bilingual'
        ? 'Could dapat digunakan untuk permintaan yang lebih sopan.'
        : 'Could can make a request more polite.',
    edits: [],
    idioms: [],
    reply: 'Can you make an example?',
  };

  return [
    'LANGUAGE QUESTION MODULE',

    `Primary language hint: ${context.language}.`,
    `User intent hint: ${context.intent}.`,

    'Validate these hints using the actual user message.',
    'Indonesian questions remain Indonesian when quoting English words.',
    'Do not grade Indonesian questions as English grammar exercises.',

    'If the message is an Indonesian language question:',
    'Use lang="id", correct=null, fix=null, and edits=[].',
    `Answer the question directly in ${language}.`,

    'If the user requests translation:',
    'Provide the requested translation inside why.',
    'Preserve the original intended meaning.',

    'If the user asks about a vocabulary word:',
    'Explain its meaning and common usage.',
    'Do not label ordinary vocabulary as an idiom.',

    'If the user asks about grammar:',
    'Explain the relevant grammar rule.',
    'Do not merely say the sentence is correct.',

    'Input: Kenapa kita menggunakan could?',
    JSON.stringify(example),
  ].join('\n');
}
