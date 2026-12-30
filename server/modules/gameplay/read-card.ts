import { and, asc, eq, sql } from 'drizzle-orm';
import { db, memories, sceneMembers, scenes } from '@server/shared/db';
import { memoryAccess, nextMemoryOpenAt } from '@server/shared/db/memory-access';
import { playerCharacterQuery } from '@server/modules/auth';
import { characterQualities } from '@server/modules/party-preparation';
import { playerVideoTask } from './video-task';
import { musicAssociations } from './music-associations';

export function readCard(partyId: string, token: string) {
  return db.transaction(async tx => {
    const [person] = await playerCharacterQuery(tx, token, partyId);
    if (!person) return null;
    const { locked, baseId, memoryAvailable, sceneAvailable, ready, queued } = await memoryAccess(tx, person);
    if (!person.startedAt && !baseId) return { status: 'waiting' };
    const entries = await tx.select({
      id: memories.id, kind: memories.kind, position: memories.position,
      name: sql<string>`case
        when ${memories.kind} = 'item' and ${locked} then ''
        when ${memories.kind} = 'music' and ${locked} then 'Музыка · ' || ${memories.traitSlot}
        else ${memories.name} end`,
      hint: sql<string>`case when ${locked} and not (${memoryAvailable}) then '' else ${memories.hint} end`,
      confirmationPrompt: sql<string | null>`case when not ${locked} and
        (${memories.kind} = 'confirmation' or (${memories.kind} = 'music' and ${memories.openedAt} is not null))
        then ${memories.confirmationPrompt} end`,
      itemNumber: memories.itemNumber,
      image: sql<string | null>`case when ${memoryAvailable} then ${memories.imageFile} end`,
      viewedAt: memories.viewedAt,
      viewVersion: memories.version,
      body: sql<string | null>`case when ${memoryAvailable} then ${memories.body} end`
    }).from(memories).where(eq(memories.characterId, person.id))
      .orderBy(asc(memories.position));
    const assigned = await tx.select({
      id: scenes.id, position: sceneMembers.position, name: scenes.name, hint: sql<string>`case when ${locked} then '' else ${sceneMembers.hint} end`,
      quality: sql<string | null>`case when ${sceneAvailable} then ${sceneMembers.quality} end`,
      confirmationPrompt: sql<string | null>`null::text`,
      image: sql<string | null>`case when ${sceneAvailable} then ${sceneMembers.imageFile} end`,
      viewedAt: sceneMembers.viewedAt,
      viewVersion: scenes.version,
      body: sql<string | null>`case when ${sceneAvailable} then ${sceneMembers.body} end`
    }).from(sceneMembers)
      .innerJoin(scenes, and(eq(scenes.id, sceneMembers.sceneId), eq(scenes.partyId, sceneMembers.partyId)))
      .where(and(eq(sceneMembers.characterId, person.id), eq(sceneMembers.partyId, partyId)))
      .orderBy(asc(scenes.position), asc(scenes.id));
    const serverNow = new Date();
    return {
      status: locked ? 'intro' : 'started', run: person.run, number: person.number,
      videoTask: await playerVideoTask(tx, partyId, person.run, person.id),
      openingWaitMessage: person.openingWaitMessage,
      nextOpenAt: nextMemoryOpenAt(person.lastMemoryOpenedAt, person.pauseMinutes, serverNow.getTime()), serverNow,
      completionNotice: !locked && person.memoryComplete ? { message: person.completionMessage, read: person.completionMessageRead } : null,
      qualities: characterQualities(person, assigned.map(({ id, quality }) => ({ sceneId: id, quality }))),
      entries: [
        ...entries,
        ...assigned.map(({ quality, ...entry }) => ({ ...entry, kind: 'scene' as const, itemNumber: null }))
      ].sort((a, b) => a.position - b.position).map(({ body, image, viewVersion, viewedAt, confirmationPrompt, position, ...entry }) => {
        if (body !== null) return { ...entry, openable: false, viewedAt, body, viewVersion, ...(image && { image }),
          ...(entry.kind === 'free' && entry.id === baseId && { musicAssociations: musicAssociations(person) }) };
        const key = (entry.kind === 'scene' ? 'scene/' : 'memory/') + entry.id;
        const openable = ready.has(key);
        return { ...entry, viewedAt: null, openable, ...(queued.has(key) && { queued: true }),
          ...(openable && { openVersion: viewVersion, ...(confirmationPrompt && { confirmationPrompt }) }) };
      })
    };
  }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
}
