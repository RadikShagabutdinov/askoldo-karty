import { and, eq } from 'drizzle-orm';
import { hashCode, sealCode } from '@server/shared/codes';
import { characters, memories } from '@server/shared/db';
import { invalid } from '@server/shared/http';
import { belongsToCharacter, conflict, partyMediaWrite, missing } from './party-records';
import { nextPosition } from './memory-order';

type MemoryUpdate = {
  id: string; version: number; run: number; kind: 'free' | 'item' | 'music' | 'confirmation'; name: string; hint: string; body: string;
  confirmationPrompt: string | undefined;
  traitSlot: number | null; trackUrl: string | null; image?: File; audio?: File; removeImage: boolean;
  itemNumber: string | null; pin: string;
};

export async function saveMemory(partyId: string, characterId: string, { id, version, run, pin, image, audio, removeImage, confirmationPrompt, ...values }: MemoryUpdate) {
  const { kind } = values;
  const secret = kind === 'item' && pin
    ? { pinHash: await hashCode(pin), pinBox: sealCode(pin, 'item:' + id) }
    : { pinHash: null, pinBox: null };
  await partyMediaWrite(partyId, run, async (tx, files, party) => {
    const [person] = await tx.select({ id: characters.id, baseMemoryId: characters.baseMemoryId, baseFixed: characters.baseFixed }).from(characters)
      .where(belongsToCharacter(partyId, characterId));
    if (!person) missing();
    const sameEntry = and(eq(memories.id, id), eq(memories.characterId, characterId), eq(memories.version, version));
    const [previous] = version ? await tx.select().from(memories).where(sameEntry) : [];
    if (version && !previous) conflict();
    const prompt = confirmationPrompt ?? (previous?.kind === 'music' ? previous.confirmationPrompt : 'Ты услышал свою песню?');
    const media = {
      imageFile: await files.replace(previous?.imageFile ?? null, image, 'image', removeImage),
      audioFile: await files.replace(previous?.audioFile ?? null, audio, 'audio', kind !== 'music')
    };
    if (version === 0) {
      if (kind === 'item' && !pin) invalid('Введите PIN с наклейки.');
      const position = await nextPosition(tx, characterId);
      const saved = await tx.insert(memories).values({ id, characterId, position, ...values, ...media, confirmationPrompt: prompt, ...secret })
        .onConflictDoNothing({ target: memories.id }).returning({ id: memories.id });
      if (!saved.length) conflict();
    } else {
      if (kind === 'item' && previous.kind !== 'item' && !pin) invalid('Введите PIN с наклейки.');
      const changedKind = kind !== previous.kind;
      const saved = await tx.update(memories).set({ ...values, ...media, confirmationPrompt: prompt, version: version + 1,
        ...(changedKind && { openedAt: null, playerOpenedAt: null, viewedAt: null }),
        ...((changedKind || secret.pinHash) && { pinAttempts: 0, pinWindowStart: null }),
        ...(kind !== 'item' || pin ? secret : {}) }).where(sameEntry).returning({ id: memories.id });
      if (!saved.length) conflict();
    }
    if (person.baseMemoryId === id && kind !== 'free') {
      await tx.update(characters).set({ baseMemoryId: null }).where(eq(characters.id, characterId));
    } else if (party.startedAt && !person.baseFixed && kind === 'free') {
      await tx.update(characters).set({ baseMemoryId: id, baseFixed: true }).where(eq(characters.id, characterId));
    }
  });
  return { id };
}
