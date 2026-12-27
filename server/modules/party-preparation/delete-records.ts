import { and, eq, inArray, sql } from 'drizzle-orm';
import { revokeCharacterSessions } from '@server/modules/auth';
import { characters, memories, playerAttempts, sceneMembers, scenes, type Transaction } from '@server/shared/db';
import { ApiError } from '@server/shared/http';
import type { FileChanges } from '@server/shared/media';
import { belongsToCharacter, conflict, missing, partyMediaWrite } from './party-records';

type Revision = { run: number; version: number };

function draftMediaWrite(partyId: string, run: number, remove: (tx: Transaction, files: FileChanges) => Promise<void>) {
  return partyMediaWrite(partyId, run, async (tx, files, party) => {
    if (party.startedAt) throw new ApiError(409, 'Удаление доступно только до начала партии или после сброса прогресса.');
    await remove(tx, files);
  });
}

async function removeMemoryFiles(files: FileChanges, memory: { imageFile: string | null; audioFile: string | null }) {
  await files.replace(memory.imageFile, undefined, 'image', true);
  await files.replace(memory.audioFile, undefined, 'audio', true);
}

async function readMemory(tx: Transaction, partyId: string, characterId: string, id: string, version: number) {
  const [entry] = await tx.select({ memory: memories }).from(memories)
    .innerJoin(characters, eq(characters.id, memories.characterId))
    .where(and(belongsToCharacter(partyId, characterId), eq(memories.id, id)));
  if (!entry) missing();
  if (entry.memory.version !== version) conflict();
  return entry.memory;
}

export async function deleteCharacter(partyId: string, id: string, { run, version }: Revision) {
  await draftMediaWrite(partyId, run, async (tx, files) => {
    const scope = belongsToCharacter(partyId, id);
    // Login locks this same row before issuing a session.
    const [person] = await tx.select({ number: characters.number, version: characters.version }).from(characters)
      .where(scope).for('update');
    if (!person) missing();
    if (person.version !== version) conflict();

    const deletedMemories = await tx.delete(memories).where(eq(memories.characterId, id))
      .returning({ imageFile: memories.imageFile, audioFile: memories.audioFile });
    for (const memory of deletedMemories) await removeMemoryFiles(files, memory);

    const deletedMembers = await tx.delete(sceneMembers)
      .where(and(eq(sceneMembers.partyId, partyId), eq(sceneMembers.characterId, id)))
      .returning({ imageFile: sceneMembers.imageFile, sceneId: sceneMembers.sceneId });
    for (const member of deletedMembers) await files.replace(member.imageFile, undefined, 'image', true);
    if (deletedMembers.length) {
      await tx.update(scenes).set({ version: sql`${scenes.version} + 1` })
        .where(and(eq(scenes.partyId, partyId), inArray(scenes.id, deletedMembers.map(member => member.sceneId))));
    }

    await revokeCharacterSessions(tx, id);
    await tx.delete(playerAttempts).where(and(eq(playerAttempts.partyId, partyId), eq(playerAttempts.number, person.number)));
    await tx.delete(characters).where(scope);
  });
  return { id };
}

export async function deleteMemory(partyId: string, characterId: string, id: string, { run, version }: Revision) {
  await draftMediaWrite(partyId, run, async (tx, files) => {
    const memory = await readMemory(tx, partyId, characterId, id, version);
    await removeMemoryFiles(files, memory);
    await tx.update(characters).set({ baseMemoryId: null, baseFixed: false })
      .where(and(eq(characters.id, characterId), eq(characters.baseMemoryId, id)));
    await tx.delete(memories).where(eq(memories.id, id));
  });
  return { id };
}

export async function deleteMemoryAudio(partyId: string, characterId: string, id: string, { run, version }: Revision) {
  await draftMediaWrite(partyId, run, async (tx, files) => {
    const memory = await readMemory(tx, partyId, characterId, id, version);
    if (memory.kind !== 'music') throw new ApiError(409, 'Аудиофайл относится только к музыкальному воспоминанию.');
    if (!memory.audioFile) missing();
    if (!memory.trackUrl?.trim()) throw new ApiError(409, 'Сначала сохраните ссылку на песню.');
    await files.replace(memory.audioFile, undefined, 'audio', true);
    await tx.update(memories).set({ audioFile: null, version: version + 1 }).where(eq(memories.id, id));
  });
  return { id };
}

export async function deleteScene(partyId: string, id: string, { run, version }: Revision) {
  await draftMediaWrite(partyId, run, async (tx, files) => {
    const scope = and(eq(scenes.partyId, partyId), eq(scenes.id, id));
    const [scene] = await tx.select({ version: scenes.version }).from(scenes).where(scope);
    if (!scene) missing();
    if (scene.version !== version) conflict();

    const deletedMembers = await tx.delete(sceneMembers)
      .where(and(eq(sceneMembers.partyId, partyId), eq(sceneMembers.sceneId, id)))
      .returning({ imageFile: sceneMembers.imageFile });
    for (const member of deletedMembers) await files.replace(member.imageFile, undefined, 'image', true);
    await tx.delete(scenes).where(scope);
  });
  return { id };
}
