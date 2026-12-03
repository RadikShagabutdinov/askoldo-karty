import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { field, form, invalid, uuid, uuidPattern } from '../../shared/http';
import { readPlayerToken } from '../auth';
import { missing } from '../party-preparation';
import { editEntry } from './edit-entry';
import { openItem } from './open-item';
import { openScene } from './open-scene';
import { readCard } from './read-card';
import { startParty } from './start-party';

export const masterGameplayRoutes = new Hono()
  .post('/:party/start', async c => {
    const result = await startParty(uuid(c.req.param('party')));
    return c.json(result, 'error' in result ? 409 : 200);
  })
  .post('/:party/scenes/:scene/open', async c => {
    return c.json(await openScene(uuid(c.req.param('party')), uuid(c.req.param('scene'))));
  })
  .post('/:party/characters/:character/entries/:kind/:entry', async c => {
    const partyId = uuid(c.req.param('party'));
    const characterId = uuid(c.req.param('character'));
    const entryId = uuid(c.req.param('entry'));
    const kind = c.req.param('kind');
    if (kind !== 'memory' && kind !== 'scene') missing();
    const body = await form(c);
    if (Object.keys(body).some(key => !['version', 'hint', 'body'].includes(key))) {
      invalid('После старта можно изменить подсказку и личный текст.');
    }
    const version = body.version;
    if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 1) invalid('Некорректная версия записи.');
    const values = { hint: field(body.hint, 'Подсказка'), body: field(body.body, 'Личный текст') };
    return c.json(await editEntry(partyId, characterId, entryId, { kind, version, ...values }));
  });

export const playerGameplayRoutes = new Hono()
  .get('/:party/card', async c => {
    const token = readPlayerToken(c);
    if (!token) return c.json({ error: 'Войдите в партию.' }, 401);
    const card = await readCard(c.req.param('party').toLowerCase(), token);
    return card ? c.json(card) : c.json({ error: 'Войдите в партию.' }, 401);
  })
  .post('/:party/memories/:id/open', bodyLimit({ maxSize: 4096 }), async c => {
    const token = readPlayerToken(c);
    if (!token) return c.json({ error: 'Войдите в партию.' }, 401);
    const partyId = c.req.param('party').toLowerCase();
    const memoryId = c.req.param('id');
    if (!uuidPattern.test(memoryId)) return c.json({ error: 'Ячейка не найдена.' }, 404);
    const request = await c.req.json().catch(() => null);
    const pin: unknown = request?.pin;
    if (typeof pin !== 'string' || !/^\d{1,256}$/.test(pin)) {
      return c.json({ error: 'Введите PIN с наклейки цифрами.' }, 400);
    }
    const result = await openItem(partyId, token, memoryId, pin);
    if (result.status === 200) return c.json(result.entry);
    if (result.status === 429) c.header('Retry-After', String(result.retryAfter));
    return c.json({ error: result.error }, result.status);
  });
