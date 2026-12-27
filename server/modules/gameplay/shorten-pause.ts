import { belongsToCharacter, lockParty, missing } from '@server/modules/party-preparation';
import { characters, db } from '@server/shared/db';
import { nextMemoryOpenAt, openingTimes } from '@server/shared/db/memory-access';
import { ApiError, invalid } from '@server/shared/http';
import { requireRun } from '@server/shared/http/party-run';

export function shortenPause(partyId: string, characterId: string, run: number, expectedNextOpenAt: string, action: unknown) {
  if (action !== 'subtract30' && action !== 'subtract60' && action !== 'clear') invalid('Выберите действие с паузой.');
  const expected = Date.parse(expectedNextOpenAt);
  if (!Number.isFinite(expected)) invalid('Проверьте время окончания паузы.');

  return db.transaction(async tx => {
    const party = await lockParty(tx, partyId, 'share');
    requireRun(party.run, run);
    if (!party.startedAt) throw new ApiError(409, 'Партия ещё не началась.');
    const scope = belongsToCharacter(partyId, characterId);
    const [person] = await tx.select(openingTimes).from(characters).where(scope).for('update');
    if (!person) missing();

    const serverNow = new Date();
    const now = serverNow.getTime();
    const next = nextMemoryOpenAt(person, now);
    if (!next || next.getTime() !== expected) {
      throw new ApiError(409, 'Пауза изменилась или закончилась. Обновите карточку персонажа.');
    }
    const end = action === 'clear' ? now : Math.max(now, expected - (action === 'subtract30' ? 30_000 : 60_000));
    const pauseEndsAt = new Date(end);
    await tx.update(characters).set({ pauseEndsAt }).where(scope);
    return { serverNow, nextOpenAt: end > now ? pauseEndsAt : null };
  });
}
