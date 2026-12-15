import { z } from 'zod';

export const correctionSchema = z.object({
  original: z.string(),
  corrected: z.string(),
  reason: z.string(),
});

export const tutorIdiomSchema = z.object({
  phrase: z.string(),
  context: z.enum(['idiomatic', 'literal', 'ambiguous']),
  meaning: z.string(),
});

export const tutorResponseSchema = z.object({
  detectedLanguage: z.enum(['en', 'id', 'mixed']),

  isCorrect: z.boolean().nullable(),

  correctedSentence: z.string().nullable(),

  naturalAlternative: z.string().nullable(),

  corrections: z.array(correctionSchema),

  idioms: z.array(tutorIdiomSchema),

  explanation: z.string(),

  reply: z.string().min(1),

  speech: z.string().min(1),
});

export type TutorResponse = z.infer<typeof tutorResponseSchema>;
