import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import { masterAuthRoutes, playerAuthRoutes, requireMaster, validatePlayerParty } from '../modules/auth';
import { masterGameplayRoutes, playerGameplayRoutes } from '../modules/gameplay';
import { partyPreparationRoutes } from '../modules/party-preparation';
import { ApiError } from '../shared/http';

export function createApp() {
  const app = new Hono();
  const masterParties = '/api/admin/parties';
  const playerParties = '/api/player/parties';

  app.use('/api/*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    // JSON requests from another origin require a successful CORS preflight.
    if (c.req.method === 'POST' && c.req.header('Content-Type')?.split(';')[0].trim() !== 'application/json') {
      return c.json({ error: 'Требуется JSON.' }, 415);
    }
    await next();
  });

  app.use('/api/admin/*', requireMaster);
  app.use(masterParties + '/*', bodyLimit({ maxSize: 4 * 1024 * 1024,
    onError: c => c.json({ error: 'Слишком большой объём текста для одного сохранения.' }, 413) }));
  app.use(playerParties + '/:party/*', validatePlayerParty);

  app.route('/api', masterAuthRoutes);
  app.route(masterParties, partyPreparationRoutes);
  app.route(masterParties, masterGameplayRoutes);
  app.route(playerParties, playerAuthRoutes);
  app.route(playerParties, playerGameplayRoutes);
  app.get('/api/admin/cabinet', c => c.json({ title: 'Кабинет мастера' }));

  app.get('/', serveStatic({ path: './dist/index.html' }));
  app.get('/assets/*', serveStatic({ root: './dist' }));
  app.onError((error, c) => {
    if (error instanceof ApiError) {
      if (error.retryAfter !== undefined) c.header('Retry-After', String(error.retryAfter));
      return c.json({ error: error.message }, error.status);
    }
    if (error instanceof HTTPException) return c.json({ error: error.message }, error.status);
    const cause = error.cause as { code?: string; constraint_name?: string } | undefined;
    if (cause?.constraint_name === 'character_party_number') return c.json({ error: 'Этот номер уже занят в партии.' }, 409);
    if (cause?.code === '23503') return c.json({ error: 'Проверьте принадлежность записей к партии.' }, 400);
    console.error('Ошибка обработки запроса:', error.name);
    return c.json({ error: 'Сервер временно недоступен. Попробуйте ещё раз.' }, 500);
  });

  return app;
}
