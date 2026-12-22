import type { ReadStream } from 'node:fs';
import { open } from 'node:fs/promises';
import { extname } from 'node:path';
import { Readable } from 'node:stream';
import { and, asc, eq, isNotNull } from 'drizzle-orm';
import yazl from 'yazl';
import { characters, db, memories, parties } from '@server/shared/db';
import { ApiError } from '@server/shared/http';
import { mediaPath } from '@server/shared/media';
import { missing } from './party-records';

export async function musicArchive(partyId: string) {
  const zip = new yazl.ZipFile();
  const output = zip.outputStream as Readable;
  const entries: { name: string; stream: ReadStream }[] = [];
  function closeFiles() {
    for (const { stream } of entries) stream.destroy();
  }
  try {
    // Open the selected files while party writes are locked. A replacement during download
    // can then unlink its predecessor without changing the archive being streamed.
    await db.transaction(async tx => {
      const [party] = await tx.select({ id: parties.id }).from(parties).where(eq(parties.id, partyId)).for('share');
      if (!party) missing();
      const tracks = await tx.select({ number: characters.number, slot: memories.traitSlot,
        title: memories.name, file: memories.audioFile }).from(memories)
        .innerJoin(characters, eq(characters.id, memories.characterId))
        .where(and(eq(characters.partyId, partyId), eq(memories.kind, 'music'), isNotNull(memories.audioFile)))
        .orderBy(asc(characters.number), asc(memories.traitSlot));
      if (!tracks.length) throw new ApiError(409, 'В подборке пока нет аудиофайлов.');
      for (const track of tracks) {
        const file = track.file!;
        const title = Array.from(track.title.replace(/[<>:"/\\|?*\p{Cc}]/gu, ' ').trim()).slice(0, 44).join('');
        const name = track.number + '-' + track.slot + ' ' + title + extname(file);
        const handle = await open(mediaPath(file));
        entries.push({ name, stream: handle.createReadStream() });
      }
    });
    output.once('close', closeFiles);
    zip.on('error', error => output.destroy(error));
    for (const { name, stream } of entries) {
      stream.once('error', error => output.destroy(error));
      zip.addReadStream(stream, name, { compress: false });
    }
    zip.end();
    return new Response(Readable.toWeb(output) as ReadableStream<Uint8Array>, { headers: {
      'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="askoldo-music.zip"', 'Cache-Control': 'no-store'
    } });
  } catch (error) {
    closeFiles();
    throw error;
  }
}
