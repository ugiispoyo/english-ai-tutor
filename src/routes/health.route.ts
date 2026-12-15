import type { FastifyInstance } from 'fastify';
import { env } from '../config/env.js';

export async function healthRoutes(app: FastifyInstance) {
  app.get('/health', async () => {
    return {
      success: true,
      service: env.APP_NAME,
      status: 'running',
      environment: env.NODE_ENV,
      version: '1.0.0',

      provider: {
        name: 'NVIDIA',
        type: 'cloud',
        translationModel: env.NVIDIA_TRANSLATION_MODEL,
      },

      system: {
        uptime: Math.round(process.uptime()),
        memoryUsage: {
          rss: Math.round(process.memoryUsage().rss / 1024 / 1024),
          heapUsed: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
          unit: 'MB',
        },
      },

      timestamp: new Date().toISOString(),
    };
  });
}
