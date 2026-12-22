import { and, eq } from 'drizzle-orm';
import { characters, db, memories, sceneMembers, scenes } from '@server/shared/db';
import { ApiError } from '@server/shared/http';
import { belongsToCharacter, conflict, lockParty, missing } from '@server/modules/party-preparation';
import { requireRun } from '@server/shared/http/party-run';

type EntryUpdate = { run: number; kind: 'memory' | 'scene'; version: number; sceneVersion?: number; hint: string; body: string };

export function editEntry(partyId: string, characterId: string, entryId: string, { kind, version, sceneVersion, run, ...values }: EntryUpdate) {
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
    const sceneScope = and(eq(scenes.partyId, partyId), eq(scenes.id, entryId));
    const [scene] = kind === 'scene' ? await tx.select({ version: scenes.version }).from(scenes).where(sceneScope) : [];
    const sameScene = kind === 'memory' || scene?.version === sceneVersion;
    const sameText = previous.hint === values.hint && previous.body === values.body;
    const repeatedEdit = previous.version === version + 1 &&
      (kind === 'memory' || (sceneVersion !== undefined && scene?.version === sceneVersion + 1));
    if (sameText && ((previous.version === version && sameScene) || repeatedEdit)) {
      return { version: previous.version };
    }
    if (previous.version !== version || !sameScene) conflict();
    const [saved] = await tx.update(table).set({ ...values, version: version + 1 }).where(scope)
      .returning({ version: table.version });
    if (scene) await tx.update(scenes).set({ version: scene.version + 1 }).where(sceneScope);
    return saved;
  });
}
