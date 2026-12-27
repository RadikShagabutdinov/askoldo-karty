import { and, asc, eq, sql } from 'drizzle-orm';
import { characters, memories, sceneMembers, type Transaction } from '@server/shared/db';
import { ApiError } from '@server/shared/http';
import { belongsToCharacter, missing, partyWrite } from './party-records';

export async function nextPosition(tx: Transaction, characterId: string) {
  const [row] = await tx.select({
    position: sql<number>`greatest(
      (select max(position) from ${memories} where character_id = ${characterId}),
      (select max(position) from ${sceneMembers} where character_id = ${characterId}), 0) + 1`
  }).from(characters).where(eq(characters.id, characterId));
  if (!row) missing();
  return row.position;
}

export function saveMemoryOrder(partyId: string, characterId: string, run: number, previous: string[], next: string[]) {
  return partyWrite(partyId, run, async tx => {
    const [person] = await tx.select({ id: characters.id }).from(characters).where(belongsToCharacter(partyId, characterId));
    if (!person) missing();
    const entries = await tx.select({ id: memories.id, position: memories.position }).from(memories)
      .where(eq(memories.characterId, characterId));
    const members = await tx.select({ id: sceneMembers.sceneId, position: sceneMembers.position }).from(sceneMembers)
      .where(eq(sceneMembers.characterId, characterId));
    const rows = [
      ...entries.map(row => ({ ...row, key: 'memory/' + row.id, scene: false })),
      ...members.map(row => ({ ...row, key: 'scene/' + row.id, scene: true }))
    ].sort((a, b) => a.position - b.position);
    const matches = (keys: string[]) => keys.length === rows.length && rows.every((row, index) => row.key === keys[index]);
    if (matches(next)) return { entryKeys: next };
    if (!matches(previous)) throw new ApiError(409, 'Список или порядок воспоминаний изменился. Обновите карточку персонажа.');
    const byKey = new Map(rows.map(row => [row.key, row]));
    for (const [index, key] of next.entries()) {
      const row = byKey.get(key)!;
      const position = index + 1;
      if (row.position === position) continue;
      if (row.scene) {
        await tx.update(sceneMembers).set({ position }).where(and(eq(sceneMembers.characterId, characterId), eq(sceneMembers.sceneId, row.id)));
      } else {
        await tx.update(memories).set({ position }).where(eq(memories.id, row.id));
      }
    }
    return { entryKeys: next };
  });
}

export async function reorderSceneSlots(tx: Transaction, partyId: string, next: string[]) {
  const members = await tx.select({ characterId: sceneMembers.characterId, sceneId: sceneMembers.sceneId, position: sceneMembers.position })
    .from(sceneMembers).where(eq(sceneMembers.partyId, partyId)).orderBy(asc(sceneMembers.position));
  const rank = new Map(next.map((id, index) => [id, index]));
  const groups = new Map<string, typeof members>();
  for (const member of members) {
    const group = groups.get(member.characterId) ?? [];
    group.push(member);
    groups.set(member.characterId, group);
  }
  for (const group of groups.values()) {
    const ordered = [...group].sort((a, b) => rank.get(a.sceneId)! - rank.get(b.sceneId)!);
    for (const [index, member] of ordered.entries()) {
      const position = group[index].position;
      if (member.position === position) continue;
      await tx.update(sceneMembers).set({ position }).where(and(eq(sceneMembers.characterId, member.characterId),
        eq(sceneMembers.sceneId, member.sceneId)));
    }
  }
}
