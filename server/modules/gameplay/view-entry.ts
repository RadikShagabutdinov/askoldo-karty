import { and, eq, sql } from 'drizzle-orm';
import { db, memories, sceneMembers, scenes } from '@server/shared/db';
import { memoryAccess } from '@server/shared/db/memory-access';
import { ApiError } from '@server/shared/http';
import { requireRun } from '@server/shared/http/party-run';
import { playerCharacterQuery } from '@server/modules/auth';
import { lockParty, missing } from '@server/modules/party-preparation';

export function viewEntry(partyId: string, token: string, id: string,
  kind: 'free' | 'item' | 'music' | 'scene', run: number, version: number) {
  return db.transaction(async tx => {
    await lockParty(tx, partyId, 'share');
    const [person] = await playerCharacterQuery(tx, token, partyId);
    if (!person) throw new ApiError(401, 'Войдите в партию.');
    requireRun(person.run, run);
    const access = await memoryAccess(tx, person);

    if (kind === 'scene') {
      const scope = and(eq(sceneMembers.partyId, partyId), eq(sceneMembers.sceneId, id),
        eq(sceneMembers.characterId, person.id));
      const [scene] = await tx.select({ available: access.sceneAvailable, version: scenes.version })
        .from(sceneMembers).innerJoin(scenes, and(eq(scenes.id, sceneMembers.sceneId), eq(scenes.partyId, sceneMembers.partyId)))
        .where(scope);
      if (!scene) missing();
      if (!scene.available || scene.version !== version) throw new ApiError(409, 'Воспоминание изменилось или закрыто.');
      await tx.update(sceneMembers).set({ viewedAt: sql`coalesce(${sceneMembers.viewedAt}, clock_timestamp())` }).where(scope);
      return;
    }

    const scope = and(eq(memories.id, id), eq(memories.characterId, person.id), eq(memories.kind, kind));
    const [memory] = await tx.select({ available: access.memoryAvailable, version: memories.version }).from(memories).where(scope);
    if (!memory) missing();
    if (!memory.available || memory.version !== version) {
      throw new ApiError(409, 'Воспоминание изменилось или закрыто.');
    }
    await tx.update(memories).set({ viewedAt: sql`coalesce(${memories.viewedAt}, clock_timestamp())` }).where(scope);
  });
}
