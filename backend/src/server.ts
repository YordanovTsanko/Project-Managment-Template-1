import { createServer } from 'node:http';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { startDeadlineScheduler } from './services/deadline.service.js';
import { uploadsEnabled } from './services/storage.service.js';
import { createSocketServer } from './sockets/index.js';
import { logger } from './utils/logger.js';

async function main() {
  await connectDatabase(env.MONGODB_URI);
  const app = createApp();
  const httpServer = createServer(app);
  const io = createSocketServer(httpServer);
  const stopScheduler = startDeadlineScheduler(env.DEADLINE_CHECK_INTERVAL_MS);

  if (!uploadsEnabled()) logger.warn('Cloudinary is not configured — file upload endpoints will respond with 503.');
  if (!env.smtpEnabled)
    logger.warn('SMTP is not configured — invitation emails are NOT sent; links are logged and shown to managers in development.');

  httpServer.listen(env.PORT, () => logger.info(`ProjectTemplate API listening on http://localhost:${env.PORT}`));

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down');
    stopScheduler();
    await io.close();
    httpServer.close();
    await disconnectDatabase();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.fatal({ err }, 'Failed to start server');
  process.exit(1);
});
