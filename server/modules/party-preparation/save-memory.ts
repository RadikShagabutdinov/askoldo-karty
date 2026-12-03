import { and, eq } from 'drizzle-orm';
import { hashCode } from '../../shared/codes';
import { characters, memories } from '../../shared/db';
import { invalid } from '../../shared/http';
import { belongsToCharacter, conflict, draftMediaWrite, missing } from './party-records';

type MemoryUpdate = {
  id: string; version: number; kind: 'free' | 'item' | 'music'; name: string; hint: string; body: string;
  traitSlot: number | null; trackUrl: string | null; image?: File; audio?: File; removeImage: boolean;
  itemNumber: string | null; pin: string;
};

export async function saveMemory(partyId: string, characterId: string, { id, version, pin, image, audio, removeImage, ...values }: MemoryUpdate) {
  const { kind } = values;
  const hash = kind === 'item' && pin ? await hashCode(pin) : null;
  await draftMediaWrite(partyId, async (tx, files) => {
    const [person] = await tx.select({ id: characters.id }).from(characters)
      .where(belongsToCharacter(partyId, characterId));
    if (!person) missing();
    const sameEntry = and(eq(memories.id, id), eq(memories.characterId, characterId), eq(memories.version, version));
    const [previous] = version ? await tx.select().from(memories).where(sameEntry) : [];
    if (version && !previous) conflict();
    const media = {
      imageFile: await files.replace(previous?.imageFile ?? null, image, 'image', removeImage),
      audioFile: await files.replace(previous?.audioFile ?? null, audio, 'audio', kind !== 'music')
    };
    if (kind === 'music' && !values.trackUrl && !media.audioFile) invalid('Добавьте ссылку на песню или аудиофайл.');
    if (version === 0) {
      if (kind === 'item' && !hash) invalid('Введите PIN с наклейки.');
      const saved = await tx.insert(memories).values({ id, characterId, ...values, ...media, pinHash: hash })
        .onConflictDoNothing({ target: memories.id }).returning({ id: memories.id });
      if (!saved.length) conflict();
    } else {
      if (kind === 'item' && previous.kind !== 'item' && !hash) invalid('Введите PIN с наклейки.');
      const saved = await tx.update(memories).set({ ...values, ...media, version: version + 1,
        pinHash: kind === 'item' && !hash ? undefined : hash }).where(sameEntry).returning({ id: memories.id });
      if (!saved.length) conflict();
    }
  });
  return { id };
}
