import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { isValidPlayerCode } from '@server/shared/codes';
import type { PartyContext } from '@server/shared/http/party-context';
import { changeMasterCode, hasMasterSession, isValidMasterCode, loginMaster, logoutMaster } from './master-session';
import { listLoginNumbers, loginPlayer, logoutPlayer } from './player-session';
import { isSessionToken, masterSessionName, playerSessionName, sessionOptions, sessionSeconds } from './session';

export const requireMaster: MiddlewareHandler = async (c, next) => {
  if (await hasMasterSession(getCookie(c, masterSessionName))) return next();
  return c.json({ error: 'Для входа в кабинет введите код мастера.' }, 401);
};

export function readPlayerToken(c: Context) {
  const token = getCookie(c, playerSessionName);
  return isSessionToken(token) ? token : undefined;
}

export const masterAuthRoutes = new Hono()
  .post('/login', bodyLimit({ maxSize: 4096 }), async c => {
    const body = await c.req.json().catch(() => null);
    if (typeof body?.code !== 'string' || !body.code.length || body.code.length > 256) {
      return c.json({ error: 'Введите код мастера.' }, 400);
    }
    const token = await loginMaster(body.code);
    setCookie(c, masterSessionName, token, { ...sessionOptions, maxAge: sessionSeconds });
    return c.body(null, 204);
  })
  .post('/admin/logout', async c => {
    await logoutMaster(getCookie(c, masterSessionName)!);
    deleteCookie(c, masterSessionName, sessionOptions);
    return c.body(null, 204);
  })
  .post('/admin/password', bodyLimit({ maxSize: 4096,
    onError: c => c.json({ error: 'Слишком большой запрос.' }, 413)
  }), async c => {
    const body = await c.req.json().catch(() => null);
    if (typeof body?.currentCode !== 'string' || !body.currentCode.length || body.currentCode.length > 256) {
      return c.json({ error: 'Введите текущий пароль.' }, 400);
    }
    if (!isValidMasterCode(body.newCode)) {
      return c.json({ error: 'Введите новый пароль длиной от 5 до 256 символов в одну строку.' }, 400);
    }
    if (body.currentCode === body.newCode) {
      return c.json({ error: 'Новый пароль должен отличаться от текущего.' }, 400);
    }
    await changeMasterCode(getCookie(c, masterSessionName), body.currentCode, body.newCode);
    return c.body(null, 204);
  });

export const playerAuthRoutes = new Hono<PartyContext>()
  .get('/characters', async c => c.json(await listLoginNumbers(c.get('partyId'))))
  .post('/login', bodyLimit({ maxSize: 4096 }), async c => {
    const body = await c.req.json().catch(() => null);
    if (typeof body?.number !== 'string' || !/^\d{1,32}$/.test(body.number)) {
      return c.json({ error: 'Введите номер персонажа и секретный код.' }, 400);
    }
    if (!isValidPlayerCode(body.code)) {
      return c.json({ error: 'Введите секретный код из четырёх цифр.' }, 400);
    }
    const token = await loginPlayer(c.get('partyId'), body.number, body.code);
    setCookie(c, playerSessionName, token, { ...sessionOptions, maxAge: sessionSeconds });
    return c.body(null, 204);
  })
  .post('/logout', async c => {
    await logoutPlayer(c.get('partyId'), readPlayerToken(c));
    deleteCookie(c, playerSessionName, sessionOptions);
    return c.body(null, 204);
  });
