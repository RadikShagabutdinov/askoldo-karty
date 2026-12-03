import { createHash, randomBytes } from 'node:crypto';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { and, eq, gt, lte, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { player } from './player';
import { drafts } from './drafts';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { db } from './db';
import { verifyCode } from './codes';
import { master, sessions } from './schema';

const app = new Hono();
const sessionName = '__Host-askoldo_session';
const sessionOptions = { httpOnly: true, secure: true, sameSite: 'Strict', path: '/' } as const;
const sessionSeconds = 12 * 60 * 60;
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

app.use('/api/*', async (c, next) => {
  c.header('Cache-Control', 'no-store');
  // JSON requests from another origin require a successful CORS preflight.
  if (c.req.method === 'POST' && c.req.header('Content-Type')?.split(';')[0].trim() !== 'application/json') {
    return c.json({ error: 'Требуется JSON.' }, 415);
  }
  await next();
});

app.post('/api/login', bodyLimit({ maxSize: 4096 }), async c => {
  const body = await c.req.json().catch(() => null);
  if (typeof body?.code !== 'string' || !body.code.length || body.code.length > 256) {
    return c.json({ error: 'Введите код мастера.' }, 400);
  }

  // Reserve the attempt in PostgreSQL before the expensive hash check.
  // Concurrent requests and server restarts share the same one-minute window.
  const newWindow = sql`${master.windowStart} <= now() - interval '1 minute'`;
  const [account] = await db.update(master).set({
    windowStart: sql`case when ${newWindow} then now() else ${master.windowStart} end`,
    attempts: sql`case when ${newWindow} then 1 else ${master.attempts} + 1 end`
  }).where(sql`${newWindow} or ${master.attempts} < 5`).returning({ hash: master.codeHash });

  if (!account) {
    if (!(await db.select({ id: master.singleton }).from(master)).length) {
      return c.json({ error: 'Вход ещё не настроен. Обратитесь к тому, кто настраивает сервер.' }, 503);
    }
    c.header('Retry-After', '60');
    return c.json({ error: 'Слишком много попыток. Попробуйте через минуту.' }, 429);
  }
  if (!await verifyCode(body.code, account.hash)) {
    return c.json({ error: 'Неверный код мастера. Проверьте ввод.' }, 401);
  }
  const token = randomBytes(32).toString('hex');
  await db.transaction(async tx => {
    await tx.delete(sessions).where(lte(sessions.expiresAt, sql`now()`));
    await tx.insert(sessions).values({
      tokenHash: tokenHash(token),
      expiresAt: sql`now() + ${sessionSeconds} * interval '1 second'`
    });
  });
  setCookie(c, sessionName, token, { ...sessionOptions, maxAge: sessionSeconds });
  return c.body(null, 204);
});

app.use('/api/admin/*', async (c, next) => {
  const token = getCookie(c, sessionName);
  if (token && /^[a-f0-9]{64}$/.test(token)) {
    const [active] = await db.select({ id: sessions.tokenHash }).from(sessions)
      .where(and(eq(sessions.tokenHash, tokenHash(token)), gt(sessions.expiresAt, sql`now()`)));
    if (active) return next();
  }
  return c.json({ error: 'Для входа в кабинет введите код мастера.' }, 401);
});

app.route('/api/admin/parties', drafts);
app.route('/api/player/parties', player);
app.get('/api/admin/cabinet', c => c.json({ title: 'Кабинет мастера' }));
app.post('/api/admin/logout', async c => {
  await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash(getCookie(c, sessionName)!)));
  deleteCookie(c, sessionName, sessionOptions);
  return c.body(null, 204);
});

app.get('/', serveStatic({ path: './dist/index.html' }));
app.get('/assets/*', serveStatic({ root: './dist' }));
app.onError((error, c) => {
  if (error instanceof HTTPException) return c.json({ error: error.message }, error.status);
  const cause = error.cause as { code?: string; constraint_name?: string } | undefined;
  if (cause?.constraint_name === 'character_party_number') return c.json({ error: 'Этот номер уже занят в партии.' }, 409);
  if (cause?.code === '23503') return c.json({ error: 'Проверьте принадлежность записей к партии.' }, 400);
  console.error('Ошибка обработки запроса:', error.name);
  return c.json({ error: 'Сервер временно недоступен. Попробуйте ещё раз.' }, 500);
});

serve({ fetch: app.fetch, hostname: '127.0.0.1', port: Number(process.env.PORT || 3000) },
  ({ port }) => console.log('Кабинет мастера: http://localhost:' + port));
