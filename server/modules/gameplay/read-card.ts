import { and, asc, eq, sql } from 'drizzle-orm';
import { db, memories, sceneMembers, scenes } from '../../shared/db';
import { playerCharacterQuery } from '../auth';

export function readCard(partyId: string, token: string) {
  return db.transaction(async tx => {
    const [person] = await playerCharacterQuery(tx, token, partyId);
    if (!person) return null;
    if (!person.startedAt) return { status: 'waiting' };
    const entries = await tx.select({
      id: memories.id, kind: memories.kind, name: memories.name, hint: memories.hint, itemNumber: memories.itemNumber,
      body: sql<string | null>`case when ${memories.kind} = 'free' or ${memories.openedAt} is not null then ${memories.body} end`
    }).from(memories).where(eq(memories.characterId, person.id))
      .orderBy(asc(memories.kind), asc(memories.name), asc(memories.id));
    const assigned = await tx.select({
      id: scenes.id, name: scenes.name, hint: sceneMembers.hint,
      body: sql<string | null>`case when ${scenes.openedAt} is not null then ${sceneMembers.body} end`
    }).from(sceneMembers)
      .innerJoin(scenes, and(eq(scenes.id, sceneMembers.sceneId), eq(scenes.partyId, sceneMembers.partyId)))
      .where(and(eq(sceneMembers.characterId, person.id), eq(sceneMembers.partyId, partyId)))
      .orderBy(asc(scenes.name), asc(scenes.id));
    return {
      status: 'started', number: person.number, trait1: person.trait1, trait2: person.trait2,
      entries: [
        ...entries,
        ...assigned.map(entry => ({ ...entry, kind: 'scene' as const, itemNumber: null }))
      ].map(({ body, ...entry }) => body === null ? entry : { ...entry, body })
    };
  }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
}
