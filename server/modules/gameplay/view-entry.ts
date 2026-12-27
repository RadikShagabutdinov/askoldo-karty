import { and, eq, sql } from 'drizzle-orm';
import { characters, db, memories, sceneMembers, scenes } from '@server/shared/db';
import { memoryAccess } from '@server/shared/db/memory-access';
import { ApiError } from '@server/shared/http';
import { requireRun } from '@server/shared/http/party-run';
import { playerCharacterQuery } from '@server/modules/auth';
import { lockParty, missing } from '@server/modules/party-preparation';
import { lockPlayerOpening, recordPlayerOpening } from './player-opening';

export function viewEntry(partyId: string, token: string, id: string,
  kind: 'free' | 'item' | 'music' | 'scene' | 'confirmation', run: number, version: number) {
  return db.transaction(async tx => {
    await lockParty(tx, partyId, 'share');
    const [person] = await playerCharacterQuery(tx, token, partyId);
    if (!person) throw new ApiError(401, 'Войдите в партию.');
    requireRun(person.run, run);
    const { lastMemoryOpenedAt } = await lockPlayerOpening(tx, person.id);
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
    const [memory] = await tx.select({ available: access.memoryAvailable, version: memories.version,
      viewedAt: memories.viewedAt }).from(memories).where(scope);
    if (!memory) missing();
    if (!memory.available || memory.version !== version) {
      throw new ApiError(409, 'Воспоминание изменилось или закрыто.');
    }
    const firstBaseView = access.baseId === id && !memory.viewedAt;
    if (firstBaseView) {
      await tx.update(characters).set({ baseMemoryId: id, baseFixed: true }).where(eq(characters.id, person.id));
    }
    const [viewed] = await tx.update(memories).set({ viewedAt: sql`coalesce(${memories.viewedAt}, clock_timestamp())`,
      ...(firstBaseView && { playerOpenedAt: sql`coalesce(${memories.playerOpenedAt}, clock_timestamp())` }) }).where(scope)
      .returning({ viewedAt: memories.viewedAt });
    if (firstBaseView && !lastMemoryOpenedAt) {
      await recordPlayerOpening(tx, person.id, viewed.viewedAt!);
    }
  });
}
