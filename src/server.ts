import { buildApp } from './app.js';
import { env } from './config/env.js';

async function start() {
  const app = await buildApp();

  try {
    await app.listen({
      host: env.HOST,
      port: env.PORT,
    });

    app.log.info(`[SYSTEM] ${env.APP_NAME} started`);

    const shutdown = async () => {
      app.log.info('[SYSTEM] Shutting down');

      await app.close();

      process.exit(0);
    };

    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  } catch (error) {
    app.log.error(error);
    process.exit(1);
  }
}

start();
