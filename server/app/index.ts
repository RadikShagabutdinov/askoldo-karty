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

  const isUpload = (path: string, type?: string) => type?.startsWith('multipart/form-data;') &&
    /^\/api\/admin\/parties\/[^/]+\/(?:scenes|characters\/[^/]+\/memories)$/.test(path);

  app.use('/api/*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    // JSON requests from another origin require a successful CORS preflight.
    const type = c.req.header('Content-Type');
    const upload = isUpload(c.req.path, type) && c.req.header('X-Askoldo-Upload') === '1';
    if (c.req.method === 'POST' && !upload && type?.split(';')[0].trim() !== 'application/json') {
      return c.json({ error: 'Требуется JSON.' }, 415);
    }
    await next();
  });

  app.use('/api/admin/*', requireMaster);
  app.use(masterParties + '/*', (c, next) => {
    const upload = isUpload(c.req.path, c.req.header('Content-Type'));
    return bodyLimit({ maxSize: (upload ? 96 : 4) * 1024 * 1024,
      onError: ctx => ctx.json({ error: upload ? 'Файлы одного сохранения превышают 96 МиБ.' : 'Слишком большой объём текста для одного сохранения.' }, 413)
    })(c, next);
  });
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
    if (cause?.constraint_name === 'memory_character_trait') return c.json({ error: 'Для этой черты уже сохранена песня.' }, 409);
    if (cause?.constraint_name === 'character_party_number') return c.json({ error: 'Этот номер уже занят в партии.' }, 409);
    if (cause?.code === '23503') return c.json({ error: 'Проверьте принадлежность записей к партии.' }, 400);
    console.error('Ошибка обработки запроса:', error.name);
    return c.json({ error: 'Сервер временно недоступен. Попробуйте ещё раз.' }, 500);
  });

  return app;
}
