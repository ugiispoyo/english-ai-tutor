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

const compactBaseSchema = z.object({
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
});

interface CompactSchemaOptions {
  allowEmptyIndonesianExplanation: boolean;
}

function createCompactResponseSchema(options: CompactSchemaOptions) {
  return compactBaseSchema.superRefine((data, ctx) => {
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

          message: 'Incorrect input requires a corrected sentence',
        });
      }

      if (!data.why.trim()) {
        ctx.addIssue({
          code: 'custom',

          path: ['why'],

          message: 'Incorrect input requires an explanation',
        });
      }

      if (data.edits.length === 0) {
        ctx.addIssue({
          code: 'custom',

          path: ['edits'],

          message: 'Incorrect input requires correction edits',
        });
      }
    }

    if (data.correct !== false) {
      if (data.fix !== null) {
        ctx.addIssue({
          code: 'custom',

          path: ['fix'],

          message: 'Non-incorrect input requires null fix',
        });
      }

      if (data.edits.length > 0) {
        ctx.addIssue({
          code: 'custom',

          path: ['edits'],

          message: 'Non-incorrect input requires empty edits',
        });
      }
    }

    if (data.lang === 'id' && !data.why.trim() && !options.allowEmptyIndonesianExplanation) {
      ctx.addIssue({
        code: 'custom',

        path: ['why'],

        message: 'Indonesian questions require an answer',
      });
    }
  });
}

// Existing V7.2.1 behavior.
export const compactResponseSchema = createCompactResponseSchema({
  allowEmptyIndonesianExplanation: false,
});

// V7.3 Indonesian conversational behavior.
export const compactConversationResponseSchema = createCompactResponseSchema({
  allowEmptyIndonesianExplanation: true,
});

export type CompactResponse = z.infer<typeof compactResponseSchema>;

export type CompactResponseSchema = typeof compactResponseSchema;
