import { and, eq } from 'drizzle-orm';
import { characters, memories, sceneMembers, scenes, type Transaction } from '@server/shared/db';
import { ApiError } from '@server/shared/http';
import { memoryAccess } from '@server/shared/db/memory-access';
import { imageResponse } from './index';

export async function readImage(tx: Transaction, party: string, file: string, player?: { id: string; startedAt: Date | null }) {
  const access = player && await memoryAccess(tx, player);
  const [memory] = await tx.select({ id: memories.id }).from(memories)
    .innerJoin(characters, eq(characters.id, memories.characterId))
    .where(and(eq(characters.partyId, party), eq(memories.imageFile, file),
      player && access ? and(eq(characters.id, player.id), access.memoryAvailable) : undefined)).limit(1);
  if (!memory) {
    const [member] = await tx.select({ id: sceneMembers.sceneId }).from(sceneMembers)
      .innerJoin(scenes, eq(scenes.id, sceneMembers.sceneId))
      .where(and(eq(sceneMembers.partyId, party), eq(sceneMembers.imageFile, file),
        player && access ? and(eq(sceneMembers.characterId, player.id), access.sceneAvailable) : undefined)).limit(1);
    if (!member) throw new ApiError(404, 'Изображение недоступно.');
  }
  return imageResponse(file);
}
