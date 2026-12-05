import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { ApiError, field, form, invalid, uuid, uuidPattern } from '../../shared/http';
import type { PartyContext } from '../../shared/http/party-context';
import { db } from '../../shared/db';
import { readImage } from '../../shared/media/read-image';
import { playerCharacterQuery, readPlayerToken } from '../auth';
import { missing } from '../party-preparation';
import { editEntry } from './edit-entry';
import { openItem } from './open-item';
import { openMusic } from './open-music';
import { readSceneVersion, setSceneOpen } from './set-scene-open';
import { readCard } from './read-card';
import { readRun } from './party-run';
import { resetParty } from './reset-party';
import { startParty } from './start-party';

export const masterGameplayRoutes = new Hono<PartyContext>()
  .post('/music/:entry/open', async c => {
    const run = readRun((await form(c)).run);
    return c.json(await openMusic(c.get('partyId'), uuid(c.req.param('entry')), run));
  })
  .post('/start', async c => {
    const result = await startParty(c.get('partyId'), readRun((await form(c)).run));
    return c.json(result, 'error' in result ? 409 : 200);
  })
  .post('/reset', async c => {
    const run = readRun((await form(c)).run);
    return c.json(await resetParty(c.get('partyId'), run));
  })
  .post('/scenes/:scene/open', async c => {
    const { run, version } = await form(c);
    return c.json(await setSceneOpen(c.get('partyId'), uuid(c.req.param('scene')), readRun(run), readSceneVersion(version), true));
  })
  .post('/scenes/:scene/close', async c => {
    const { run, version } = await form(c);
    return c.json(await setSceneOpen(c.get('partyId'), uuid(c.req.param('scene')), readRun(run), readSceneVersion(version), false));
  })
  .post('/characters/:character/entries/:kind/:entry', async c => {
    const partyId = c.get('partyId');
    const characterId = uuid(c.req.param('character'));
    const entryId = uuid(c.req.param('entry'));
    const kind = c.req.param('kind');
    if (kind !== 'memory' && kind !== 'scene') missing();
    const body = await form(c);
    if (Object.keys(body).some(key => !['run', 'version', 'hint', 'body'].includes(key))) {
      invalid('После старта можно изменить подсказку и личный текст.');
    }
    const version = body.version;
    if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 1) invalid('Некорректная версия записи.');
    const values = { hint: field(body.hint, 'Подсказка'), body: field(body.body, 'Личный текст') };
    return c.json(await editEntry(partyId, characterId, entryId, { kind, version, run: readRun(body.run), ...values }));
  });

export const playerGameplayRoutes = new Hono<PartyContext>()
  .get('/images/:file', async c => {
    const party = c.get('partyId');
    const token = readPlayerToken(c);
    if (!token) throw new ApiError(401, 'Войдите в партию.');
    return db.transaction(async tx => {
      const [person] = await playerCharacterQuery(tx, token, party);
      if (!person) throw new ApiError(401, 'Войдите в партию.');
      if (!person.startedAt) throw new ApiError(404, 'Изображение недоступно.');
      return readImage(tx, party, c.req.param('file'), person.id);
    }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
  })
  .get('/card', async c => {
    const token = readPlayerToken(c);
    if (!token) return c.json({ error: 'Войдите в партию.' }, 401);
    const card = await readCard(c.get('partyId'), token);
    return card ? c.json(card) : c.json({ error: 'Войдите в партию.' }, 401);
  })
  .post('/memories/:id/open', bodyLimit({ maxSize: 4096 }), async c => {
    const token = readPlayerToken(c);
    if (!token) return c.json({ error: 'Войдите в партию.' }, 401);
    const partyId = c.get('partyId');
    const memoryId = c.req.param('id');
    if (!uuidPattern.test(memoryId)) return c.json({ error: 'Ячейка не найдена.' }, 404);
    const request = await c.req.json().catch(() => null);
    const pin: unknown = request?.pin;
    if (typeof pin !== 'string' || !/^\d{1,256}$/.test(pin)) {
      return c.json({ error: 'Введите PIN с наклейки цифрами.' }, 400);
    }
    const result = await openItem(partyId, token, memoryId, pin, readRun(request.run));
    if (result.status === 200) return c.json(result.entry);
    if (result.status === 429) c.header('Retry-After', String(result.retryAfter));
    return c.json({ error: result.error }, result.status);
  });
