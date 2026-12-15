import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { benchmarkService } from './benchmark.service.js';
import { idiomBenchmarkService } from './idiom-benchmark.service.js';

import { conversationBenchmarkService } from './conversation-benchmark.service.js';

import { conversationModels } from '../conversation/conversation.models.js';

import { conversationBenchmarkDataset } from './conversation-benchmark.dataset.js';

const conversationBenchmarkSchema = z.object({
  model: z.string(),

  limit: z.number().int().min(1).max(40).default(40),

  caseIds: z
    .array(
      z
        .string()
        .refine(
          (id) => conversationBenchmarkDataset.some((item) => item.id === id),
          'Unknown benchmark case ID',
        ),
    )
    .min(1)
    .max(40)
    .optional(),
});

export async function benchmarkRoutes(app: FastifyInstance) {
  app.post('/benchmark/translation', async (request, reply) => {
    const result = await benchmarkService.run();

    request.log.info(result.summary, '[BENCHMARK] Translation completed');

    return reply.send({
      success: result.summary.failed === 0,
      data: result,
    });
  });

  app.post('/benchmark/idiom', async (request, reply) => {
    const result = idiomBenchmarkService.run();

    request.log.info(result.summary, '[BENCHMARK] Idiom completed');

    return reply.send({
      success: true,
      data: result,
    });
  });

  app.get('/benchmark/conversation/models', async () => ({
    success: true,
    data: conversationModels,
  }));

  app.post('/benchmark/conversation', async (request, reply) => {
    const validation = conversationBenchmarkSchema.safeParse(request.body);

    if (!validation.success) {
      return reply.code(400).send({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          details: validation.error.issues,
        },
      });
    }

    const model = conversationModels.find((item) => item.id === validation.data.model);

    if (!model) {
      return reply.code(400).send({
        success: false,
        error: {
          code: 'UNSUPPORTED_MODEL',
          message: 'Unsupported conversation model',
        },
      });
    }

    request.log.info(
      {
        model: model.id,
        limit: validation.data.limit,
      },
      '[BENCHMARK] Conversation started',
    );

    const result = await conversationBenchmarkService.run(
      model.id,
      validation.data.limit,
      validation.data.caseIds,
    );

    request.log.info(result.summary, '[BENCHMARK] Conversation completed');

    return reply.send({
      success: result.summary.failed === 0,
      data: result,
    });
  });
}
