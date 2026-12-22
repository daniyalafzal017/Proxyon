import { createApp } from './app';
import { env } from './config/env';

const app = createApp();

const server = app.listen(env.PORT, '0.0.0.0', () => {
  console.log(
    `[aegistrace-backend] listening on http://0.0.0.0:${env.PORT} (${env.NODE_ENV})`,
  );
});

function shutdown(signal: string): void {
  console.log(`[aegistrace-backend] received ${signal}, shutting down gracefully...`);
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
