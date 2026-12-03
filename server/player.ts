import { createHash, randomBytes } from 'node:crypto';
import { and, asc, eq, gt, lte, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { verifyCode } from './codes';
import { db } from './db';
import { characters, memories, parties, playerAttempts, playerSessions, sceneMembers, scenes } from './schema';

export const player = new Hono();
const sessionName = '__Host-askoldo_player';
const sessionOptions = { httpOnly: true, secure: true, sameSite: 'Strict', path: '/' } as const;
const sessionSeconds = 12 * 60 * 60;
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
const uuidPattern = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const dummyCodeHash = 'scrypt-v1$' + '0'.repeat(32) + '$' + '0'.repeat(128);

player.use('/:party/*', async (c, next) => {
  if (!uuidPattern.test(c.req.param('party'))) return c.json({ error: 'Проверьте ссылку на партию.' }, 404);
  await next();
});

player.post('/:party/login', bodyLimit({ maxSize: 4096 }), async c => {
  const partyId = c.req.param('party').toLowerCase();
  const body = await c.req.json().catch(() => null);
  if (typeof body?.number !== 'string' || !/^\d{1,32}$/.test(body.number) ||
      typeof body.code !== 'string' || !body.code.length || body.code.length > 256) {
    return c.json({ error: 'Введите номер персонажа и секретный код.' }, 400);
  }
  const number = body.number.replace(/^0+(?=\d)/, '');
  const [party] = await db.select({ id: parties.id }).from(parties).where(eq(parties.id, partyId));
  if (!party) return c.json({ error: 'Проверьте ссылку на партию.' }, 404);

  const newWindow = sql`${playerAttempts.windowStart} <= now() - interval '1 minute'`;
  const [attempt] = await db.transaction(async tx => {
    await tx.delete(playerAttempts).where(lte(playerAttempts.windowStart, sql`now() - interval '5 minutes'`));
    return tx.insert(playerAttempts).values({ partyId, number, attempts: 1 })
      .onConflictDoUpdate({
        target: [playerAttempts.partyId, playerAttempts.number],
        set: {
          windowStart: sql`case when ${newWindow} then now() else ${playerAttempts.windowStart} end`,
          attempts: sql`case when ${newWindow} then 1 else ${playerAttempts.attempts} + 1 end`
        },
        setWhere: sql`${newWindow} or ${playerAttempts.attempts} < 5`
      }).returning({ attempts: playerAttempts.attempts });
  });
  if (!attempt) {
    c.header('Retry-After', '60');
    return c.json({ error: 'Слишком много попыток. Попробуйте через минуту.' }, 429);
  }

  const [person] = await db.select({ id: characters.id, codeHash: characters.codeHash }).from(characters)
    .where(and(eq(characters.partyId, partyId), eq(characters.number, number)));
  const verified = await verifyCode(body.code, person?.codeHash ?? dummyCodeHash);
  const denied = () => c.json({ error: 'Неверный номер персонажа или секретный код.' }, 401);
  if (!verified || !person?.codeHash) return denied();

  const token = randomBytes(32).toString('hex');
  const saved = await db.transaction(async tx => {
    const [current] = await tx.select({ id: characters.id }).from(characters)
      .where(and(eq(characters.id, person.id), eq(characters.number, number), eq(characters.codeHash, person.codeHash!)))
      .for('update');
    if (!current) return false;
    await tx.delete(playerSessions).where(lte(playerSessions.expiresAt, sql`now()`));
    await tx.insert(playerSessions).values({ tokenHash: tokenHash(token), characterId: person.id,
      expiresAt: sql`now() + ${sessionSeconds} * interval '1 second'` });
    return true;
  });
  if (!saved) return denied();
  setCookie(c, sessionName, token, { ...sessionOptions, maxAge: sessionSeconds });
  return c.body(null, 204);
});

player.get('/:party/card', async c => {
  const token = getCookie(c, sessionName);
  const partyId = c.req.param('party').toLowerCase();
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return c.json({ error: 'Войдите в партию.' }, 401);

  const card = await db.transaction(async tx => {
    const [person] = await tx.select({ id: characters.id, number: characters.number, trait1: characters.trait1,
      trait2: characters.trait2, startedAt: parties.startedAt }).from(playerSessions)
      .innerJoin(characters, eq(characters.id, playerSessions.characterId))
      .innerJoin(parties, eq(parties.id, characters.partyId))
      .where(and(eq(playerSessions.tokenHash, tokenHash(token)), eq(parties.id, partyId), gt(playerSessions.expiresAt, sql`now()`)));
    if (!person) return null;
    if (!person.startedAt) return { status: 'waiting' };
    const entries = await tx.select({
      id: memories.id, kind: memories.kind, name: memories.name, hint: memories.hint, itemNumber: memories.itemNumber,
      body: sql<string | null>`case when ${memories.kind} = 'free' then ${memories.body} end`
    }).from(memories).where(eq(memories.characterId, person.id))
      .orderBy(asc(memories.kind), asc(memories.name), asc(memories.id));
    const assigned = await tx.select({ id: scenes.id, name: scenes.name, hint: sceneMembers.hint }).from(sceneMembers)
      .innerJoin(scenes, and(eq(scenes.id, sceneMembers.sceneId), eq(scenes.partyId, sceneMembers.partyId)))
      .where(and(eq(sceneMembers.characterId, person.id), eq(sceneMembers.partyId, partyId)))
      .orderBy(asc(scenes.name), asc(scenes.id));
    return {
      status: 'started', number: person.number, trait1: person.trait1, trait2: person.trait2,
      entries: [
        ...entries.map(({ body, ...entry }) => body === null ? entry : { ...entry, body }),
        ...assigned.map(entry => ({ ...entry, kind: 'scene', itemNumber: null }))
      ]
    };
  }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
  return card ? c.json(card) : c.json({ error: 'Войдите в партию.' }, 401);
});

player.post('/:party/logout', async c => {
  const token = getCookie(c, sessionName);
  if (token && /^[a-f0-9]{64}$/.test(token)) {
    const people = db.select({ id: characters.id }).from(characters)
      .where(eq(characters.partyId, c.req.param('party').toLowerCase()));
    await db.delete(playerSessions).where(and(eq(playerSessions.tokenHash, tokenHash(token)),
      sql`${playerSessions.characterId} in (${people})`));
  }
  deleteCookie(c, sessionName, sessionOptions);
  return c.body(null, 204);
});
