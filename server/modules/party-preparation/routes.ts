import { Hono } from 'hono';
import { isValidPlayerCode } from '@server/shared/codes';
import { db } from '@server/shared/db';
import { digits, field, form, invalid, object, readVersion, uuid } from '@server/shared/http';
import type { PartyContext } from '@server/shared/http/party-context';
import { readRun } from '@server/shared/http/party-run';
import { readImage } from '@server/shared/media/read-image';
import { deleteCharacter, deleteMemory, deleteMemoryAudio, deleteScene } from './delete-records';
import { mediaForm } from './media-form';
import { musicArchive } from './music-archive';
import { readParty } from './parties';
import { lockParty } from './party-records';
import { readPlayerCode, saveCharacter } from './save-character';
import { saveMemory } from './save-memory';
import { saveMemoryOrder } from './memory-order';
import { saveScene } from './save-scene';
import { saveSceneOrder } from './save-scene-order';

function record(body: Record<string, unknown>) {
  const id = uuid(body.id);
  const version = body.version;
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0) invalid('Некорректная версия записи.');
  return { id, version, run: readRun(body.run) };
}

function revision(body: Record<string, unknown>) {
  return { run: readRun(body.run), version: readVersion(body.version) };
}

function sceneIds(value: unknown) {
  if (!Array.isArray(value)) invalid('Проверьте список сцен.');
  const ids = value.map(uuid);
  if (new Set(ids).size !== ids.length) invalid('Сцена указана дважды.');
  return ids;
}

function entryKeys(value: unknown) {
  if (!Array.isArray(value)) invalid('Проверьте список воспоминаний.');
  const keys = value.map(key => {
    if (typeof key !== 'string') invalid('Проверьте список воспоминаний.');
    const [source, id, extra] = key.split('/');
    if (extra !== undefined || (source !== 'memory' && source !== 'scene')) invalid('Проверьте список воспоминаний.');
    return source + '/' + uuid(id);
  });
  if (new Set(keys).size !== keys.length) invalid('Воспоминание указано дважды.');
  return keys;
}

export const partyPreparationRoutes = new Hono<PartyContext>()
  .get('/music.zip', c => musicArchive(c.get('partyId')))
  .get('/images/:file', c => db.transaction(async tx => {
    const partyId = c.get('partyId');
    await lockParty(tx, partyId, 'share');
    return readImage(tx, partyId, c.req.param('file'));
  }))
  .get('/', async c => c.json(await readParty(c.get('partyId'))))
  .post('/characters', async c => {
    const partyId = c.get('partyId');
    const body = await form(c);
    const recordFields = record(body);
    const number = digits(body.number, 'Номер персонажа').replace(/^0+(?=\d)/, '');
    const trait1 = field(body.trait1, 'Первая черта', false, 256);
    const trait2 = field(body.trait2, 'Вторая черта', false, 256);
    const code = body.code;
    if (code !== '' && !isValidPlayerCode(code)) invalid('Введите секретный код из четырёх цифр.');
    return c.json(await saveCharacter(partyId, { ...recordFields, number, trait1, trait2, code }));
  })
  .get('/characters/:id/code', async c => {
    const id = uuid(c.req.param('id'));
    return c.json(await readPlayerCode(c.get('partyId'), id));
  })
  .post('/characters/:character/delete', async c => c.json(await deleteCharacter(
    c.get('partyId'), uuid(c.req.param('character')), revision(await form(c)))))
  .post('/characters/:character/memories/:memory/delete', async c => c.json(await deleteMemory(
    c.get('partyId'), uuid(c.req.param('character')), uuid(c.req.param('memory')), revision(await form(c)))))
  .post('/characters/:character/memories/:memory/audio/delete', async c => c.json(await deleteMemoryAudio(
    c.get('partyId'), uuid(c.req.param('character')), uuid(c.req.param('memory')), revision(await form(c)))))
  .post('/characters/:character/memories', async c => {
    const partyId = c.get('partyId');
    const characterId = uuid(c.req.param('character'));
    const { body, files } = await mediaForm(c);
    const recordFields = record(body);
    const kind = body.kind;
    if (kind !== 'free' && kind !== 'item' && kind !== 'music' && kind !== 'confirmation') invalid('Выберите способ открытия.');
    if ([...files.keys()].some(key => key !== 'image' && !(key === 'audio' && kind === 'music'))) invalid('Проверьте тип вложения.');
    const traitSlot = kind === 'music' ? Number(body.traitSlot) : null;
    if (kind === 'music' && traitSlot !== 1 && traitSlot !== 2) invalid('Выберите черту персонажа.');
    const trackUrl = kind === 'music' ? field(body.trackUrl ?? '', 'Ссылка на песню', false, 2048).trim() || null : null;
    if (trackUrl && (!URL.canParse(trackUrl) || !['https:', 'http:'].includes(new URL(trackUrl).protocol))) invalid('Укажите ссылку HTTP или HTTPS.');
    const name = field(body.name, 'Название', true, 256).trim();
    const hint = field(body.hint, 'Подсказка');
    let confirmationPrompt: string | undefined = '';
    if (kind === 'confirmation' || (kind === 'music' && body.confirmationPrompt !== undefined)) {
      confirmationPrompt = field(body.confirmationPrompt, 'Текст подтверждения', true).trim();
    } else if (kind === 'music') {
      confirmationPrompt = undefined;
    }
    const text = field(body.body, 'Личный текст');
    const itemNumber = kind === 'item' ? digits(body.itemNumber, 'Номер предмета') : null;
    const pin = field(body.pin, 'PIN', false, 256);
    if (kind === 'item' && pin && !/^\d+$/.test(pin)) invalid('PIN должен состоять из цифр.');
    return c.json(await saveMemory(partyId, characterId, { ...recordFields, kind, name, hint, confirmationPrompt, body: text, itemNumber, pin, traitSlot, trackUrl,
      image: files.get('image'), audio: files.get('audio'), removeImage: body.removeImage === true }));
  })
  .post('/characters/:character/memories/order', async c => {
    const body = await form(c);
    const previous = entryKeys(body.previousKeys);
    const next = entryKeys(body.entryKeys);
    const expected = new Set(previous);
    if (previous.length !== next.length || next.some(key => !expected.has(key))) invalid('Проверьте список воспоминаний.');
    return c.json(await saveMemoryOrder(c.get('partyId'), uuid(c.req.param('character')), readRun(body.run), previous, next));
  })
  .post('/scenes/order', async c => {
    const body = await form(c);
    const previous = sceneIds(body.previousIds);
    const next = sceneIds(body.sceneIds);
    const expected = new Set(previous);
    if (previous.length !== next.length || next.some(id => !expected.has(id))) invalid('Проверьте список сцен.');
    return c.json(await saveSceneOrder(c.get('partyId'), readRun(body.run), previous, next));
  })
  .post('/scenes/:scene/delete', async c => c.json(await deleteScene(
    c.get('partyId'), uuid(c.req.param('scene')), revision(await form(c)))))
  .post('/scenes', async c => {
    const partyId = c.get('partyId');
    const { body, files } = await mediaForm(c);
    const recordFields = record(body);
    const name = field(body.name, 'Название сцены', true, 256).trim();
    if (!Array.isArray(body.members) || !body.members.length) invalid('Выберите хотя бы одного участника.');
    const members = body.members.map(raw => {
      const m = object(raw);
      const characterId = uuid(m.characterId);
      return { characterId, image: files.get('image-' + characterId), removeImage: m.removeImage === true,
        hint: field(m.hint, 'Подсказка'), body: field(m.body, 'Личный текст') };
    });
    const allowed = new Set(members.map(member => 'image-' + member.characterId));
    if ([...files.keys()].some(key => !allowed.has(key))) invalid('Выберите участника для каждого изображения.');
    if (new Set(members.map(m => m.characterId)).size !== members.length) invalid('Участник указан дважды.');
    return c.json(await saveScene(partyId, { ...recordFields, name, members }));
  });
