import { and, eq, sql } from 'drizzle-orm';
import { db, scenes } from '../../shared/db';
import { ApiError } from '../../shared/http';
import { lockParty, missing } from '../party-preparation';

export function openScene(partyId: string, sceneId: string) {
  return db.transaction(async tx => {
    const party = await lockParty(tx, partyId);
    const scope = and(eq(scenes.partyId, partyId), eq(scenes.id, sceneId));
    const [scene] = await tx.select({ openedAt: scenes.openedAt }).from(scenes).where(scope);
    if (!scene) missing();
    if (!party.startedAt) throw new ApiError(409, 'Партия ещё не началась.');
    if (scene.openedAt) return scene;

    const [opened] = await tx.update(scenes).set({ openedAt: sql`clock_timestamp()` })
      .where(scope).returning({ openedAt: scenes.openedAt });
    return opened;
  });
}
