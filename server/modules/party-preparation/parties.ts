import { and, asc, eq, getTableColumns, sql } from 'drizzle-orm';
import { characters, db, memories, parties, sceneMembers, scenes, videoReplies } from '@server/shared/db';
import { introductionLocked, memoryOrder, nextMemoryOpenAt } from '@server/shared/db/memory-access';
import { readVideoTask } from '@server/shared/db/video-task';
import { memoryComplete } from '@server/shared/db/memory-completion';
import { missing } from './party-records';
import { characterQualities } from './character-qualities';
import { revealCode } from '@server/shared/codes';

const { codeHash, codeBox, partyId: characterParty, completionMessageRead, ...characterFields } = getTableColumns(characters);
const { pinHash, pinAttempts, pinWindowStart, ...memoryFields } = getTableColumns(memories);
const { partyId: sceneParty, ...sceneFields } = getTableColumns(scenes);
const { partyId: memberParty, ...memberFields } = getTableColumns(sceneMembers);

function readItemPin(id: string, box: string | null) {
  if (!box) return null;
  try {
    return revealCode(box, 'item:' + id);
  } catch {
    // A missing key or damaged copy must not prevent the master from opening the party.
    return null;
  }
}

export function readParty(id: string) {
  return db.transaction(async tx => {
    const [party] = await tx.select({ name: parties.name, startedAt: parties.startedAt, run: parties.run,
      pauseMinutes: parties.pauseMinutes, completionMessage: parties.completionMessage, openingWaitMessage: parties.openingWaitMessage })
      .from(parties).where(eq(parties.id, id));
    if (!party) missing();
    const videoTask = await readVideoTask(tx, id);
    const videos = await tx.select({ characterId: videoReplies.characterId, sentAt: videoReplies.sentAt,
      viewedAt: videoReplies.viewedAt }).from(videoReplies).where(and(eq(videoReplies.partyId, id),
      eq(videoReplies.run, party.run), eq(videoReplies.status, 'ready')));
    const answers = new Map(videos.map(({ characterId, ...reply }) => [characterId, reply]));
    const people = await tx.select({ ...characterFields, memoryComplete, hasCode: sql<boolean>`${codeBox} is not null` })
      .from(characters).where(eq(characterParty, id))
      .orderBy(sql`length(${characters.number})`, asc(characters.number));
    const entries = await tx.select(memoryFields).from(memories)
      .innerJoin(characters, eq(memories.characterId, characters.id)).where(eq(characterParty, id))
      .orderBy(asc(memories.position), asc(memories.id));
    const sceneList = await tx.select(sceneFields).from(scenes).where(eq(sceneParty, id)).orderBy(asc(scenes.position), asc(scenes.id));
    const members = await tx.select(memberFields).from(sceneMembers)
      .innerJoin(scenes, and(eq(scenes.id, sceneMembers.sceneId), eq(scenes.partyId, sceneMembers.partyId)))
      .where(eq(memberParty, id)).orderBy(asc(scenes.position), asc(scenes.id), asc(sceneMembers.characterId));
    const locked = introductionLocked(party.startedAt);
    const openScenes = new Set(sceneList.filter(scene => scene.openedAt).map(scene => scene.id));
    const orders = new Map(people.map(person => [person.id, memoryOrder(person,
      entries.filter(entry => entry.characterId === person.id),
      members.filter(member => member.characterId === person.id), openScenes, locked)]));
    const entriesWithAccess = entries.map(({ pinBox, ...memory }) => {
      const order = orders.get(memory.characterId)!;
      const base = memory.id === order.baseId;
      return { ...memory, pin: readItemPin(memory.id, pinBox),
        available: base || (!locked && Boolean(memory.playerOpenedAt)), openable: order.ready.has('memory/' + memory.id) };
    });
    const assigned = new Map<string, typeof members>();
    for (const member of members) {
      if (locked || !openScenes.has(member.sceneId) || !member.quality) continue;
      const list = assigned.get(member.characterId) ?? [];
      list.push(member);
      assigned.set(member.characterId, list);
    }
    const serverNow = new Date();
    return { ...party, videoTask, serverNow, introductionLocked: locked, people: people.map(({
      trait1, trait2, baseMemoryId, lastMemoryOpenedAt, ...person
    }) => ({
      ...person, videoReply: answers.get(person.id) ?? null, memoryComplete: !locked && person.memoryComplete,
      nextOpenAt: party.startedAt ? nextMemoryOpenAt(lastMemoryOpenedAt, party.pauseMinutes, serverNow.getTime()) : null,
      baseId: orders.get(person.id)!.baseId ?? null, nextBaseId: orders.get(person.id)!.nextBaseId ?? null,
      qualities: characterQualities({ trait1, trait2 }, assigned.get(person.id) ?? [])
    })), memories: entriesWithAccess, scenes: sceneList,
    members: members.map(member => ({ ...member, available: !locked && openScenes.has(member.sceneId) && Boolean(member.openedAt),
      openable: orders.get(member.characterId)!.ready.has('scene/' + member.sceneId) })) };
  }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
}
