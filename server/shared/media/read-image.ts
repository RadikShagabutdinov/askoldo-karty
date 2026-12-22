import { and, eq, isNotNull, or } from 'drizzle-orm';
import { characters, memories, sceneMembers, scenes, type Transaction } from '@server/shared/db';
import { ApiError } from '@server/shared/http';
import { imageResponse } from './index';

export const memoryAvailable = or(eq(memories.kind, 'free'), isNotNull(memories.openedAt));
export const sceneAvailable = isNotNull(scenes.openedAt);

export async function readImage(tx: Transaction, party: string, file: string, playerId?: string) {
  const [memory] = await tx.select({ id: memories.id }).from(memories)
    .innerJoin(characters, eq(characters.id, memories.characterId))
    .where(and(eq(characters.partyId, party), eq(memories.imageFile, file),
      playerId ? and(eq(characters.id, playerId), memoryAvailable) : undefined)).limit(1);
  if (!memory) {
    const [member] = await tx.select({ id: sceneMembers.sceneId }).from(sceneMembers)
      .innerJoin(scenes, eq(scenes.id, sceneMembers.sceneId))
      .where(and(eq(sceneMembers.partyId, party), eq(sceneMembers.imageFile, file),
        playerId ? and(eq(sceneMembers.characterId, playerId), sceneAvailable) : undefined)).limit(1);
    if (!member) throw new ApiError(404, 'Изображение недоступно.');
  }
  return imageResponse(file);
}
