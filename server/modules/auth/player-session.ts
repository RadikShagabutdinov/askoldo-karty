import { and, eq, gt, isNotNull, lte, sql } from 'drizzle-orm';
import { verifyCode } from '@server/shared/codes';
import { characters, db, parties, playerAttempts, playerSessions, type Transaction } from '@server/shared/db';
import { memoryComplete } from '@server/shared/db/memory-completion';
import { ApiError } from '@server/shared/http';
import { createToken, isSessionToken, sessionSeconds, tokenHash } from './session';

const dummyCodeHash = 'scrypt-v1$' + '0'.repeat(32) + '$' + '0'.repeat(128);

export async function listLoginNumbers(partyId: string) {
  const rows = await db.select({ number: characters.number }).from(characters)
    .where(and(eq(characters.partyId, partyId), isNotNull(characters.codeHash)))
    .orderBy(sql`length(${characters.number})`, characters.number);
  return rows.map(row => row.number);
}

export async function loginPlayer(partyId: string, rawNumber: string, code: string) {
  const number = rawNumber.replace(/^0+(?=\d)/, '');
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
    throw new ApiError(429, 'Слишком много попыток. Попробуйте через минуту.', 60);
  }

  const [person] = await db.select({ id: characters.id, codeHash: characters.codeHash }).from(characters)
    .where(and(eq(characters.partyId, partyId), eq(characters.number, number)));
  const verified = await verifyCode(code, person?.codeHash ?? dummyCodeHash);
  const denied = () => { throw new ApiError(401, 'Неверный номер персонажа или секретный код.'); };
  if (!verified || !person?.codeHash) return denied();

  const token = createToken();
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
  return token;
}

export function playerCharacterQuery(tx: Transaction, token: string, partyId: string) {
  return tx.select({ id: characters.id, number: characters.number, trait1: characters.trait1,
    trait2: characters.trait2, characterVersion: characters.version,
    associationUrl1: characters.associationUrl1, associationUrl2: characters.associationUrl2,
    associationVersion: characters.associationVersion, memoryComplete, completionMessageRead: characters.completionMessageRead,
    completionMessage: parties.completionMessage, openingWaitMessage: parties.openingWaitMessage,
    startedAt: parties.startedAt, run: parties.run,
    pauseMinutes: parties.pauseMinutes, lastMemoryOpenedAt: characters.lastMemoryOpenedAt }).from(playerSessions)
    .innerJoin(characters, eq(characters.id, playerSessions.characterId))
    .innerJoin(parties, eq(parties.id, characters.partyId))
    .where(and(eq(playerSessions.tokenHash, tokenHash(token)), eq(parties.id, partyId),
      gt(playerSessions.expiresAt, sql`now()`)));
}

export async function revokeCharacterSessions(tx: Transaction, characterId: string) {
  await tx.delete(playerSessions).where(eq(playerSessions.characterId, characterId));
}

export async function logoutPlayer(partyId: string, token: string | undefined) {
  if (!isSessionToken(token)) return;
  const people = db.select({ id: characters.id }).from(characters).where(eq(characters.partyId, partyId));
  await db.delete(playerSessions).where(and(eq(playerSessions.tokenHash, tokenHash(token)),
    sql`${playerSessions.characterId} in (${people})`));
}
