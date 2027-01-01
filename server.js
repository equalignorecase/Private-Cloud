'use strict';

const config = require('./src/config/env');
const db = require('./src/config/database');
const { createApp } = require('./src/app');
const { startCleanupScheduler } = require('./src/jobs/cleanup.job');

async function startServer() {
  await db.migrate.latest();

  const { app, sessionStore } = createApp();
  const cleanupTask = startCleanupScheduler(sessionStore);

  const server = app.listen(config.port, config.host, () => {
    console.log(`Private Cloud พร้อมใช้งานที่ http://${config.host}:${config.port} (${config.nodeEnv})`);
  });

  // Allow long-running 1 GB uploads/downloads without premature socket timeout
  server.requestTimeout = 30 * 60 * 1000; // 30 minutes
  server.headersTimeout = 65 * 1000;
  server.keepAliveTimeout = 60 * 1000;

  const shutdown = async (signal) => {
    console.log(`ได้รับสัญญาณ ${signal} กำลังปิดเซิร์ฟเวอร์...`);
    cleanupTask.stop();
    server.close(async () => {
      try {
        await db.destroy();
      } finally {
        process.exit(0);
      }
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('ไม่สามารถเปิดเซิร์ฟเวอร์ได้:', err.message);
  process.exit(1);
});
