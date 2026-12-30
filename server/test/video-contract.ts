import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { ffmpeg } from '@server/modules/gameplay/video-tools';
import type { createApp } from '@server/app';

function session() {
  const token = randomBytes(32).toString('hex');
  return { token, hash: createHash('sha256').update(token).digest('hex') };
}

export async function checkVideoContract(app: ReturnType<typeof createApp>, master: string) {
  const { connection: sql } = await import('@server/shared/db');
  const { mediaPath, cleanupMedia } = await import('@server/shared/media');
  const { startVideoWorker } = await import('@server/modules/gameplay');
  const [party] = await sql`select id, run from party`;
  const run = party.run;
  const sceneId = randomUUID(), plannedFinal = randomUUID();
  await sql`insert into scene (id, party_id, name, position) values
    (${plannedFinal}, ${party.id}, 'Финал', 998), (${sceneId}, ${party.id}, 'Перед финалом', 999)`;
  const secondMaster = session();
  await sql`insert into master_session values (${secondMaster.hash}, now() + interval '1 hour')`;
  const otherMaster = '__Host-askoldo_session=' + secondMaster.token;
  const players = await Promise.all(Array.from({ length: 18 }, async (_, i) => {
    const id = randomUUID(), { token, hash } = session();
    await sql`insert into character (id, party_id, number) values (${id}, ${party.id}, ${String(900 + i)})`;
    await sql`insert into player_session values (${hash}, ${id}, now() + interval '1 hour')`;
    return { id, cookie: '__Host-askoldo_player=' + token };
  }));
  const admin = '/api/admin/party';
  const video = '/api/player/video?run=' + run;
  const route = admin + '/characters/' + players[0].id + '/video';
  const headers = (Cookie: string) => ({ Cookie, 'Content-Type': 'application/octet-stream', 'X-Askoldo-Upload': '1' });
  const get = (path: string, Cookie: string, Range?: string) => app.request(path, { headers: { Cookie, ...(Range && { Range }) } });
  const post = async (path: string, body: object, status = 204, Cookie = master) => {
    const response = await app.request(admin + path, { method: 'POST', headers: { Cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ run, ...body }) });
    assert.equal(response.status, status, path + ' ' + await response.text());
  };
  const card = async (i = 0) => (await get('/api/player/card', players[i].cookie)).json();
  const answer = async (cookie = master) => (await (await get(admin, cookie)).json()).people
    .find((person: { id: string }) => person.id === players[0].id).videoReply;
  function clip(seconds: number, format: 'mp4' | 'mov' = 'mp4') {
    const path = process.env.MEDIA_DIR + '/fixture.' + format;
    execFileSync(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'color=blue:s=64x96:r=2',
      '-t', String(seconds), '-c:v', 'libx264', '-y', path]);
    return new Uint8Array(readFileSync(path));
  }
  const upload = (data: Uint8Array<ArrayBuffer>, i = 0) => app.request(video, {
    method: 'POST', headers: headers(players[i].cookie), body: data
  });
  async function until(check: () => Promise<boolean>) {
    for (let i = 0; i < 400; i++) {
      if (await check()) return;
      await delay(75);
    }
    assert.fail('Истекло время ожидания очереди видео.');
  }
  const settings = { enabled: true, title: 'Послание', body: 'Расскажите о себе.' };
  const before = await (await get(admin, master)).json();
  assert.equal(before.videoTask.enabled, true);
  assert.equal(before.videoTask.opened, false);
  assert.ok(before.videoTask.title.trim() && before.videoTask.body.trim());
  const previousIds = before.scenes.map((entry: { id: string }) => entry.id);
  const sceneIds = [...previousIds.slice(0, -2), sceneId, plannedFinal];
  await post('/scenes/order', { previousIds, sceneIds }, 200);
  await post('/video-task/open', {}, 409);
  await sql`update party set started_at = now()`;
  const scene = '/scenes/' + sceneId;
  assert.equal((await card()).videoTask, null);
  assert.equal((await upload(clip(1))).status, 404);
  await post('/scenes/' + plannedFinal + '/open', { version: 1 }, 200);
  assert.equal((await card()).videoTask, null);
  await post(scene + '/open', { version: 1 }, 200);
  const issued = (await card(17)).videoTask;
  assert.equal(issued.title, before.videoTask.title);
  assert.equal(issued.body, before.videoTask.body);
  assert.equal(issued.status, 'empty');
  await post('/video-task', { ...settings, body: 'Новый текст' });
  assert.equal((await card()).videoTask.body, 'Новый текст');
  // An interrupted transport cannot resume after a process restart.
  const abandoned = randomUUID() + '.part';
  writeFileSync(mediaPath(abandoned), 'partial');
  await sql`insert into video_reply (id, party_id, character_id, run, status, source_key)
    values (${randomUUID()}, ${party.id}, ${players[0].id}, ${run}, 'uploading', ${abandoned})`;
  const stop = await startVideoWorker();
  try {
    assert.ok(!existsSync(mediaPath(abandoned)));
    assert.equal((await card()).videoTask.status, 'empty');
    assert.equal((await app.request(video, { method: 'POST', headers: { ...headers(players[0].cookie),
      'Content-Length': String(200 * 1024 * 1024 + 1) }, body: 'x' })).status, 413);
    for (const invalid of [new Uint8Array([1, 2, 3]), clip(61)]) {
      assert.equal((await upload(invalid)).status, 202);
      await until(async () => (await card()).videoTask.status === 'failed');
      assert.equal(await answer(), null);
    }
    assert.equal((await get(video, players[17].cookie)).status, 404);
    const tiny = clip(1), minute = clip(60), short = clip(59);
    const mov = clip(6, 'mov');
    const results = await Promise.all([...players.map((_, i) => upload(i === 0 ? minute : i === 1 ? short : i === 2 ? mov : tiny, i)), upload(minute)]);
    assert.equal(results.filter(r => r.status === 202).length, 18);
    assert.equal(results.filter(r => r.status === 409).length, 1);

    await until(async () => (await sql`select id from video_reply where status = 'ready'`).length === 18);
    assert.equal((await card()).videoTask.status, 'ready');
    assert.equal((await upload(tiny)).status, 409);
    const [duration] = await sql`select duration_ms from video_reply where character_id = ${players[0].id}`;
    assert.equal(duration.duration_ms, 60000);
    await post('/video-task', { ...settings, enabled: false });
    assert.equal((await card()).videoTask, null);
    assert.ok(await answer());
    await post('/video-task', { ...settings, body: 'Новый текст' });
    assert.equal((await card()).videoTask.status, 'ready');
    assert.equal((await get(video, '')).status, 401);
    assert.equal((await get(route + '?run=' + run, players[1].cookie)).status, 401);
    const part = await get(video, players[0].cookie, 'bytes=0-9');
    assert.equal(part.status, 206);
    assert.equal((await part.arrayBuffer()).byteLength, 10);
    assert.equal((await get(video, players[0].cookie, 'bytes=99999999-')).status, 416);
    assert.equal((await answer()).viewedAt, null);
    await post('/characters/' + players[0].id + '/video/view', {}, 204, otherMaster);
    assert.ok((await answer()).viewedAt);
    await post(scene + '/close', { version: 2 }, 200);
    assert.equal((await card()).videoTask, null);
    assert.equal((await get(video, players[0].cookie)).status, 404);
    const retained = await get(route + '?run=' + run, master, 'bytes=-10');
    assert.equal(retained.status, 206);
    await retained.arrayBuffer();
    await post(scene + '/open', { version: 3 }, 200);
    assert.equal((await card()).videoTask.status, 'ready');
    const [file] = await sql`select file_key from video_reply where character_id = ${players[0].id}`;
    await post('/reset', {}, 200);
    assert.equal((await get(route + '?run=' + run, master)).status, 409);
    assert.ok(existsSync(mediaPath(file.file_key)));
    await cleanupMedia(new Date(Date.now() + 86401000));
    assert.ok(!existsSync(mediaPath(file.file_key)));
    const draft = await (await get(admin, master)).json();
    assert.equal(draft.videoTask.title, settings.title);
    assert.equal(draft.videoTask.body, 'Новый текст');
    assert.equal(draft.videoTask.opened, false);
    assert.equal(draft.videoTask.manual, false);
    assert.equal(await answer(), null);

    // Keep one upload open across a reset while a second player is being transcoded.
    const nextRun = run + 1;
    await sql`update party set started_at = now()`;
    await post('/video-task/open', { run }, 409);
    await post('/video-task/open', { run: nextRun }, 401, players[0].cookie);
    await post('/video-task', { ...settings, enabled: false, run: nextRun });
    await post('/video-task/open', { run: nextRun });
    await post('/video-task/open', { run: nextRun });
    assert.equal((await card()).videoTask.status, 'empty');
    const manual = await (await get(admin, master)).json();
    assert.equal(manual.videoTask.opened, true);
    assert.equal(manual.videoTask.manual, true);
    assert.ok(manual.scenes.every((entry: { openedAt: string | null }) => entry.openedAt === null));
    const nextVideo = '/api/player/video?run=' + nextRun;
    const stream = new TransformStream<Uint8Array, Uint8Array>();
    const writer = stream.writable.getWriter();
    const pending = app.request(new Request('http://localhost' + nextVideo, {
      method: 'POST', body: stream.readable, headers: headers(players[0].cookie), duplex: 'half'
    } as RequestInit));
    await writer.write(tiny);
    const processing = await app.request(nextVideo, { method: 'POST', body: minute, headers: headers(players[1].cookie) });
    assert.equal(processing.status, 202);
    let source: string | undefined;
    for (let i = 0; i < 200; i++) {
      const [job] = await sql`select source_key, status from video_reply where character_id = ${players[1].id}`;
      if (job.status === 'processing') {
        source = job.source_key;
        break;
      }
      await delay(5);
    }
    assert.ok(source);
    await post('/reset', { run: nextRun }, 200);
    await writer.close();
    assert.equal((await pending).status, 409);
    const sourcePath = mediaPath(source);
    await until(async () => !existsSync(sourcePath));
    assert.equal((await sql`select id from video_reply`).length, 0);
    assert.equal(await answer(), null);

    // Check small parties with no possible penultimate scene in a fresh run.
    await sql`delete from scene_member where party_id = ${party.id}`;
    await sql`delete from scene where party_id = ${party.id}`;
    await sql`update party set started_at = now()`;
    assert.equal((await card()).videoTask, null);
    const only = randomUUID();
    await sql`insert into scene (id, party_id, name, position) values (${only}, ${party.id}, 'Единственная', 1)`;
    await post('/scenes/' + only + '/open', { run: nextRun + 1, version: 1 }, 200);
    assert.equal((await card()).videoTask, null);
    await post('/video-task/open', { run: nextRun + 1 });
    assert.equal((await card(17)).videoTask.status, 'empty');
  } finally {
    stop();
  }
}
