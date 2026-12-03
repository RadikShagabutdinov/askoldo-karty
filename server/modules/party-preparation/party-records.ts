import { and, eq } from 'drizzle-orm';
import { characters, db, parties, type Transaction } from '../../shared/db';
import { ApiError } from '../../shared/http';

export function missing(): never { throw new ApiError(404, 'Запись не найдена в этой партии.'); }
export function conflict(): never {
  throw new ApiError(409, 'Запись уже сохранена или изменилась. Откройте её заново, чтобы увидеть сохранённый вариант.');
}

export async function lockParty(tx: Transaction, id: string) {
  const [party] = await tx.select().from(parties).where(eq(parties.id, id)).for('update');
  return party ?? missing();
}

export function draftWrite<T>(partyId: string, save: (tx: Transaction) => Promise<T>) {
  return db.transaction(async tx => {
    const party = await lockParty(tx, partyId);
    if (party.startedAt) throw new ApiError(409, 'Партия уже началась. Откройте экран проведения.');
    return save(tx);
  });
}

export function belongsToCharacter(partyId: string, id: string) {
  return and(eq(characters.partyId, partyId), eq(characters.id, id));
}
