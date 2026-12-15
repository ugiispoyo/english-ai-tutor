import Fastify from 'fastify';

import { healthRoutes } from './routes/health.route.js';
import { translationRoutes } from './modules/translation/translation.route.js';
import { benchmarkRoutes } from './modules/benchmark/benchmark.route.js';
import { idiomRoutes } from './modules/idiom/idiom.route.js';
import { tutorRoutes } from './modules/tutor/tutor.route.js';

export async function buildApp() {
  const app = Fastify({
    logger: true,
    bodyLimit: 1024 * 1024,
  });

  app.setErrorHandler((error, request, reply) => {
    request.log.error({ err: error });

    const statusCode =
      error instanceof Error &&
      'statusCode' in error &&
      typeof error.statusCode === 'number' &&
      error.statusCode >= 400 &&
      error.statusCode <= 599
        ? error.statusCode
        : 500;

    const code =
      error instanceof Error && 'code' in error && typeof error.code === 'string'
        ? error.code
        : 'INTERNAL_SERVER_ERROR';

    const message =
      error instanceof Error && statusCode < 500 ? error.message : 'Internal server error';

    return reply.code(statusCode).send({
      success: false,
      error: {
        code,
        message,
      },
    });
  });

  await app.register(healthRoutes, {
    prefix: '/api',
  });

  await app.register(translationRoutes, {
    prefix: '/api/v1',
  });

  await app.register(benchmarkRoutes, {
    prefix: '/api/v1',
  });

  await app.register(idiomRoutes, {
    prefix: '/api/v1',
  });

  await app.register(tutorRoutes, {
    prefix: '/api/v1',
  });

  return app;
}
