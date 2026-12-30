import { and, eq, sql } from 'drizzle-orm';
import { db, sceneMembers, scenes } from '@server/shared/db';
import { ApiError } from '@server/shared/http';
import { requireRun } from '@server/shared/http/party-run';
import { lockParty, missing } from '@server/modules/party-preparation';
import { onVideoSceneChange } from './video-task';

export function setSceneOpen(partyId: string, sceneId: string, run: number, version: number, open: boolean) {
  return db.transaction(async tx => {
    const party = await lockParty(tx, partyId);
    requireRun(party.run, run);
    const scope = and(eq(scenes.partyId, partyId), eq(scenes.id, sceneId));
    const [scene] = await tx.select({ openedAt: scenes.openedAt, version: scenes.version }).from(scenes).where(scope);
    if (!scene) missing();
    if (!party.startedAt) throw new ApiError(409, 'Партия ещё не началась.');
    const alreadyInState = Boolean(scene.openedAt) === open;
    if (alreadyInState && (scene.version === version || scene.version === version + 1)) {
      return { openedAt: scene.openedAt };
    }
    if (scene.version !== version) throw new ApiError(409, 'Состояние сцены изменилось. Подтвердите действие заново.');

    const [updated] = await tx.update(scenes).set({ openedAt: open ? sql`clock_timestamp()` : null, version: version + 1 })
      .where(scope).returning({ openedAt: scenes.openedAt });
    await onVideoSceneChange(tx, partyId, sceneId, open);
    if (!open) {
      await tx.update(sceneMembers).set({ openedAt: null, viewedAt: null })
        .where(and(eq(sceneMembers.partyId, partyId), eq(sceneMembers.sceneId, sceneId)));
    }
    return updated;
  });
}
