import { z } from 'zod';

export const idiomDetectionSchema = z.object({
  text: z.string().trim().min(1).max(4000),
});

export const idiomListSchema = z.object({
  category: z
    .enum(['daily_conversation', 'workplace', 'emotion', 'social', 'decision', 'time', 'effort'])
    .optional(),

  search: z.string().trim().max(100).optional(),
});
