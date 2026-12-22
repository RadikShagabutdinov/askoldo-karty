import { eq } from 'drizzle-orm';
import { playerCharacterQuery } from '@server/modules/auth';
import { lockParty } from '@server/modules/party-preparation';
import { characters, db, parties } from '@server/shared/db';
import { introductionLocked } from '@server/shared/db/memory-access';
import { ApiError } from '@server/shared/http';
import { requireRun } from '@server/shared/http/party-run';

export function saveCompletionMessage(partyId: string, run: number, message: string) {
  return db.transaction(async tx => {
    const party = await lockParty(tx, partyId);
    requireRun(party.run, run);
    await tx.update(parties).set({ completionMessage: message }).where(eq(parties.id, partyId));
    return { message };
  });
}

export function saveGameMessages(partyId: string, run: number, messages: { openingWaitMessage: string; completionMessage: string }) {
  return db.transaction(async tx => {
    const party = await lockParty(tx, partyId);
    requireRun(party.run, run);
    await tx.update(parties).set(messages).where(eq(parties.id, partyId));
    return messages;
  });
}

export function acknowledgeCompletion(partyId: string, token: string, run: number) {
  return db.transaction(async tx => {
    await lockParty(tx, partyId, 'share');
    const [person] = await playerCharacterQuery(tx, token, partyId);
    if (!person) throw new ApiError(401, 'Войдите в партию.');
    requireRun(person.run, run);
    if (introductionLocked(person.startedAt) || !person.memoryComplete) throw new ApiError(409, 'Память ещё не восстановлена полностью.');
    await tx.update(characters).set({ completionMessageRead: true }).where(eq(characters.id, person.id));
  });
}
