import type { FastifyInstance } from 'fastify';
import { translateController } from './translation.controller.js';

export async function translationRoutes(app: FastifyInstance) {
  app.post('/translate', translateController);
}
