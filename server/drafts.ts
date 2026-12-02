import { and, asc, desc, eq, getTableColumns, sql } from 'drizzle-orm';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import { db } from './db';
import { characters, parties, memories, scenes, sceneMembers } from './schema';
import { hashCode } from './codes';
import { revealCode, sealCode } from './player-code';

export const drafts = new Hono();
drafts.use('*', bodyLimit({ maxSize: 4 * 1024 * 1024,
  onError: c => c.json({ error: 'Слишком большой объём текста для одного сохранения.' }, 413) }));

function invalid(message: string): never { throw new HTTPException(400, { message }); }
function missing(): never { throw new HTTPException(404, { message: 'Запись не найдена в этой партии.' }); }
function conflict(): never {
  throw new HTTPException(409, { message: 'Запись уже сохранена или изменилась. Откройте её заново, чтобы увидеть сохранённый вариант.' });
}

function uuid(value: unknown) {
  if (typeof value !== 'string' || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value)) invalid('Некорректный идентификатор записи.');
  return value.toLowerCase();
}

function field(value: unknown, label: string, required = false, max = 32000) {
  if (typeof value !== 'string' || value.length > max || value.includes('\0') || (required && !value.trim())) {
    invalid('Проверьте поле «' + label + '».');
  }
  return value;
}

function digits(value: unknown, label: string) {
  const number = field(value, label, true, 32);
  if (!/^\d+$/.test(number)) invalid('В поле «' + label + '» нужны цифры.');
  return number;
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid('Проверьте данные формы.');
  return value as Record<string, unknown>;
}

async function form(c: Context) {
  return object(await c.req.json().catch(() => null));
}

function record(body: Record<string, unknown>) {
  const id = uuid(body.id);
  const version = body.version;
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0) invalid('Некорректная версия записи.');
  return { id, version };
}

async function requireParty(id: string) {
  const [party] = await db.select().from(parties).where(eq(parties.id, id));
  return party ?? missing();
}

function belongsToCharacter(partyId: string, id: string) {
  return and(eq(characters.partyId, partyId), eq(characters.id, id));
}

drafts.get('/', async c => c.json(await db.select({ id: parties.id, name: parties.name })
  .from(parties).orderBy(desc(parties.createdAt))));

drafts.post('/', async c => {
  const body = await form(c);
  const id = uuid(body.id);
  const name = field(body.name, 'Название партии', true, 256).trim();
  await db.insert(parties).values({ id, name }).onConflictDoNothing();
  if ((await requireParty(id)).name !== name) conflict();
  return c.json({ id });
});

const { codeHash, codeBox, ...characterFields } = getTableColumns(characters);
const { pinHash, ...memoryFields } = getTableColumns(memories);

drafts.get('/:party', async c => {
  const party = await requireParty(uuid(c.req.param('party')));
  const contents = await db.transaction(async tx => {
    const people = await tx.select({ ...characterFields, hasCode: sql<boolean>`${codeBox} is not null` })
      .from(characters).where(eq(characters.partyId, party.id))
      .orderBy(sql`length(${characters.number})`, asc(characters.number));
    const entries = await tx.select(memoryFields).from(memories)
      .innerJoin(characters, eq(memories.characterId, characters.id)).where(eq(characters.partyId, party.id))
      .orderBy(asc(memories.name), asc(memories.id));
    const sceneList = await tx.select().from(scenes).where(eq(scenes.partyId, party.id)).orderBy(asc(scenes.name), asc(scenes.id));
    const members = await tx.select().from(sceneMembers).where(eq(sceneMembers.partyId, party.id));
    return { ...party, people, memories: entries, scenes: sceneList, members };
  }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
  return c.json(contents);
});

drafts.post('/:party/characters', async c => {
  const partyId = uuid(c.req.param('party'));
  await requireParty(partyId);
  const body = await form(c);
  const { id, version } = record(body);
  const number = digits(body.number, 'Номер персонажа').replace(/^0+(?=\d)/, '');
  const trait1 = field(body.trait1, 'Первая черта', false, 256);
  const trait2 = field(body.trait2, 'Вторая черта', false, 256);
  const code = field(body.code, 'Секретный код', false, 256);
  const secret = code ? { codeBox: sealCode(code, id), codeHash: await hashCode(code) } : {};
  const values = { number, trait1, trait2, ...secret };
  const saved = version === 0
    ? await db.insert(characters).values({ id, partyId, ...values }).onConflictDoNothing({ target: characters.id }).returning({ id: characters.id })
    : await db.update(characters).set({ ...values, version: version + 1 })
      .where(and(belongsToCharacter(partyId, id), eq(characters.version, version))).returning({ id: characters.id });
  if (!saved.length) conflict();
  return c.json({ id });
});

drafts.get('/:party/characters/:id/code', async c => {
  const id = uuid(c.req.param('id'));
  const [person] = await db.select({ codeBox }).from(characters)
    .where(belongsToCharacter(uuid(c.req.param('party')), id));
  if (!person?.codeBox) missing();
  return c.json({ code: revealCode(person.codeBox, id) });
});

drafts.post('/:party/characters/:character/memories', async c => {
  const characterId = uuid(c.req.param('character'));
  const [person] = await db.select({ id: characters.id }).from(characters)
    .where(belongsToCharacter(uuid(c.req.param('party')), characterId));
  if (!person) missing();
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
  const values = { name, hint, body: text, itemNumber, kind } as const;
  const hash = kind === 'item' && pin ? await hashCode(pin) : null;
  if (version === 0) {
    if (kind === 'item' && !hash) invalid('Введите PIN с наклейки.');
    const saved = await db.insert(memories).values({ id, characterId, ...values, pinHash: hash })
      .onConflictDoNothing({ target: memories.id }).returning({ id: memories.id });
    if (!saved.length) conflict();
  } else {
    const sameEntry = and(eq(memories.id, id), eq(memories.characterId, characterId), eq(memories.version, version));
    const [previous] = await db.select({ kind: memories.kind }).from(memories).where(sameEntry);
    if (!previous) conflict();
    if (kind === 'item' && previous.kind !== 'item' && !hash) invalid('Введите PIN с наклейки.');
    const saved = await db.update(memories).set({ ...values, version: version + 1,
      pinHash: kind === 'item' && !hash ? undefined : hash }).where(sameEntry).returning({ id: memories.id });
    if (!saved.length) conflict();
  }
  return c.json({ id });
});

drafts.post('/:party/scenes', async c => {
  const partyId = uuid(c.req.param('party'));
  await requireParty(partyId);
  const body = await form(c);
  const { id, version } = record(body);
  const name = field(body.name, 'Название сцены', true, 256).trim();
  if (!Array.isArray(body.members) || !body.members.length) invalid('Выберите хотя бы одного участника.');
  const members = body.members.map(raw => {
    const m = object(raw);
    return { sceneId: id, partyId, characterId: uuid(m.characterId),
      hint: field(m.hint, 'Подсказка'), body: field(m.body, 'Личный текст') };
  });
  if (new Set(members.map(m => m.characterId)).size !== members.length) invalid('Участник указан дважды.');
  await db.transaction(async tx => {
    const saved = version === 0
      ? await tx.insert(scenes).values({ id, partyId, name }).onConflictDoNothing().returning({ id: scenes.id })
      : await tx.update(scenes).set({ name, version: version + 1 })
        .where(and(eq(scenes.id, id), eq(scenes.partyId, partyId), eq(scenes.version, version))).returning({ id: scenes.id });
    if (!saved.length) conflict();
    if (version) await tx.delete(sceneMembers).where(eq(sceneMembers.sceneId, id));
    await tx.insert(sceneMembers).values(members);
  });
  return c.json({ id });
});
