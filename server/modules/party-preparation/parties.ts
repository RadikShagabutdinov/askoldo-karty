import { asc, eq, getTableColumns, sql } from 'drizzle-orm';
import { characters, db, memories, parties, sceneMembers, scenes } from '@server/shared/db';
import { missing } from './party-records';

const { codeHash, codeBox, partyId: characterParty, ...characterFields } = getTableColumns(characters);
const { pinHash, pinAttempts, pinWindowStart, ...memoryFields } = getTableColumns(memories);
const { partyId: sceneParty, ...sceneFields } = getTableColumns(scenes);
const { partyId: memberParty, ...memberFields } = getTableColumns(sceneMembers);

export function readParty(id: string) {
  return db.transaction(async tx => {
    const [party] = await tx.select({ name: parties.name, startedAt: parties.startedAt, run: parties.run })
      .from(parties).where(eq(parties.id, id));
    if (!party) missing();
    const people = await tx.select({ ...characterFields, hasCode: sql<boolean>`${codeBox} is not null` })
      .from(characters).where(eq(characterParty, id))
      .orderBy(sql`length(${characters.number})`, asc(characters.number));
    const entries = await tx.select(memoryFields).from(memories)
      .innerJoin(characters, eq(memories.characterId, characters.id)).where(eq(characterParty, id))
      .orderBy(asc(memories.name), asc(memories.id));
    const sceneList = await tx.select(sceneFields).from(scenes).where(eq(sceneParty, id)).orderBy(asc(scenes.name), asc(scenes.id));
    const members = await tx.select(memberFields).from(sceneMembers).where(eq(memberParty, id));
    return { ...party, people, memories: entries, scenes: sceneList, members };
  }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
}
