import { and, asc, eq, getTableColumns, sql } from 'drizzle-orm';
import { characters, db, memories, parties, sceneMembers, scenes } from '@server/shared/db';
import { introductionLocked } from '@server/shared/db/memory-access';
import { memoryComplete } from '@server/shared/db/memory-completion';
import { missing } from './party-records';
import { characterQualities } from './character-qualities';

const { codeHash, codeBox, partyId: characterParty, completionMessageRead, lastMemoryOpenedAt, ...characterFields } = getTableColumns(characters);
const { pinHash, pinAttempts, pinWindowStart, ...memoryFields } = getTableColumns(memories);
const { partyId: sceneParty, ...sceneFields } = getTableColumns(scenes);
const { partyId: memberParty, ...memberFields } = getTableColumns(sceneMembers);

export function readParty(id: string) {
  return db.transaction(async tx => {
    const [party] = await tx.select({ name: parties.name, startedAt: parties.startedAt, run: parties.run,
      completionMessage: parties.completionMessage, openingWaitMessage: parties.openingWaitMessage })
      .from(parties).where(eq(parties.id, id));
    if (!party) missing();
    const people = await tx.select({ ...characterFields, memoryComplete, hasCode: sql<boolean>`${codeBox} is not null` })
      .from(characters).where(eq(characterParty, id))
      .orderBy(sql`length(${characters.number})`, asc(characters.number));
    const entries = await tx.select(memoryFields).from(memories)
      .innerJoin(characters, eq(memories.characterId, characters.id)).where(eq(characterParty, id))
      .orderBy(asc(memories.name), asc(memories.id));
    const sceneList = await tx.select(sceneFields).from(scenes).where(eq(sceneParty, id)).orderBy(asc(scenes.position), asc(scenes.id));
    const members = await tx.select(memberFields).from(sceneMembers)
      .innerJoin(scenes, and(eq(scenes.id, sceneMembers.sceneId), eq(scenes.partyId, sceneMembers.partyId)))
      .where(eq(memberParty, id)).orderBy(asc(scenes.position), asc(scenes.id), asc(sceneMembers.characterId));
    const locked = introductionLocked(party.startedAt);
    const baseOwners = new Set<string>();
    const entriesWithAccess = entries.map(memory => {
      const base = memory.kind === 'free' && !baseOwners.has(memory.characterId);
      if (base) baseOwners.add(memory.characterId);
      return { ...memory, available: locked ? base : base || Boolean(memory.playerOpenedAt) };
    });
    const openScenes = new Set(sceneList.filter(scene => scene.openedAt).map(scene => scene.id));
    const assigned = new Map<string, typeof members>();
    for (const member of members) {
      if (locked || !openScenes.has(member.sceneId) || !member.quality) continue;
      const list = assigned.get(member.characterId) ?? [];
      list.push(member);
      assigned.set(member.characterId, list);
    }
    return { ...party, introductionLocked: locked, people: people.map(({ trait1, trait2, ...person }) => ({ ...person, memoryComplete: !locked && person.memoryComplete,
      qualities: characterQualities({ trait1, trait2 }, assigned.get(person.id) ?? [])
    })), memories: entriesWithAccess, scenes: sceneList,
    members: members.map(member => ({ ...member, available: !locked && openScenes.has(member.sceneId) && Boolean(member.openedAt) })) };
  }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
}
