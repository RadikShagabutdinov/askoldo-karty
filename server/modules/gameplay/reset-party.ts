import { eq, inArray, sql } from 'drizzle-orm';
import { characters, db, memories, parties, sceneMembers, scenes, videoReplies, videoTasks } from '@server/shared/db';
import { ApiError } from '@server/shared/http';
import { lockParty } from '@server/modules/party-preparation';
import { requireRun } from '@server/shared/http/party-run';

export function resetParty(partyId: string, run: number) {
  return db.transaction(async tx => {
    const party = await lockParty(tx, partyId);
    // A retry acknowledges the previous reset, even if the new run has started.
    if (party.run === run + 1) return { run: party.run };
    requireRun(party.run, run);
    if (!party.startedAt) throw new ApiError(409, 'Партия уже ожидает старта.');

    const people = tx.select({ id: characters.id }).from(characters).where(eq(characters.partyId, partyId));
    await tx.update(characters).set({ completionMessageRead: false, lastMemoryOpenedAt: null, baseMemoryId: null, baseFixed: false,
      associationUrl1: null, associationUrl2: null, associationVersion: 1 })
      .where(eq(characters.partyId, partyId));
    await tx.update(memories).set({ openedAt: null, playerOpenedAt: null, viewedAt: null, pinAttempts: 0, pinWindowStart: null })
      .where(inArray(memories.characterId, people));
    await tx.update(scenes).set({ openedAt: null }).where(eq(scenes.partyId, partyId));
    await tx.update(sceneMembers).set({ openedAt: null, viewedAt: null, quality: '' }).where(eq(sceneMembers.partyId, partyId));
    await tx.delete(videoReplies).where(eq(videoReplies.partyId, partyId));
    await tx.update(videoTasks).set({ locked: false, sceneId: null, manual: false }).where(eq(videoTasks.partyId, partyId));
    await tx.update(parties).set({ startedAt: null, run: run + 1, pauseMinutes: sql`default` }).where(eq(parties.id, partyId));
    return { run: run + 1 };
  });
}
