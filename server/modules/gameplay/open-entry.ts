import { and, eq } from 'drizzle-orm';
import { db, memories, sceneMembers, scenes } from '@server/shared/db';
import { ApiError } from '@server/shared/http';
import { requireRun } from '@server/shared/http/party-run';
import { playerCharacterQuery } from '@server/modules/auth';
import { lockParty, missing } from '@server/modules/party-preparation';
import { lockPlayerOpening, recordPlayerOpening, requireOpeningAvailable, requireTurn } from './player-opening';
import { memoryAccess } from '@server/shared/db/memory-access';

export function openEntry(partyId: string, token: string, id: string,
  kind: 'free' | 'music' | 'scene' | 'confirmation', run: number, version: number, confirmed: boolean) {
  return db.transaction(async tx => {
    await lockParty(tx, partyId, 'share');
    const [person] = await playerCharacterQuery(tx, token, partyId);
    if (!person) throw new ApiError(401, 'Войдите в партию.');
    requireRun(person.run, run);
    const lastOpened = await lockPlayerOpening(tx, person.id);
    const access = await memoryAccess(tx, person);

    if (kind === 'scene') {
      const scope = and(eq(sceneMembers.partyId, partyId), eq(sceneMembers.sceneId, id),
        eq(sceneMembers.characterId, person.id));
      const [scene] = await tx.select({ openedAt: scenes.openedAt, grantedAt: sceneMembers.openedAt, version: scenes.version })
        .from(sceneMembers).innerJoin(scenes, and(eq(scenes.id, sceneMembers.sceneId), eq(scenes.partyId, sceneMembers.partyId)))
        .where(scope);
      if (!scene) missing();
      if (!scene.openedAt || scene.version !== version) throw new ApiError(409, 'Воспоминание изменилось или закрыто.');
      if (scene.grantedAt) return;
      requireTurn(access, 'scene/' + id, person.openingWaitMessage);
      const openedAt = requireOpeningAvailable(person, lastOpened);
      await tx.update(sceneMembers).set({ openedAt }).where(scope);
      await recordPlayerOpening(tx, person.id, openedAt);
    } else {
      const scope = and(eq(memories.id, id), eq(memories.characterId, person.id), eq(memories.kind, kind));
      const [memory] = await tx.select({ openedAt: memories.openedAt, grantedAt: memories.playerOpenedAt,
        version: memories.version }).from(memories).where(scope);
      if (!memory) missing();
      if (memory.version !== version || (kind === 'music' && !memory.openedAt)) {
        throw new ApiError(409, 'Воспоминание изменилось или закрыто.');
      }
      if (memory.grantedAt || access.baseId === id) return;
      requireTurn(access, 'memory/' + id, person.openingWaitMessage);
      if ((kind === 'confirmation' || kind === 'music') && !confirmed) {
        throw new ApiError(400, kind === 'music' ? 'Подтвердите, что услышали свою песню.' : 'Подтвердите, что событие произошло.');
      }
      const openedAt = requireOpeningAvailable(person, lastOpened);
      await tx.update(memories).set({ playerOpenedAt: openedAt }).where(scope);
      await recordPlayerOpening(tx, person.id, openedAt);
    }
  });
}
