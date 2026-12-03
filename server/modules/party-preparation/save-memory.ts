import { and, eq } from 'drizzle-orm';
import { hashCode } from '../../shared/codes';
import { characters, memories } from '../../shared/db';
import { invalid } from '../../shared/http';
import { belongsToCharacter, conflict, draftWrite, missing } from './party-records';

type MemoryUpdate = {
  id: string; version: number; kind: 'free' | 'item'; name: string; hint: string; body: string;
  itemNumber: string | null; pin: string;
};

export async function saveMemory(partyId: string, characterId: string, { id, version, pin, ...values }: MemoryUpdate) {
  const { kind } = values;
  const hash = kind === 'item' && pin ? await hashCode(pin) : null;
  await draftWrite(partyId, async tx => {
    const [person] = await tx.select({ id: characters.id }).from(characters)
      .where(belongsToCharacter(partyId, characterId));
    if (!person) missing();
    if (version === 0) {
      if (kind === 'item' && !hash) invalid('Введите PIN с наклейки.');
      const saved = await tx.insert(memories).values({ id, characterId, ...values, pinHash: hash })
        .onConflictDoNothing({ target: memories.id }).returning({ id: memories.id });
      if (!saved.length) conflict();
    } else {
      const sameEntry = and(eq(memories.id, id), eq(memories.characterId, characterId), eq(memories.version, version));
      const [previous] = await tx.select({ kind: memories.kind }).from(memories).where(sameEntry);
      if (!previous) conflict();
      if (kind === 'item' && previous.kind !== 'item' && !hash) invalid('Введите PIN с наклейки.');
      const saved = await tx.update(memories).set({ ...values, version: version + 1,
        pinHash: kind === 'item' && !hash ? undefined : hash }).where(sameEntry).returning({ id: memories.id });
      if (!saved.length) conflict();
    }
  });
  return { id };
}
