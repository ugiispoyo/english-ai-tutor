import { z } from 'zod';

import { TUTOR_CONFIG } from './tutor.config.js';

const historyMessageSchema = z
  .object({
    role: z.enum(['user', 'assistant']),

    content: z.string().trim().min(1).max(TUTOR_CONFIG.MAX_HISTORY_MESSAGE_LENGTH),
  })
  .strict();

export const tutorRequestSchema = z
  .object({
    message: z.string().trim().min(1).max(TUTOR_CONFIG.MAX_MESSAGE_LENGTH),

    mode: z.enum(['english', 'bilingual']).default(TUTOR_CONFIG.DEFAULT_MODE),

    level: z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']).default(TUTOR_CONFIG.DEFAULT_LEVEL),

    history: z.array(historyMessageSchema).max(TUTOR_CONFIG.MAX_HISTORY_MESSAGES).default([]),
  })
  .strict()
  .superRefine((data, ctx) => {
    const historyCharacters = data.history.reduce(
      (total, message) => total + message.content.length,
      0,
    );

    const contextCharacters = historyCharacters + data.message.length;

    if (contextCharacters > TUTOR_CONFIG.MAX_CONTEXT_CHARACTERS) {
      ctx.addIssue({
        code: 'custom',
        path: ['history'],
        message: 'Conversation context is too large',
      });
    }
  });

export type TutorRequest = z.infer<typeof tutorRequestSchema>;
