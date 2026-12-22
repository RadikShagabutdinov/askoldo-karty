import { and, eq } from 'drizzle-orm';
import { db, sceneMembers, scenes } from '@server/shared/db';
import { ApiError } from '@server/shared/http';
import { requireRun } from '@server/shared/http/party-run';
import { conflict, lockParty, missing } from '@server/modules/party-preparation';

type QualityUpdate = { run: number; version: number; sceneVersion: number; quality: string };

export function saveQuality(partyId: string, sceneId: string, characterId: string, update: QualityUpdate) {
  return db.transaction(async tx => {
    const party = await lockParty(tx, partyId);
    requireRun(party.run, update.run);
    if (!party.startedAt) throw new ApiError(409, 'Партия ещё не началась.');
    const [scene] = await tx.select().from(scenes)
      .where(and(eq(scenes.partyId, partyId), eq(scenes.id, sceneId)));
    if (!scene) missing();
    if (!scene.openedAt) throw new ApiError(409, 'Сначала откройте сцену.');
    if (scene.version !== update.sceneVersion) conflict();

    const scope = and(eq(sceneMembers.partyId, partyId), eq(sceneMembers.sceneId, sceneId),
      eq(sceneMembers.characterId, characterId));
    const [member] = await tx.select().from(sceneMembers).where(scope);
    if (!member) missing();
    if (member.quality === update.quality && (member.version === update.version || member.version === update.version + 1)) {
      return { quality: member.quality, version: member.version };
    }
    if (member.version !== update.version) conflict();
    const [saved] = await tx.update(sceneMembers).set({ quality: update.quality, version: member.version + 1 })
      .where(scope).returning({ quality: sceneMembers.quality, version: sceneMembers.version });
    return saved;
  });
}
