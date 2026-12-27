import { eq } from 'drizzle-orm';
import { characters, type Transaction } from '@server/shared/db';
import { introductionLocked, nextMemoryOpenAt, openingTimes } from '@server/shared/db/memory-access';
import { ApiError } from '@server/shared/http';

export async function lockPlayerOpening(tx: Transaction, characterId: string) {
  const [person] = await tx.select(openingTimes)
    .from(characters).where(eq(characters.id, characterId)).for('update');
  if (!person) throw new ApiError(401, 'Войдите в партию.');
  return person;
}

export function requireOpeningAvailable(person: { startedAt: Date | null; openingWaitMessage: string },
  times: Parameters<typeof nextMemoryOpenAt>[0] | null) {
  if (introductionLocked(person.startedAt)) throw new ApiError(409, person.openingWaitMessage, undefined, 'memory_wait');
  const now = new Date();
  const next = times && nextMemoryOpenAt(times, now.getTime());
  if (next) throw new ApiError(409, person.openingWaitMessage,
    Math.ceil((next.getTime() - now.getTime()) / 1000), 'memory_wait');
  return now;
}

export function requireTurn(access: { locked: boolean; ready: Set<string> }, key: string, waitMessage: string) {
  if (access.locked) throw new ApiError(409, waitMessage, undefined, 'memory_wait');
  if (!access.ready.has(key)) throw new ApiError(409, 'Воспоминание ждёт своей очереди.');
}

export async function recordPlayerOpening(tx: Transaction, characterId: string, openedAt: Date) {
  await tx.update(characters).set({ lastMemoryOpenedAt: openedAt, pauseEndsAt: null }).where(eq(characters.id, characterId));
}
