import { and, asc, desc, eq, getTableColumns, sql } from 'drizzle-orm';
import { characters, db, memories, parties, sceneMembers, scenes } from '../../shared/db';
import { conflict, missing } from './party-records';

export function listParties() {
  return db.select({ id: parties.id, name: parties.name, startedAt: parties.startedAt })
    .from(parties).orderBy(desc(parties.createdAt));
}

export async function createParty(id: string, name: string) {
  await db.insert(parties).values({ id, name }).onConflictDoNothing();
  const [party] = await db.select().from(parties).where(eq(parties.id, id));
  if (!party) missing();
  if (party.name !== name) conflict();
  return { id };
}

const { codeHash, codeBox, ...characterFields } = getTableColumns(characters);
const { pinHash, pinAttempts, pinWindowStart, ...memoryFields } = getTableColumns(memories);

export function readParty(id: string) {
  return db.transaction(async tx => {
    const [party] = await tx.select().from(parties).where(eq(parties.id, id));
    if (!party) missing();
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
}
