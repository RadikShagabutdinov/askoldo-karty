import { and, eq } from 'drizzle-orm';
import { characters, db, memories, sceneMembers } from '../../shared/db';
import { ApiError } from '../../shared/http';
import { belongsToCharacter, conflict, lockParty, missing } from '../party-preparation';
import { requireRun } from './party-run';

type EntryUpdate = { run: number; kind: 'memory' | 'scene'; version: number; hint: string; body: string };

export function editEntry(partyId: string, characterId: string, entryId: string, { kind, version, run, ...values }: EntryUpdate) {
  return db.transaction(async tx => {
    const party = await lockParty(tx, partyId);
    requireRun(party.run, run);
    if (!party.startedAt) throw new ApiError(409, 'Партия ещё не началась.');
    const [person] = await tx.select({ id: characters.id }).from(characters)
      .where(belongsToCharacter(partyId, characterId));
    if (!person) missing();
    const table = kind === 'memory' ? memories : sceneMembers;
    const scope = kind === 'memory'
      ? and(eq(memories.id, entryId), eq(memories.characterId, characterId))
      : and(eq(sceneMembers.partyId, partyId), eq(sceneMembers.sceneId, entryId), eq(sceneMembers.characterId, characterId));
    const [previous] = await tx.select({ hint: table.hint, body: table.body, version: table.version }).from(table).where(scope);
    if (!previous) missing();
    const sameText = previous.hint === values.hint && previous.body === values.body;
    if (sameText && (previous.version === version || previous.version === version + 1)) {
      return { version: previous.version };
    }
    if (previous.version !== version) conflict();
    const [saved] = await tx.update(table).set({ ...values, version: version + 1 }).where(scope)
      .returning({ version: table.version });
    return saved;
  });
}
