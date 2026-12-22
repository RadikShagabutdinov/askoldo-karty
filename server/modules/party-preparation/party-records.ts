import { and, eq } from 'drizzle-orm';
import { characters, db, parties, type Transaction } from '@server/shared/db';
import { FileChanges } from '@server/shared/media';
import { ApiError } from '@server/shared/http';
import { requireRun } from '@server/shared/http/party-run';

export function missing(): never { throw new ApiError(404, 'Запись не найдена в этой партии.'); }
export function conflict(): never {
  throw new ApiError(409, 'Запись уже сохранена или изменилась. Откройте её заново, чтобы увидеть сохранённый вариант.');
}

export async function lockParty(tx: Transaction, id: string, mode: 'update' | 'share' = 'update') {
  const [party] = await tx.select().from(parties).where(eq(parties.id, id)).for(mode);
  return party ?? missing();
}

export function partyWrite<T>(partyId: string, run: number, save: (tx: Transaction, party: typeof parties.$inferSelect) => Promise<T>) {
  return db.transaction(async tx => {
    const party = await lockParty(tx, partyId);
    requireRun(party.run, run);
    return save(tx, party);
  });
}

export function belongsToCharacter(partyId: string, id: string) {
  return and(eq(characters.partyId, partyId), eq(characters.id, id));
}

export async function partyMediaWrite<T>(partyId: string, run: number, save: (tx: Transaction, files: FileChanges, party: typeof parties.$inferSelect) => Promise<T>) {
  const files = new FileChanges();
  // If the connection drops during COMMIT, keep both generations until its outcome is known.
  let awaitingCommit = false;
  try {
    const result = await partyWrite(partyId, run, async (tx, party) => {
      const saved = await save(tx, files, party);
      awaitingCommit = true;
      return saved;
    });
    await files.finish(true);
    return result;
  } catch (error) {
    if (!awaitingCommit) await files.finish(false);
    throw error;
  }
}
