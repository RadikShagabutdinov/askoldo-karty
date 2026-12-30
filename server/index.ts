import { serve } from '@hono/node-server';
import { createApp } from '@server/app';
import { connection } from '@server/shared/db';
import { startVideoWorker } from '@server/modules/gameplay';
import { cleanupMedia } from '@server/shared/media';

const app = createApp();
const stopVideoWorker = await startVideoWorker();
function sweep() {
  void cleanupMedia().catch(error => console.error('Ошибка очистки вложений', error.name));
}
sweep();
const cleanupTimer = setInterval(sweep, 60 * 60 * 1000);
cleanupTimer.unref();

const server = serve({ fetch: app.fetch, hostname: process.env.HOST || '127.0.0.1', port: Number(process.env.PORT || 3000) },
  ({ port }) => console.log('Кабинет мастера: http://localhost:' + port));

function stop() {
  clearInterval(cleanupTimer);
  stopVideoWorker();
  server.close(error => {
    if (error) process.exitCode = 1;
    void connection.end({ timeout: 5 }).catch(() => { process.exitCode = 1; });
  });
}

process.once('SIGTERM', stop);
process.once('SIGINT', stop);
