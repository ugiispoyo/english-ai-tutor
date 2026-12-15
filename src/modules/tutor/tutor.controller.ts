import { performance } from 'node:perf_hooks';

import type { FastifyReply, FastifyRequest } from 'fastify';

import { tutorRequestSchema } from './tutor.schema.js';

import { TutorCancelledError } from './tutor.errors.js';

import type { TutorOrchestrator } from './tutor.orchestrator.js';

export class TutorController {
  constructor(private readonly orchestrator: TutorOrchestrator) {}

  async conversation(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const startedAt = performance.now();

    const validation = tutorRequestSchema.safeParse(request.body);

    if (!validation.success) {
      request.log.warn(
        {
          event: 'tutor.validation_failed',
          requestId: request.id,
          issueCount: validation.error.issues.length,
        },
        'Invalid tutor request',
      );

      await reply.code(400).send({
        success: false,

        requestId: request.id,

        error: {
          code: 'VALIDATION_ERROR',

          message: 'Invalid conversation request',

          details: validation.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        },
      });

      return;
    }

    const body = validation.data;

    const controller = new AbortController();

    const onDisconnect = () => {
      if (!reply.raw.writableEnded) {
        controller.abort(new TutorCancelledError());
      }
    };

    request.raw.once('aborted', onDisconnect);

    reply.raw.once('close', onDisconnect);

    try {
      if (request.raw.aborted || reply.raw.destroyed) {
        controller.abort(new TutorCancelledError());
      }

      request.log.info(
        {
          event: 'tutor.conversation_started',

          requestId: request.id,

          mode: body.mode,

          level: body.level,

          messageCharacters: body.message.length,

          historyMessages: body.history.length,
        },
        'Tutor conversation started',
      );

      const response = await this.orchestrator.execute({
        requestId: request.id,

        body,

        signal: controller.signal,
      });

      if (controller.signal.aborted || reply.raw.destroyed) {
        return;
      }

      const logData = {
        event: 'tutor.conversation_completed',

        requestId: request.id,

        status: response.meta.status,

        engine: response.meta.engine,

        intent: response.meta.intent,

        model: response.meta.model,

        engineVersion: response.meta.engineVersion,

        fallback: response.meta.fallback,

        fallbackReason: response.meta.fallbackReason,

        totalTimeMs: response.meta.metrics.totalTimeMs,

        httpProcessingMs: Math.round(performance.now() - startedAt),

        inferenceAttempts: response.meta.metrics.inferenceAttempts,

        ttftMs: response.meta.metrics.inference?.ttftMs ?? null,

        generationTimeMs: response.meta.metrics.inference?.generationTimeMs ?? null,

        contextWarnings: response.meta.metrics.inference?.normalizedFields ?? [],
      };

      if (response.meta.fallback) {
        request.log.warn(logData, 'Tutor conversation degraded');
      } else {
        request.log.info(logData, 'Tutor conversation completed');
      }

      await reply.code(200).send(response);
    } catch (error: unknown) {
      if (
        error instanceof TutorCancelledError ||
        controller.signal.aborted ||
        reply.raw.destroyed
      ) {
        request.log.info(
          {
            event: 'tutor.conversation_cancelled',

            requestId: request.id,

            totalTimeMs: Math.round(performance.now() - startedAt),
          },
          'Tutor conversation cancelled',
        );

        return;
      }

      throw error;
    } finally {
      request.raw.removeListener('aborted', onDisconnect);

      reply.raw.removeListener('close', onDisconnect);
    }
  }
}
