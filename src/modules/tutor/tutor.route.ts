import type { FastifyPluginAsync } from 'fastify';

import { TutorController } from './tutor.controller.js';

import { tutorOrchestrator } from './tutor.orchestrator.js';

import type { TutorOrchestrator } from './tutor.orchestrator.js';

export function createTutorRoutes(orchestrator: TutorOrchestrator): FastifyPluginAsync {
  return async function tutorRoutes(app) {
    const controller = new TutorController(orchestrator);

    app.post(
      '/conversation',
      {
        bodyLimit: 128 * 1024,
      },
      async (request, reply) => {
        await controller.conversation(request, reply);
      },
    );
  };
}

export const tutorRoutes = createTutorRoutes(tutorOrchestrator);
