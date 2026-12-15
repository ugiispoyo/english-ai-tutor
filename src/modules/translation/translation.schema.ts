import { z } from 'zod';

export const translationSchema = z
  .object({
    text: z.string().trim().min(1).max(4000),

    sourceLanguage: z.enum(['en', 'id']),

    targetLanguage: z.enum(['en', 'id']),
  })
  .refine((data) => data.sourceLanguage !== data.targetLanguage, {
    message: 'Source and target languages must be different',
    path: ['targetLanguage'],
  });
