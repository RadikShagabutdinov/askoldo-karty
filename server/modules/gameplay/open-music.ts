import { and, eq, sql } from 'drizzle-orm';
import { characters, db, memories } from '@server/shared/db';
import { ApiError } from '@server/shared/http';
import { requireRun } from '@server/shared/http/party-run';
import { conflict, lockParty, missing } from '@server/modules/party-preparation';

export function openMusic(partyId: string, id: string, run: number, version: number) {
  return db.transaction(async tx => {
    const party = await lockParty(tx, partyId);
    requireRun(party.run, run);
    if (!party.startedAt) throw new ApiError(409, 'Дождитесь начала партии.');
    const [song] = await tx.select({ openedAt: memories.openedAt, version: memories.version }).from(memories)
      .innerJoin(characters, eq(characters.id, memories.characterId))
      .where(and(eq(characters.partyId, partyId), eq(memories.id, id), eq(memories.kind, 'music')));
    if (!song) missing();
    if (song.version !== version) conflict();
    if (song.openedAt) return { openedAt: song.openedAt };
    const [opened] = await tx.update(memories).set({ openedAt: sql`clock_timestamp()` })
      .where(eq(memories.id, id)).returning({ openedAt: memories.openedAt });
    return opened;
  });
}
