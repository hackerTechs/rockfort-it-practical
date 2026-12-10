import { createServer } from 'node:http';
import { createApp } from './app';
import { connectDatabase } from './config/db';
import { initSocket } from './realtime/socket';
import { getRedis } from './config/redis';
import { env } from './config/env';
import { logger } from './config/logger';

async function bootstrap(): Promise<void> {
  await connectDatabase();
  getRedis(); // warm the optional cache connection

  const app = createApp();
  const httpServer = createServer(app);
  initSocket(httpServer);

  httpServer.listen(env.API_PORT, () => {
    logger.info(`🚀 API listening on http://localhost:${env.API_PORT}`);
    logger.info(`   health: http://localhost:${env.API_PORT}/health`);
  });

  const shutdown = (signal: string) => {
    logger.info(`${signal} received, shutting down`);
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap().catch((err) => {
  logger.error({ err }, 'failed to start server');
  process.exit(1);
});
