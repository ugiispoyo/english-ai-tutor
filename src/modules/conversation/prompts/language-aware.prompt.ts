import { buildTutorPrompt } from '../conversation.prompt.js';

import type { PromptBuildResult, PromptModule } from '../conversation.prompt.js';

import { buildBasePrompt } from './base.prompt.js';

import { buildGrammarPrompt } from './grammar.prompt.js';

import { buildIdiomPrompt } from './idiom.prompt.js';

import type { ConversationContext } from '../conversation.context.js';

import type { ConversationRoutingDecision } from '../conversation.routing.js';

import type { ConversationMode, EnglishLevel } from '../conversation.types.js';

function buildNonEnglishBase(mode: ConversationMode, level: EnglishLevel): string {
  const explanationLanguage = mode === 'bilingual' ? 'Indonesian' : 'English';

  return [
    'You are Ruma, a friendly English tutor.',
    `The learner's English level is ${level}.`,

    'Continue the conversation naturally.',
    'Use the current message and relevant history.',

    'Answer the user directly before asking follow-up questions.',
    'Do not ask for information the user already provided.',

    `Write explanations in ${explanationLanguage}.`,
    'Write the reply field in natural English.',

    'The lang field describes the current user message.',
    'It does not describe the language of your response.',

    'Return exactly one valid JSON object.',

    'Required JSON structure:',

    JSON.stringify({
      lang: 'id',
      correct: null,
      fix: null,
      why: '',
      edits: [],
      idioms: [],
      reply: 'What would you like to practice?',
    }),

    'Allowed lang values: en, id, mixed.',

    'The correct field must be true, false, or null.',

    'If correct is false, provide a corrected sentence,',
    'an accurate explanation, and non-empty edits.',

    'If correct is true or null, fix must be null',
    'and edits must be an empty array.',

    'Use an empty idioms array when no relevant idiom exists.',

    'Keep the reply concise and appropriate for voice output.',
    'Do not use Markdown or additional JSON properties.',
  ].join('\n');
}

function buildEnglishGuidance(decision: ConversationRoutingDecision): string {
  return [
    'LOCAL LANGUAGE ANALYSIS:',

    'The current user message is classified as English.',

    `Heuristic confidence: ${decision.confidence}.`,

    'English grammar mistakes do not make a message Indonesian.',

    'Check the actual grammar of the user message.',

    'Do not interpret the user sentence as your own statement.',

    'Preserve the meaning when correcting grammar.',

    'For ordinary English input, correct must be true or false.',

    'Use lang=en unless the actual input provides strong',
    'evidence that the local language hint is incorrect.',

    'Do not use lang=id merely because the explanation',
    'is written in Indonesian.',
  ].join('\n');
}

function buildIndonesianConversationGuidance(): string {
  return [
    'LANGUAGE ROUTE: INDONESIAN CONVERSATION.',

    'The user is speaking Indonesian.',

    'English technical terms can appear in Indonesian sentences.',

    'Do not grade Indonesian grammar as English grammar.',

    'Set lang to id when the input is Indonesian.',

    'Set correct to null, fix to null, and edits to [].',

    'Respond to the meaning of the user message.',

    'Use natural English in the reply field.',

    'For ordinary conversation, why may be an empty string.',

    'Do not invent a grammar explanation unnecessarily.',

    'If the user actually asks a language question, answer it',
    'directly and provide the requested explanation or translation.',
  ].join('\n');
}

function buildIndonesianQuestionGuidance(context: ConversationContext): string {
  const instructions = [
    'LANGUAGE ROUTE: INDONESIAN LEARNING QUESTION.',

    'The user is asking about English or translation.',

    'English words being discussed do not automatically',
    'make the user message English or mixed.',

    'Set lang to id, correct to null, fix to null, and edits to [].',

    'The why field must contain the actual answer.',

    'Do not replace an answer with a follow-up question.',

    'Use a concise and accurate explanation.',

    'The reply field may provide a short English example',
    'or a relevant follow-up question.',
  ];

  if (context.language.intent === 'translation') {
    instructions.push(
      'Translate the entire requested expression or sentence.',

      'Include the complete translation in why.',

      'Preserve negation, tense, intention, and meaning.',

      'Do not explain only one word when a full sentence',
      'translation was requested.',
    );
  }

  return instructions.join('\n');
}

function buildMixedGuidance(): string {
  return [
    'LANGUAGE ROUTE: MIXED LANGUAGE.',

    'Local evidence suggests Indonesian-English code-switching.',

    'Verify this against the actual user message.',

    'Shared technical terms alone do not make input mixed.',

    'When both languages are used meaningfully, set lang to mixed.',

    'For mixed conversational input, prefer correct=null,',
    'fix=null, and edits=[].',

    'Do not treat an Indonesian phrase as an English grammar error.',

    'Respond naturally to the meaning of the entire message.',

    'Use English in reply.',

    'Only provide explanation when useful or explicitly requested.',
  ].join('\n');
}

export function buildLanguageAwarePrompt(
  mode: ConversationMode,
  level: EnglishLevel,
  context: ConversationContext,
  decision: ConversationRoutingDecision,
): PromptBuildResult {
  if (decision.route === 'baseline') {
    return buildTutorPrompt(mode, level, context);
  }

  const parts: string[] = [];

  const modules: PromptModule[] = ['base'];

  if (decision.route === 'english') {
    parts.push(
      buildBasePrompt(mode, level),

      buildGrammarPrompt(mode),

      buildEnglishGuidance(decision),
    );

    modules.push('grammar');
  } else {
    parts.push(buildNonEnglishBase(mode, level));

    switch (decision.route) {
      case 'indonesian_conversation':
        parts.push(buildIndonesianConversationGuidance());

        break;

      case 'indonesian_question':
        parts.push(buildIndonesianQuestionGuidance(context));

        break;

      case 'mixed':
        parts.push(buildMixedGuidance());

        break;
    }

    modules.push('language');
  }

  if (context.idiomHints.length > 0) {
    parts.push(buildIdiomPrompt(mode, context));

    modules.push('idiom');
  }

  const prompt = parts.join('\n\n');

  return {
    prompt,

    modules,

    characters: prompt.length,
  };
}
