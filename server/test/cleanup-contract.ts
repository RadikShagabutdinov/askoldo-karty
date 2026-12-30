import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, rmdirSync, writeFileSync } from 'node:fs';
import { type TestContext } from 'node:test';

export async function checkCleanupContract(t: TestContext) {
  const { connection } = await import('@server/shared/db');
  const { cleanupMedia, mediaDirectory, mediaPath } = await import('@server/shared/media');
  const [party] = await connection`select id, run from party`;
  const person = randomUUID(), first = randomUUID(), second = randomUUID();
  const image = randomUUID() + '.png', lost = randomUUID() + '.wav', source = randomUUID() + '.part';
  const exists = (key: string) => existsSync(mediaPath(key));
  const file = async (key: string) => (await connection`select * from media_file where key = ${key}`)[0];
  mkdirSync(mediaDirectory(), { recursive: true });
  for (const key of [image, lost, source]) writeFileSync(mediaPath(key), 'test');
  await connection`insert into character (id, party_id, number) values (${person}, ${party.id}, '98')`;
  await connection`insert into memory (id, character_id, position, kind, name, hint, body, image_file) values
    (${first}, ${person}, 1, 'free', '1', '', '', ${image}),
    (${second}, ${person}, 2, 'free', '2', '', '', ${image})`;
  await connection`insert into video_reply (id, party_id, character_id, run, status, source_key)
    values (${randomUUID()}, ${party.id}, ${person}, ${party.run}, 'queued', ${source})`;
  await connection`delete from memory where id = ${first}`;
  await assert.rejects(connection.begin(async tx => {
    await tx`delete from memory where id = ${second}`;
    throw new Error('rollback');
  }), /rollback/);
  assert.equal((await file(image)).references_count, 1);
  assert.equal((await file(image)).detached_at, null);

  const day = 24 * 3600_000;
  const discovered = Date.now() + day + 1000;
  await cleanupMedia(new Date(discovered));
  assert.ok(exists(image) && exists(source) && exists(lost));
  assert.equal(new Date((await file(lost)).detached_at).getTime(), discovered);
  await cleanupMedia(new Date(discovered + day - 1));
  assert.ok(exists(lost));

  // Force unlink to fail once, without relying on platform-specific permissions.
  const log = t.mock.method(console, 'error', () => {});
  const path = mediaPath(lost);
  renameSync(path, path + '.saved');
  mkdirSync(path);
  await cleanupMedia(new Date(discovered + day));
  assert.equal(log.mock.callCount(), 1);
  log.mock.restore();
  assert.ok(await file(lost));
  rmdirSync(path);
  renameSync(path + '.saved', path);
  await cleanupMedia(new Date(discovered + day));
  assert.ok(!exists(lost) && !(await file(lost)));
  assert.ok(exists(image) && exists(source));

  await connection`delete from memory where id = ${second}`;
  assert.ok((await file(image)).detached_at);
  await connection`delete from character where id = ${person}`;
  await cleanupMedia(new Date(discovered + day));
  assert.ok(!exists(image) && !exists(source));
}
