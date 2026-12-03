import { and, eq, sql } from 'drizzle-orm';
import { characters, db, memories } from '../../shared/db';
import { ApiError } from '../../shared/http';
import { requireRun } from './party-run';
import { lockParty, missing } from '../party-preparation';

export function openMusic(partyId: string, id: string, run: number) {
  return db.transaction(async tx => {
    const party = await lockParty(tx, partyId);
    requireRun(party.run, run);
    if (!party.startedAt) throw new ApiError(409, 'Дождитесь начала партии.');
    const [song] = await tx.select({ openedAt: memories.openedAt }).from(memories)
      .innerJoin(characters, eq(characters.id, memories.characterId))
      .where(and(eq(characters.partyId, partyId), eq(memories.id, id), eq(memories.kind, 'music')));
    if (!song) missing();
    if (song.openedAt) return song;
    const [opened] = await tx.update(memories).set({ openedAt: sql`clock_timestamp()` })
      .where(eq(memories.id, id)).returning({ openedAt: memories.openedAt });
    return opened;
  });
}
