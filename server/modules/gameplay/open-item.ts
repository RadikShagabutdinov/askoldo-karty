import { and, eq, sql } from 'drizzle-orm';
import { verifyCode } from '@server/shared/codes';
import { db, memories } from '@server/shared/db';
import { introductionLocked, introductionMessage } from '@server/shared/db/memory-access';
import { requireRun } from '@server/shared/http/party-run';
import { playerCharacterQuery } from '@server/modules/auth';
import { lockParty } from '@server/modules/party-preparation';

const pinWindowMs = 60_000;
const pinAttemptLimit = 5;

export function openItem(partyId: string, token: string, memoryId: string, pin: string, run: number) {
  return db.transaction(async tx => {
    await lockParty(tx, partyId, 'share');
    const [person] = await playerCharacterQuery(tx, token, partyId);
    if (!person) return { status: 401, error: 'Войдите в партию.' } as const;
    requireRun(person.run, run);
    if (introductionLocked(person.startedAt)) return { status: 409, error: introductionMessage } as const;

    const [memory] = await tx.select({
      body: memories.body, pinHash: memories.pinHash, openedAt: memories.openedAt,
      pinAttempts: memories.pinAttempts, pinWindowStart: memories.pinWindowStart
    }).from(memories).where(and(eq(memories.id, memoryId), eq(memories.characterId, person.id),
      eq(memories.kind, 'item'))).for('update');
    if (!memory?.pinHash) return { status: 404, error: 'Ячейка не найдена.' } as const;

    const now = new Date();
    const windowEnd = (memory.pinWindowStart?.getTime() ?? 0) + pinWindowMs;
    const inWindow = now.getTime() < windowEnd;
    if (inWindow && memory.pinAttempts >= pinAttemptLimit) {
      return { status: 429, error: 'Слишком много попыток. Попробуйте через минуту.',
        retryAfter: Math.ceil((windowEnd - now.getTime()) / 1000) } as const;
    }
    if (!await verifyCode(pin, memory.pinHash)) {
      await tx.update(memories).set({
        pinAttempts: inWindow ? memory.pinAttempts + 1 : 1,
        pinWindowStart: inWindow ? memory.pinWindowStart : now
      }).where(eq(memories.id, memoryId));
      return { status: 422, error: 'Неверный PIN. Проверьте цифры на наклейке.' } as const;
    }
    if (memory.openedAt) return { status: 200, entry: { body: memory.body, openedAt: memory.openedAt } } as const;

    const [opened] = await tx.update(memories).set({
      openedAt: sql`clock_timestamp()`, pinAttempts: 0, pinWindowStart: null
    }).where(eq(memories.id, memoryId)).returning({ body: memories.body, openedAt: memories.openedAt });
    return { status: 200, entry: opened } as const;
  });
}
