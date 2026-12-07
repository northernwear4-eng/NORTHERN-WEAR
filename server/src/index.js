import env from './config/env.js';
import logger from './config/logger.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';
import { User } from './models/index.js';

async function main() {
  const { uri, isMemory } = await connectDB();

  // First run on the local dev database: fill it with demo data automatically.
  if (isMemory && (await User.estimatedDocumentCount()) === 0) {
    logger.info('Empty development database. Seeding demo data...');
    const { seed } = await import('./seed/index.js');
    await seed({ silent: true });
  }

  if (env.JOBS_ENABLED) {
    const { startJobs } = await import('./services/jobs/agenda.js');
    await startJobs(uri).catch((err) => logger.error({ err }, 'Background jobs failed to start; running jobs inline'));
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => logger.info(`North Wear API listening on http://localhost:${env.PORT}/api/v1`));

  const shutdown = async (signal) => {
    logger.info(`${signal} received, shutting down`);
    server.close(async () => {
      const { stopJobs } = await import('./services/jobs/agenda.js');
      await stopJobs().catch(() => {});
      await disconnectDB();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.fatal({ err }, 'Failed to start');
  process.exit(1);
});
