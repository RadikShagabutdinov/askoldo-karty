import { and, asc, eq, sql } from 'drizzle-orm';
import { db, memories, sceneMembers, scenes } from '@server/shared/db';
import { memoryAvailable, sceneAvailable } from '@server/shared/media/read-image';
import { playerCharacterQuery } from '@server/modules/auth';
import { characterQualities } from '@server/modules/party-preparation';

export function readCard(partyId: string, token: string) {
  return db.transaction(async tx => {
    const [person] = await playerCharacterQuery(tx, token, partyId);
    if (!person) return null;
    if (!person.startedAt) return { status: 'waiting' };
    const entries = await tx.select({
      id: memories.id, kind: memories.kind,
      name: sql<string>`case when ${memories.kind} = 'music' and ${memories.openedAt} is null
        then 'Музыка · ' || ${memories.traitSlot} else ${memories.name} end`, hint: memories.hint, itemNumber: memories.itemNumber,
      image: sql<string | null>`case when ${memoryAvailable} then ${memories.imageFile} end`,
      viewVersion: memories.version,
      body: sql<string | null>`case when ${memoryAvailable} then ${memories.body} end`
    }).from(memories).where(eq(memories.characterId, person.id))
      .orderBy(asc(memories.kind), asc(memories.name), asc(memories.id));
    const assigned = await tx.select({
      id: scenes.id, name: scenes.name, hint: sceneMembers.hint,
      quality: sql<string | null>`case when ${sceneAvailable} then ${sceneMembers.quality} end`,
      image: sql<string | null>`case when ${sceneAvailable} then ${sceneMembers.imageFile} end`,
      viewVersion: scenes.version,
      body: sql<string | null>`case when ${sceneAvailable} then ${sceneMembers.body} end`
    }).from(sceneMembers)
      .innerJoin(scenes, and(eq(scenes.id, sceneMembers.sceneId), eq(scenes.partyId, sceneMembers.partyId)))
      .where(and(eq(sceneMembers.characterId, person.id), eq(sceneMembers.partyId, partyId)))
      .orderBy(asc(scenes.name), asc(scenes.id));
    return {
      status: 'started', run: person.run, number: person.number,
      completionNotice: person.memoryComplete ? { message: person.completionMessage, read: person.completionMessageRead } : null,
      qualities: characterQualities(person, assigned.map(({ id, quality }) => ({ sceneId: id, quality }))),
      entries: [
        ...entries,
        ...assigned.map(({ quality, ...entry }) => ({ ...entry, kind: 'scene' as const, itemNumber: null }))
      ].map(({ body, image, viewVersion, ...entry }) => body === null ? entry : { ...entry, body, viewVersion, ...(image && { image }) })
    };
  }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
}
