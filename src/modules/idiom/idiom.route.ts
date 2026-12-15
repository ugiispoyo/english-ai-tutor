import type { FastifyInstance } from 'fastify';

import {
  detectIdiomController,
  getIdiomController,
  listIdiomController,
} from './idiom.controller.js';

export async function idiomRoutes(app: FastifyInstance) {
  app.get('/idioms', listIdiomController);

  app.get('/idioms/:id', getIdiomController);

  app.post('/idioms/detect', detectIdiomController);
}
