import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { ApiError, field, form, invalid, readTrackUrl, readVersion, uuid, uuidPattern } from '@server/shared/http';
import { saveMusicAssociations } from './music-associations';
import type { PartyContext } from '@server/shared/http/party-context';
import { readRun } from '@server/shared/http/party-run';
import { db } from '@server/shared/db';
import { readImage } from '@server/shared/media/read-image';
import { playerCharacterQuery, readPlayerToken } from '@server/modules/auth';
import { lockParty, missing } from '@server/modules/party-preparation';
import { editEntry } from './edit-entry';
import { openItem } from './open-item';
import { openEntry } from './open-entry';
import { openMusic } from './open-music';
import { readCard } from './read-card';
import { resetParty } from './reset-party';
import { saveQuality } from './save-quality';
import { setSceneOpen } from './set-scene-open';
import { startParty } from './start-party';
import { acknowledgeCompletion, saveCompletionMessage, saveGameMessages } from './completion-notice';
import { viewEntry } from './view-entry';
import { markVideoViewed, openVideoTask, readVideo, saveVideoTask, uploadVideo } from './video-task';
import { savePause } from './save-pause';

export const masterGameplayRoutes = new Hono<PartyContext>()
  .post('/video-task/open', async c => {
    await openVideoTask(c.get('partyId'), readRun((await form(c)).run));
    return c.body(null, 204);
  })
  .post('/video-task', async c => {
    await saveVideoTask(c.get('partyId'), await form(c));
    return c.body(null, 204);
  })
  .get('/characters/:character/video', c => readVideo(c.get('partyId'), readRun(Number(c.req.query('run'))),
    { characterId: uuid(c.req.param('character')) }, c.req.header('Range')))
  .post('/characters/:character/video/view', async c => {
    await markVideoViewed(c.get('partyId'), readRun((await form(c)).run), uuid(c.req.param('character')));
    return c.body(null, 204);
  })
  .post('/pause', async c => {
    const { run, pauseMinutes } = await form(c);
    return c.json(await savePause(c.get('partyId'), readRun(run), pauseMinutes));
  })
  .post('/messages', async c => {
    const { run, openingWaitMessage, completionMessage } = await form(c);
    return c.json(await saveGameMessages(c.get('partyId'), readRun(run), {
      openingWaitMessage: field(openingWaitMessage, 'Сообщение при попытке вспомнить слишком рано', true, 4000).trim(),
      completionMessage: field(completionMessage, 'Сообщение при полном восстановлении памяти', true, 4000).trim()
    }));
  })
  .post('/completion-message', async c => {
    const { run, message } = await form(c);
    return c.json(await saveCompletionMessage(c.get('partyId'), readRun(run), field(message, 'Сообщение', true, 4000).trim()));
  })
  .post('/music/:entry/open', async c => {
    const { run, version } = await form(c);
    return c.json(await openMusic(c.get('partyId'), uuid(c.req.param('entry')), readRun(run), readVersion(version)));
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
    return c.json(await setSceneOpen(c.get('partyId'), uuid(c.req.param('scene')), readRun(run), readVersion(version), true));
  })
  .post('/scenes/:scene/close', async c => {
    const { run, version } = await form(c);
    return c.json(await setSceneOpen(c.get('partyId'), uuid(c.req.param('scene')), readRun(run), readVersion(version), false));
  })
  .post('/scenes/:scene/participants/:character/quality', async c => {
    const { run, version, sceneVersion, quality } = await form(c);
    return c.json(await saveQuality(c.get('partyId'), uuid(c.req.param('scene')), uuid(c.req.param('character')), {
      run: readRun(run), version: readVersion(version), sceneVersion: readVersion(sceneVersion),
      quality: field(quality, 'Новое качество', false, 256).trim()
    }));
  })
  .post('/characters/:character/entries/:kind/:entry', async c => {
    const partyId = c.get('partyId');
    const characterId = uuid(c.req.param('character'));
    const entryId = uuid(c.req.param('entry'));
    const kind = c.req.param('kind');
    if (kind !== 'memory' && kind !== 'scene') missing();
    const body = await form(c);
    if (Object.keys(body).some(key => !['run', 'version', 'sceneVersion', 'hint', 'body'].includes(key))) {
      invalid('Этот редактор сохраняет подсказку и личный текст.');
    }
    const version = readVersion(body.version);
    const values = { hint: field(body.hint, 'Подсказка'), body: field(body.body, 'Личный текст') };
    const sceneVersion = kind === 'scene' ? readVersion(body.sceneVersion) : undefined;
    return c.json(await editEntry(partyId, characterId, entryId, { kind, version, sceneVersion, run: readRun(body.run), ...values }));
  });

export const playerGameplayRoutes = new Hono<PartyContext>()
  .get('/video', c => readVideo(c.get('partyId'), readRun(Number(c.req.query('run'))),
    { token: readPlayerToken(c) }, c.req.header('Range')))
  .post('/video', async c => {
    if (c.req.header('Content-Type') !== 'application/octet-stream') throw new ApiError(415, 'Требуется видеофайл.');
    await uploadVideo(c.get('partyId'), readPlayerToken(c), readRun(Number(c.req.query('run'))), c.req.raw);
    return c.json({ status: 'processing' }, 202);
  })
  .get('/images/:file', async c => {
    const party = c.get('partyId');
    const token = readPlayerToken(c);
    if (!token) throw new ApiError(401, 'Войдите в партию.');
    return db.transaction(async tx => {
      await lockParty(tx, party, 'share');
      const [person] = await playerCharacterQuery(tx, token, party);
      if (!person) throw new ApiError(401, 'Войдите в партию.');
      return readImage(tx, party, c.req.param('file'), person);
    });
  })
  .get('/card', async c => {
    const token = readPlayerToken(c);
    if (!token) return c.json({ error: 'Войдите в партию.' }, 401);
    const card = await readCard(c.get('partyId'), token);
    return card ? c.json(card) : c.json({ error: 'Войдите в партию.' }, 401);
  })
  .post('/completion-message/read', bodyLimit({ maxSize: 4096 }), async c => {
    const token = readPlayerToken(c);
    if (!token) throw new ApiError(401, 'Войдите в партию.');
    await acknowledgeCompletion(c.get('partyId'), token, readRun((await form(c)).run));
    return c.body(null, 204);
  })
  .post('/entries/free/:id/music-associations', bodyLimit({ maxSize: 32768 }), async c => {
    const token = readPlayerToken(c);
    if (!token) throw new ApiError(401, 'Войдите в партию.');
    const body = await form(c);
    return c.json(await saveMusicAssociations(c.get('partyId'), token, uuid(c.req.param('id')), {
      run: readRun(body.run), characterVersion: readVersion(body.characterVersion),
      associationVersion: readVersion(body.associationVersion),
      associationUrl1: body.associationUrl1 === null ? null : readTrackUrl(body.associationUrl1),
      associationUrl2: body.associationUrl2 === null ? null : readTrackUrl(body.associationUrl2)
    }));
  })
  .post('/entries/:kind/:id/view', bodyLimit({ maxSize: 4096 }), async c => {
    const token = readPlayerToken(c);
    if (!token) throw new ApiError(401, 'Войдите в партию.');
    const kind = c.req.param('kind');
    if (kind !== 'free' && kind !== 'item' && kind !== 'music' && kind !== 'scene' && kind !== 'confirmation') invalid('Неизвестный тип воспоминания.');
    const { run, version } = await form(c);
    await viewEntry(c.get('partyId'), token, uuid(c.req.param('id')), kind, readRun(run), readVersion(version));
    return c.body(null, 204);
  })
  .post('/entries/:kind/:id/open', bodyLimit({ maxSize: 4096 }), async c => {
    const token = readPlayerToken(c);
    if (!token) throw new ApiError(401, 'Войдите в партию.');
    const kind = c.req.param('kind');
    if (kind !== 'free' && kind !== 'music' && kind !== 'scene' && kind !== 'confirmation') invalid('Неизвестный способ открытия.');
    const { run, version, confirmed } = await form(c);
    await openEntry(c.get('partyId'), token, uuid(c.req.param('id')), kind, readRun(run), readVersion(version), confirmed === true);
    return c.body(null, 204);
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
