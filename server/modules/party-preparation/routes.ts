import { Hono } from 'hono';
import { db } from '../../shared/db';
import { digits, field, form, invalid, object, uuid } from '../../shared/http';
import { readImage } from '../../shared/media/read-image';
import { mediaForm } from './media-form';
import { musicArchive } from './music-archive';
import { createParty, listParties, readParty } from './parties';
import { readPlayerCode, saveCharacter } from './save-character';
import { saveMemory } from './save-memory';
import { saveScene } from './save-scene';

function record(body: Record<string, unknown>) {
  const id = uuid(body.id);
  const version = body.version;
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0) invalid('Некорректная версия записи.');
  return { id, version };
}

export const partyPreparationRoutes = new Hono()
  .get('/:party/music.zip', c => musicArchive(uuid(c.req.param('party'))))
  .get('/:party/images/:file', c => db.transaction(tx => readImage(tx, uuid(c.req.param('party')), c.req.param('file'))))
  .get('/', async c => c.json(await listParties()))
  .post('/', async c => {
    const body = await form(c);
    return c.json(await createParty(uuid(body.id), field(body.name, 'Название партии', true, 256).trim()));
  })
  .get('/:party', async c => c.json(await readParty(uuid(c.req.param('party')))))
  .post('/:party/characters', async c => {
    const partyId = uuid(c.req.param('party'));
    const body = await form(c);
    const { id, version } = record(body);
    const number = digits(body.number, 'Номер персонажа').replace(/^0+(?=\d)/, '');
    const trait1 = field(body.trait1, 'Первая черта', false, 256);
    const trait2 = field(body.trait2, 'Вторая черта', false, 256);
    const code = field(body.code, 'Секретный код', false, 256);
    return c.json(await saveCharacter(partyId, { id, version, number, trait1, trait2, code }));
  })
  .get('/:party/characters/:id/code', async c => {
    const id = uuid(c.req.param('id'));
    return c.json(await readPlayerCode(uuid(c.req.param('party')), id));
  })
  .post('/:party/characters/:character/memories', async c => {
    const partyId = uuid(c.req.param('party'));
    const characterId = uuid(c.req.param('character'));
    const { body, files } = await mediaForm(c);
    const { id, version } = record(body);
    const kind = body.kind;
    if (kind !== 'free' && kind !== 'item' && kind !== 'music') invalid('Выберите способ открытия.');
    if ([...files.keys()].some(key => key !== 'image' && !(key === 'audio' && kind === 'music'))) invalid('Проверьте тип вложения.');
    const traitSlot = kind === 'music' ? Number(body.traitSlot) : null;
    if (kind === 'music' && traitSlot !== 1 && traitSlot !== 2) invalid('Выберите черту персонажа.');
    const trackUrl = kind === 'music' ? field(body.trackUrl ?? '', 'Ссылка на песню', false, 2048).trim() || null : null;
    if (trackUrl && (!URL.canParse(trackUrl) || !['https:', 'http:'].includes(new URL(trackUrl).protocol))) invalid('Укажите ссылку HTTP или HTTPS.');
    const name = field(body.name, 'Название', true, 256).trim();
    const hint = field(body.hint, 'Подсказка');
    const text = field(body.body, 'Личный текст');
    const itemNumber = kind === 'item' ? digits(body.itemNumber, 'Номер предмета') : null;
    const pin = field(body.pin, 'PIN', false, 256);
    if (kind === 'item' && pin && !/^\d+$/.test(pin)) invalid('PIN должен состоять из цифр.');
    return c.json(await saveMemory(partyId, characterId, { id, version, kind, name, hint, body: text, itemNumber, pin, traitSlot, trackUrl,
      image: files.get('image'), audio: files.get('audio'), removeImage: body.removeImage === true }));
  })
  .post('/:party/scenes', async c => {
    const partyId = uuid(c.req.param('party'));
    const { body, files } = await mediaForm(c);
    const { id, version } = record(body);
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
    return c.json(await saveScene(partyId, { id, version, name, members }));
  });
