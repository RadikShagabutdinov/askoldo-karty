import { Hono } from 'hono';
import { digits, field, form, invalid, object, uuid } from '../../shared/http';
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
    const body = await form(c);
    const { id, version } = record(body);
    const kind = body.kind;
    if (kind !== 'free' && kind !== 'item') invalid('Выберите способ открытия.');
    const name = field(body.name, 'Название', true, 256).trim();
    const hint = field(body.hint, 'Подсказка');
    const text = field(body.body, 'Личный текст');
    const itemNumber = kind === 'item' ? digits(body.itemNumber, 'Номер предмета') : null;
    const pin = field(body.pin, 'PIN', false, 256);
    if (kind === 'item' && pin && !/^\d+$/.test(pin)) invalid('PIN должен состоять из цифр.');
    return c.json(await saveMemory(partyId, characterId, { id, version, kind, name, hint, body: text, itemNumber, pin }));
  })
  .post('/:party/scenes', async c => {
    const partyId = uuid(c.req.param('party'));
    const body = await form(c);
    const { id, version } = record(body);
    const name = field(body.name, 'Название сцены', true, 256).trim();
    if (!Array.isArray(body.members) || !body.members.length) invalid('Выберите хотя бы одного участника.');
    const members = body.members.map(raw => {
      const m = object(raw);
      return { characterId: uuid(m.characterId),
        hint: field(m.hint, 'Подсказка'), body: field(m.body, 'Личный текст') };
    });
    if (new Set(members.map(m => m.characterId)).size !== members.length) invalid('Участник указан дважды.');
    return c.json(await saveScene(partyId, { id, version, name, members }));
  });
