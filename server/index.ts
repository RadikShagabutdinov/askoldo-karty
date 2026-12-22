import { serve } from '@hono/node-server';
import { createApp } from '@server/app';
import { connection } from '@server/shared/db';

const app = createApp();

const server = serve({ fetch: app.fetch, hostname: process.env.HOST || '127.0.0.1', port: Number(process.env.PORT || 3000) },
  ({ port }) => console.log('Кабинет мастера: http://localhost:' + port));

function stop() {
  server.close(error => {
    if (error) process.exitCode = 1;
    void connection.end({ timeout: 5 }).catch(() => { process.exitCode = 1; });
  });
}

process.once('SIGTERM', stop);
process.once('SIGINT', stop);
