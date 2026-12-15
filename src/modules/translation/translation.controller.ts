import type { FastifyReply, FastifyRequest } from 'fastify';

import { translationSchema } from './translation.schema.js';
import { translationService } from './translation.service.js';

export async function translateController(request: FastifyRequest, reply: FastifyReply) {
  const validation = translationSchema.safeParse(request.body);

  if (!validation.success) {
    return reply.code(400).send({
      success: false,

      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid translation request',
        details: validation.error.issues,
      },
    });
  }

  const result = await translationService.translate(validation.data);

  request.log.info(
    {
      model: result.model,
      languagePair: result.languagePair,
      metrics: result.metrics,
    },
    '[TRANSLATION] Completed',
  );

  return reply.send({
    success: true,
    data: result,
  });
}
