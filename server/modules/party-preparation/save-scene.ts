import { and, eq } from 'drizzle-orm';
import { sceneMembers, scenes } from '../../shared/db';
import { conflict, draftMediaWrite } from './party-records';

type SceneUpdate = {
  id: string; version: number; name: string;
  members: { characterId: string; hint: string; body: string; image?: File; removeImage: boolean }[];
};

export async function saveScene(partyId: string, { id, version, name, members }: SceneUpdate) {
  await draftMediaWrite(partyId, async (tx, files) => {
    const saved = version === 0
      ? await tx.insert(scenes).values({ id, partyId, name }).onConflictDoNothing().returning({ id: scenes.id })
      : await tx.update(scenes).set({ name, version: version + 1 })
        .where(and(eq(scenes.id, id), eq(scenes.partyId, partyId), eq(scenes.version, version))).returning({ id: scenes.id });
    if (!saved.length) conflict();
    const previous = await tx.select().from(sceneMembers).where(eq(sceneMembers.sceneId, id));
    const oldImages = new Map(previous.map(member => [member.characterId, member.imageFile]));
    const rows = [];
    for (const { image, removeImage, ...member } of members) {
      const imageFile = await files.replace(oldImages.get(member.characterId) ?? null, image, 'image', removeImage);
      oldImages.delete(member.characterId);
      rows.push({ ...member, partyId, sceneId: id, imageFile });
    }
    for (const removed of oldImages.values()) await files.replace(removed, undefined, 'image', true);
    if (version) await tx.delete(sceneMembers).where(eq(sceneMembers.sceneId, id));
    await tx.insert(sceneMembers).values(rows);
  });
  return { id };
}
