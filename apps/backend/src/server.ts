import { runStartupBootstrap } from './config/bootstrap';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { createApp } from './app';

async function startServer() {
  await runStartupBootstrap();
  const app = createApp();

  const server = app.listen(env.PORT, () => {
    console.log(`Dynamic QR Backend listening on http://localhost:${env.PORT}`);
    console.log(`Redirect base URL: ${env.QR_REDIRECT_BASE_URL}`);
  });

  async function shutdown(signal: string) {
    console.log(`Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  }

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void startServer().catch((err) => {
  console.error('Failed to start backend server:', err);
  process.exit(1);
});
