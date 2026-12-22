import { and, eq } from 'drizzle-orm';
import { revokeCharacterSessions } from '@server/modules/auth';
import { hashCode, revealCode, sealCode } from '@server/shared/codes';
import { characters, db } from '@server/shared/db';
import { belongsToCharacter, conflict, partyWrite, missing } from './party-records';

type CharacterUpdate = { id: string; version: number; run: number; number: string; trait1: string; trait2: string; code: string };

export async function saveCharacter(partyId: string, { id, version, run, number, trait1, trait2, code }: CharacterUpdate) {
  const secret = code ? { codeBox: sealCode(code, id), codeHash: await hashCode(code) } : {};
  const values = { number, trait1, trait2, ...secret };
  await partyWrite(partyId, run, async tx => {
    const saved = version === 0
      ? await tx.insert(characters).values({ id, partyId, ...values }).onConflictDoNothing({ target: characters.id }).returning({ id: characters.id })
      : await tx.update(characters).set({ ...values, version: version + 1 })
        .where(and(belongsToCharacter(partyId, id), eq(characters.version, version))).returning({ id: characters.id });
    if (!saved.length) conflict();
    if (code && version > 0) await revokeCharacterSessions(tx, id);
  });
  return { id };
}

export async function readPlayerCode(partyId: string, id: string) {
  const [person] = await db.select({ codeBox: characters.codeBox }).from(characters)
    .where(belongsToCharacter(partyId, id));
  if (!person?.codeBox) missing();
  return { code: revealCode(person.codeBox, id) };
}
