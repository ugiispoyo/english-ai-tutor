import type { FastifyReply, FastifyRequest } from 'fastify';

import { idiomDetectionSchema, idiomListSchema } from './idiom.schema.js';

import { idiomService } from './idiom.service.js';

export async function detectIdiomController(request: FastifyRequest, reply: FastifyReply) {
  const validation = idiomDetectionSchema.safeParse(request.body);

  if (!validation.success) {
    return reply.code(400).send({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid idiom detection request',
        details: validation.error.issues,
      },
    });
  }

  const result = idiomService.detect(validation.data.text);

  request.log.info(
    {
      totalDetected: result.totalDetected,
      metrics: result.metrics,
    },
    '[IDIOM] Detection completed',
  );

  return reply.send({
    success: true,
    data: result,
  });
}

export async function listIdiomController(request: FastifyRequest, reply: FastifyReply) {
  const validation = idiomListSchema.safeParse(request.query);

  if (!validation.success) {
    return reply.code(400).send({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid query',
        details: validation.error.issues,
      },
    });
  }

  const results = idiomService.list(validation.data);

  return reply.send({
    success: true,
    data: {
      total: results.length,
      items: results,
    },
  });
}

export async function getIdiomController(
  request: FastifyRequest<{
    Params: { id: string };
  }>,
  reply: FastifyReply,
) {
  const result = idiomService.findById(request.params.id);

  if (!result) {
    return reply.code(404).send({
      success: false,
      error: {
        code: 'IDIOM_NOT_FOUND',
        message: 'Idiom not found',
      },
    });
  }

  return reply.send({
    success: true,
    data: result,
  });
}
