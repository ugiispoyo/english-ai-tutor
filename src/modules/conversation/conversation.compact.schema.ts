import { z } from 'zod';

const compactCorrectionSchema = z.object({
  from: z.string().trim().min(1),
  to: z.string().trim().min(1),
});

const compactIdiomSchema = z.object({
  phrase: z.string().trim().min(1),
  context: z.enum(['idiomatic', 'literal', 'ambiguous']),
  meaning: z.string().trim().min(1),
});

export const compactResponseSchema = z
  .object({
    lang: z.enum(['en', 'id', 'mixed']),

    correct: z.boolean().nullable(),

    fix: z.string().nullable(),

    why: z
      .string()
      .nullable()
      .optional()
      .transform((value) => value?.trim() ?? ''),

    edits: z.array(compactCorrectionSchema),

    idioms: z.array(compactIdiomSchema),

    reply: z.string().trim().min(1),
  })
  .superRefine((data, ctx) => {
    if (data.lang === 'id' && data.correct !== null) {
      ctx.addIssue({
        code: 'custom',
        path: ['correct'],
        message: 'Indonesian input requires null correctness',
      });
    }

    if (data.lang === 'en' && data.correct === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['correct'],
        message: 'English input requires boolean correctness',
      });
    }

    if (data.correct === false) {
      if (!data.fix?.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['fix'],
          message: 'Incorrect sentences require a correction',
        });
      }

      if (data.edits.length === 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['edits'],
          message: 'Correction details are required',
        });
      }

      if (!data.why.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['why'],
          message: 'Grammar explanation is required',
        });
      }
    }

    if (data.correct !== false) {
      if (data.fix !== null) {
        ctx.addIssue({
          code: 'custom',
          path: ['fix'],
          message: 'Fix must be null when correction is unnecessary',
        });
      }

      if (data.edits.length > 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['edits'],
          message: 'Unnecessary grammar corrections are not allowed',
        });
      }
    }

    if (data.lang === 'id' && !data.why.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['why'],
        message: 'Indonesian questions require an answer',
      });
    }
  });

export type CompactResponse = z.infer<typeof compactResponseSchema>;
