import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import type { createApp } from '@server/app';

export async function checkMediaContract(app: Pick<ReturnType<typeof createApp>, 'request'>, master: string, run: number) {
  const { connection } = await import('@server/shared/db');
  const finishIntroduction = () => connection`update party set started_at = clock_timestamp() - interval '10 minutes'`;
  const admin = '/api/admin/party';
  const player = '/api/player';
  const people = [randomUUID(), randomUUID()];
  const code = '0123';
  const scene = randomUUID();
  const png = new File([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j9ioAAAAASUVORK5CYII=', 'base64')], 'фото.png');
  const wave = Buffer.alloc(46);
  wave.write('RIFF'); wave.writeUInt32LE(38, 4); wave.write('WAVEfmt ', 8);
  wave.writeUInt32LE(16, 16); wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22);
  wave.writeUInt32LE(8000, 24); wave.writeUInt32LE(16000, 28); wave.writeUInt16LE(2, 32);
  wave.writeUInt16LE(16, 34); wave.write('data', 36); wave.writeUInt32LE(2, 40);
  const audio = new File([wave], 'песня.wav');

  async function request(path: string, status: number, cookie: string, body?: object, files?: Record<string, File>) {
    const headers = new Headers({ Cookie: cookie });
    let payload: string | FormData | undefined;
    if (files) {
      const form = new FormData();
      form.set('record', JSON.stringify(body));
      for (const [key, file] of Object.entries(files)) form.set(key, file);
      headers.set('X-Askoldo-Upload', '1');
      payload = form;
    } else if (body) {
      headers.set('Content-Type', 'application/json');
      payload = JSON.stringify(body);
    }
    const response = await app.request(path, { method: body ? 'POST' : 'GET', headers, body: payload });
    if (response.status !== status) assert.fail(path + ' ' + response.status + ' ' + await response.text());
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    return response;
  }
  const draft = async () => (await request(admin, 200, master)).json();
  const openingWaitMessage = (await draft()).openingWaitMessage;
  const memoryPath = (index: number) => admin + '/characters/' + people[index] + '/memories';
  const login = async (index: number) => (await request(player + '/login', 204, '', { number: String(index + 1), code }))
    .headers.get('set-cookie')!.split(';')[0];
  for (const [i, id] of people.entries()) {
    await request(admin + '/characters', 200, master, { id, run, version: 0, number: String(i + 1), trait1: 'Гнев', trait2: 'Страх', code });
  }
  const base = { run, version: 0, hint: 'Прислушайтесь', body: 'Секрет', pin: '' };
  const defaultMusicPrompt = 'Ты услышал свою песню?';
  const musicPrompt = 'Ты узнал мелодию у окна?';
  const first = { ...base, id: randomUUID(), kind: 'music', name: 'У окна', traitSlot: 1, trackUrl: 'https://music.yandex.ru/album/1/track/2' };
  await request(memoryPath(0), 200, master, first, { image: png });
  assert.equal((await draft()).memories.find((memory: { id: string }) => memory.id === first.id).confirmationPrompt, defaultMusicPrompt);
  await request(memoryPath(0), 409, master, { ...first, id: randomUUID() });
  await request(memoryPath(0), 400, master, { ...first, traitSlot: 2, trackUrl: 'bad' });
  await request(memoryPath(0), 400, master, { ...first, id: randomUUID(), traitSlot: 2, confirmationPrompt: '   ' });
  const initialFiles = readdirSync(process.env.MEDIA_DIR!);
  await request(memoryPath(0), 409, master, { ...first, id: randomUUID() }, { image: png, audio });
  assert.deepEqual(readdirSync(process.env.MEDIA_DIR!), initialFiles);
  await request(admin + '/music.zip', 409, master);
  await request(memoryPath(0), 400, master, { ...first, version: 1 }, { audio: png });
  await request(memoryPath(0), 200, master, { ...first, version: 1, confirmationPrompt: musicPrompt }, { audio });
  const otherSong = randomUUID();
  for (const [i, slot] of [[0, 2], [1, 1]]) {
    await request(memoryPath(i), 200, master, { ...first, id: i === 0 ? otherSong : randomUUID(),
      traitSlot: slot, name: 'Море', trackUrl: '' }, { audio });
  }
  const withoutTrack = { ...base, id: randomUUID(), kind: 'music', name: 'Море', traitSlot: 2, trackUrl: '' };
  await request(memoryPath(1), 200, master, withoutTrack);
  const created = (await draft()).memories.find((memory: { id: string }) => memory.id === withoutTrack.id);
  assert.equal(created.trackUrl, null);
  assert.equal(created.audioFile, null);
  const update = { ...withoutTrack, version: 1, body: 'Новый текст' };
  await request(memoryPath(1), 200, master, update);
  const edited = (await draft()).memories.find((memory: { id: string }) => memory.id === withoutTrack.id);
  assert.equal(edited.body, update.body);
  assert.equal(edited.trackUrl, null);
  assert.equal(edited.audioFile, null);
  const partialArchive = Buffer.from(await (await request(admin + '/music.zip', 200, master)).arrayBuffer());
  assert.ok(partialArchive.includes(Buffer.from('2-1 Море.wav')));
  assert.ok(!partialArchive.includes(Buffer.from('2-2 Море')));
  await request(memoryPath(1), 200, master, { ...update, version: 2 }, { audio });
  const free = randomUUID(), item = randomUUID();
  await request(memoryPath(0), 200, master, { ...base, id: free, name: 'Комната', kind: 'free' }, { image: png });
  await request(memoryPath(0), 200, master, { ...base, id: item, name: 'Стол', kind: 'item', pin: '2468', itemNumber: '3' }, { image: png });
  const sceneData = { id: scene, run, name: 'Встреча', version: 0, members: people.map(characterId => ({ characterId, hint: '', body: characterId })) };
  await request(admin + '/scenes', 200, master, sceneData, Object.fromEntries(people.map(id => ['image-' + id, png])));
  const before = await draft();
  await request(admin + '/scenes', 200, master, { ...sceneData, name: 'В окне', version: 1 });
  const saved = await draft();
  type Entry = { id: string; characterId: string; imageFile: string; audioFile: string; openedAt: string | null; viewedAt: string | null; version: number; kind: string; available: boolean; confirmationPrompt: string };
  type Member = { sceneId: string; characterId: string; imageFile: string; viewedAt: string | null; version: number };
  const row = (id: string): Entry => saved.memories.find((m: Entry) => m.id === id);
  assert.equal(row(first.id).confirmationPrompt, musicPrompt);
  assert.equal(row(otherSong).confirmationPrompt, defaultMusicPrompt);
  const images: string[] = people.map(id => saved.members.find((m: { characterId: string }) => m.characterId === id).imageFile);
  assert.deepEqual(new Set(images), new Set(before.members
    .filter((member: { sceneId: string }) => member.sceneId === scene)
    .map((member: Entry) => member.imageFile)));
  const cookies = await Promise.all([login(0), login(1)]);
  const getImage = (file: string, status: number, cookie = cookies[0]) => request(player + '/images/' + file, status, cookie);
  const openMusic = admin + '/music/' + first.id + '/open';
  const card = async (cookie: string) => (await request(player + '/card', 200, cookie)).json();
  const finishInterval = (characterId: string) => connection`update character set last_memory_opened_at = clock_timestamp() - interval '5 minutes' where id = ${characterId}`;
  const playerOpen = (kind: string, id: string) => player + '/entries/' + kind + '/' + id + '/open';
  const grant = (kind: string, id: string, version: number, cookie = cookies[0]) =>
    request(playerOpen(kind, id), 204, cookie, { run, version, ...(kind === 'music' && { confirmed: true }) });
  const viewPath = (kind: string, id: string) => player + '/entries/' + kind + '/' + id + '/view';
  const files = [row(first.id).imageFile, row(free).imageFile, row(item).imageFile, ...images];
  for (const file of files) {
    await getImage(file, 401, '');
    await getImage(file, file === row(free).imageFile ? 200 : 404);
    const response = await request(admin + '/images/' + file, 200, master);
    assert.equal(response.headers.get('Content-Type'), 'image/png');
    assert.deepEqual(await response.arrayBuffer(), await png.arrayBuffer());
  }
  await request(admin + '/music.zip', 401, cookies[0]);
  await request(admin + '/music.zip', 401, '');
  const archive = Buffer.from(await (await request(admin + '/music.zip', 200, master)).arrayBuffer());
  for (const name of ['1-1 У окна.wav', '1-2 Море.wav', '2-1 Море.wav', '2-2 Море.wav']) assert.ok(archive.includes(Buffer.from(name)));
  await request(openMusic, 409, master, { run, version: 2 });
  await request(admin + '/start', 200, master, { run });
  await request(openMusic, 401, cookies[0], {});
  await request(memoryPath(0), 409, master, { ...first, run: run - 1, version: 2 }, { audio });
  const closed = await card(cookies[0]);
  const closedSong = closed.entries.find((entry: Entry) => entry.id === first.id);
  assert.equal(closedSong.name, 'Музыка · 1');
  assert.equal(closedSong.hint, '');
  assert.equal(closedSong.body, undefined);
  assert.equal(closedSong.viewedAt, null);
  assert.equal(closedSong.openable, false);
  assert.equal(closedSong.confirmationPrompt, undefined);
  await request(playerOpen('music', first.id), 409, cookies[0], { run, version: 2, confirmed: true });
  assert.doesNotMatch(JSON.stringify(closed), /music\.yandex|У окна|audioFile|imageFile|trackUrl/);
  await request(viewPath('music', first.id), 409, cookies[0], { run, version: 2 });
  await getImage(row(free).imageFile, 200);
  for (const file of [row(item).imageFile, row(first.id).imageFile, ...images]) await getImage(file, 404);
  await request(player + '/memories/' + first.id + '/open', 409, cookies[0], { run, pin: '2468' });
  await request(openMusic, 400, master, { run });
  const [a, b] = await Promise.all([1, 2].map(() => request(openMusic, 200, master, { run, version: 2 })));
  assert.deepEqual(await a.json(), await b.json());
  const scenePath = admin + '/scenes/' + scene;
  const openScene = scenePath + '/open';
  const closeScene = scenePath + '/close';
  await request(openScene, 200, master, { run, version: 2 });
  const early = await card(await login(0));
  assert.equal(early.status, 'intro');
  assert.equal(early.entries.find((entry: Entry) => entry.id === first.id).confirmationPrompt, undefined);
  await request(playerOpen('music', first.id), 409, cookies[0], { run, version: 2, confirmed: true });
  assert.deepEqual(early.entries.filter((entry: { body?: string }) => entry.body !== undefined).map((entry: Entry) => entry.id), [free]);
  await request(viewPath('music', first.id), 409, cookies[0], { run, version: 2 });
  await request(viewPath('scene', scene), 409, cookies[1], { run, version: 3 });
  await getImage(row(first.id).imageFile, 404);
  await getImage(images[0], 404);
  await getImage(images[1], 404, cookies[1]);
  await request(player + '/memories/' + item + '/open', 409, cookies[0], { run, pin: '2468' });
  await finishIntroduction();
  const closedItem = (await card(cookies[0])).entries.find((entry: Entry) => entry.id === item);
  assert.equal(closedItem.name, 'Стол');
  assert.equal(closedItem.hint, base.hint);
  assert.equal(closedItem.body, undefined);
  assert.equal(closedItem.image, undefined);
  await request(player + '/memories/' + first.id + '/open', 404, cookies[0], { run, pin: '2468' });
  const ready = (await card(cookies[0])).entries.find((m: Entry) => m.id === first.id);
  assert.equal(ready.name, first.name);
  assert.equal(ready.body, undefined);
  assert.equal(ready.openable, true);
  assert.equal(ready.confirmationPrompt, musicPrompt);
  await request(playerOpen('music', first.id), 404, cookies[1], { run, version: 2, confirmed: true });
  await request(playerOpen('music', first.id), 400, cookies[0], { run, version: 2 });
  await request(playerOpen('music', first.id), 400, cookies[0], { run, version: 2, confirmed: false });
  const unconfirmed = await card(cookies[0]);
  assert.equal(unconfirmed.entries.find((m: Entry) => m.id === first.id).body, undefined);
  assert.equal(unconfirmed.nextOpenAt, null);
  await getImage(row(first.id).imageFile, 404);
  await grant('music', first.id, 2);
  const firstTimer = (await card(cookies[0])).nextOpenAt;
  await grant('music', first.id, 2);
  assert.equal((await card(cookies[0])).nextOpenAt, firstTimer);
  const opened = await card(cookies[0]);
  assert.equal(opened.entries.find((m: Entry) => m.id === first.id).image, row(first.id).imageFile);
  assert.equal(opened.entries.find((m: Entry) => m.id === otherSong).body, undefined);
  assert.equal(opened.entries.find((m: Entry) => m.id === first.id).viewVersion, 2);
  assert.equal(opened.entries.find((m: Entry) => m.id === first.id).confirmationPrompt, undefined);
  assert.equal(opened.entries.find((m: Entry) => m.id === first.id).viewedAt, null);
  assert.equal((await draft()).memories.find((m: Entry) => m.id === first.id).viewedAt, null);
  await request(viewPath('music', first.id), 204, cookies[0], { run, version: 2 });
  const songViewedAt = (await draft()).memories.find((m: Entry) => m.id === first.id).viewedAt;
  assert.ok(Number.isFinite(Date.parse(songViewedAt)));
  const rejoined = await login(0);
  assert.equal((await card(rejoined)).entries.find((m: Entry) => m.id === first.id).viewedAt, songViewedAt);
  await request(viewPath('music', first.id), 204, rejoined, { run, version: 2 });
  assert.equal((await draft()).memories.find((m: Entry) => m.id === first.id).viewedAt, songViewedAt);
  await request(viewPath('free', free), 204, cookies[0], { run, version: 1 });
  await getImage(row(first.id).imageFile, 200);
  await getImage(row(first.id).audioFile, 404);
  await request(player + '/memories/' + item + '/open', 409, cookies[0], { run, pin: '2468' });
  await finishInterval(people[0]);
  await request(player + '/memories/' + item + '/open', 200, cookies[0], { run, pin: '2468' });
  await request(viewPath('item', item), 204, cookies[0], { run, version: 1 });
  await getImage(row(item).imageFile, 200);
  const openedItem = (await card(cookies[0])).entries.find((entry: Entry) => entry.id === item);
  assert.equal(openedItem.name, closedItem.name);
  assert.equal(openedItem.hint, closedItem.hint);
  assert.equal(openedItem.body, base.body);
  assert.equal(openedItem.image, row(item).imageFile);
  await request(openScene, 200, master, { run, version: 2 });
  for (const [index, cookie] of cookies.entries()) {
    await getImage(images[index], 404, cookie);
    await finishInterval(people[index]);
    await grant('scene', scene, 3, cookie);
    await getImage(images[index], 200, cookie);
    await getImage(images[1 - index], 404, cookie);
  }
  for (const file of files.slice(0, 3)) await getImage(file, 404, cookies[1]);

  await request(closeScene, 200, master, { run, version: 3 });
  for (const [index, cookie] of cookies.entries()) {
    const cardEntry = (await card(cookie)).entries.find((entry: Entry) => entry.id === scene);
    assert.equal(cardEntry.body, undefined);
    assert.equal(cardEntry.image, undefined);
    await getImage(images[index], 404, cookie);
  }
  await getImage(row(item).imageFile, 200);
  await getImage(row(first.id).imageFile, 200);
  await request(openScene, 200, master, { run, version: 4 });
  for (const [index, cookie] of cookies.entries()) {
    await getImage(images[index], 404, cookie);
    await finishInterval(people[index]);
    await grant('scene', scene, 5, cookie);
    const cardEntry = (await card(cookie)).entries.find((entry: Entry) => entry.id === scene);
    assert.equal(cardEntry.body, people[index]);
    assert.equal(cardEntry.image, images[index]);
    await getImage(images[index], 200, cookie);
  }
  await request(viewPath('scene', scene), 204, cookies[0], { run, version: 5 });
  await request(viewPath('scene', scene), 204, cookies[1], { run, version: 5 });

  // Edit prepared material while the same run is in progress.
  const active = await draft();
  const late = { id: randomUUID(), run, version: 0, number: '3', trait1: '', trait2: '', code: '' };
  await request(admin + '/characters', 401, cookies[0], late);
  await request(admin + '/characters', 400, master, { ...late, run: undefined });
  await request(admin + '/characters', 200, master, late);
  assert.ok(!(await (await request(player + '/characters', 200, '')).json()).includes('3'));
  await request(admin + '/characters', 200, master, { ...late, version: 1, code, trait1: 'Покой' });
  let lateCookie = await login(2);
  const { nextOpenAt: lateNextOpen, serverNow: _lateNow, ...lateCard } = await card(lateCookie);
  assert.equal(lateNextOpen, null);
  assert.deepEqual(lateCard, { status: 'started', run, number: '3', videoTask: null, completionNotice: null, openingWaitMessage, qualities: [{ name: 'Покой', source: 'base', slot: 1 }], entries: [] });
  const renamed = { ...late, number: '4', version: 2, trait1: 'Покой', trait2: 'Радость' };
  await request(admin + '/characters', 200, master, renamed);
  const { nextOpenAt: renamedNextOpen, serverNow: _renamedNow, ...renamedCard } = await card(lateCookie);
  assert.equal(renamedNextOpen, null);
  assert.deepEqual(renamedCard, { status: 'started', run, number: '4', videoTask: null, completionNotice: null, openingWaitMessage, qualities: [
    { name: 'Покой', source: 'base', slot: 1 }, { name: 'Радость', source: 'base', slot: 2 }
  ], entries: [] });
  await request(admin + '/characters', 409, master, renamed);
  assert.ok((await (await request(player + '/characters', 200, '')).json()).includes('4'));
  assert.ok(!(await (await request(player + '/characters', 200, '')).json()).includes('3'));
  await request(admin + '/characters', 200, master, { ...renamed, version: 3, code: '4321' });
  await request(player + '/card', 401, lateCookie);
  lateCookie = (await request(player + '/login', 204, '', { number: '4', code: '4321' })).headers.get('set-cookie')!.split(';')[0];
  const lateFree = { ...base, id: randomUUID(), name: 'Новая карточка', kind: 'free' };
  await request(admin + '/characters/' + late.id + '/memories', 200, master, lateFree);
  assert.equal((await card(lateCookie)).entries.find((entry: Entry) => entry.id === lateFree.id).body, base.body);
  const lateScene = { ...sceneData, id: randomUUID(), name: 'Новая сцена', members: [{ characterId: late.id, hint: '', body: 'Секрет сцены' }] };
  await request(admin + '/scenes', 200, master, lateScene);
  assert.equal((await card(lateCookie)).entries.find((entry: Entry) => entry.id === lateScene.id).body, undefined);

  const firstOpened = active.memories.find((entry: Entry) => entry.id === first.id);
  await request(memoryPath(0), 401, cookies[0], { ...first, version: firstOpened.version });
  await request(memoryPath(0), 200, master, { ...first, version: firstOpened.version, name: 'Новая песня',
    trackUrl: 'https://example.com/new', body: 'Новый текст песни' }, { audio, image: png });
  const editedSong = (await draft()).memories.find((entry: Entry) => entry.id === first.id);
  assert.equal(editedSong.openedAt, firstOpened.openedAt);
  assert.equal(editedSong.playerOpenedAt, firstOpened.playerOpenedAt);
  assert.equal(editedSong.confirmationPrompt, musicPrompt);
  assert.equal(editedSong.viewedAt, songViewedAt);
  assert.equal(editedSong.trackUrl, 'https://example.com/new');
  assert.notEqual(editedSong.audioFile, firstOpened.audioFile);
  assert.notEqual(editedSong.imageFile, firstOpened.imageFile);
  const editedSongCard = (await card(cookies[0])).entries.find((entry: Entry) => entry.id === first.id);
  assert.equal(editedSongCard.name, 'Новая песня');
  assert.equal(editedSongCard.body, 'Новый текст песни');
  assert.equal(editedSongCard.image, editedSong.imageFile);
  await getImage(editedSong.imageFile, 200);
  await getImage(editedSong.imageFile, 404, cookies[1]);
  await getImage(firstOpened.imageFile, 404);
  assert.ok(readdirSync(process.env.MEDIA_DIR!).includes(firstOpened.audioFile));
  await request(memoryPath(0), 409, master, { ...first, version: firstOpened.version }, { audio });
  await request(memoryPath(0), 409, master, { ...first, id: randomUUID() });
  const concurrentNames = ['Первый вариант', 'Второй вариант'];
  const concurrent = await Promise.all(concurrentNames.map(name => app.request(memoryPath(0), {
    method: 'POST', headers: { Cookie: master, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...first, name, version: editedSong.version })
  })));
  assert.deepEqual(concurrent.map(response => response.status).sort(), [200, 409]);
  const winner = (await draft()).memories.find((entry: Entry) => entry.id === first.id);
  assert.equal(winner.name, concurrentNames[concurrent.findIndex(response => response.status === 200)]);
  assert.equal(winner.version, editedSong.version + 1);
  assert.equal(winner.openedAt, editedSong.openedAt);
  assert.equal((await card(cookies[0])).entries.find((entry: Entry) => entry.id === first.id).name, winner.name);
  await request(openMusic, 409, master, { run, version: editedSong.version });
  assert.equal((await (await request(openMusic, 200, master, { run, version: winner.version })).json()).openedAt, winner.openedAt);

  const secondSongOpen = admin + '/music/' + otherSong + '/open';
  await request(memoryPath(0), 200, master, { ...first, id: otherSong, version: 1, name: 'Секретная песня', traitSlot: 2 });
  await request(secondSongOpen, 409, master, { run, version: 1 });
  const lockedSong = (await card(cookies[0])).entries.find((entry: Entry) => entry.id === otherSong);
  assert.equal(lockedSong.name, 'Секретная песня');
  assert.equal(lockedSong.body, undefined);
  assert.equal(lockedSong.confirmationPrompt, undefined);
  await request(playerOpen('music', otherSong), 409, cookies[0], { run, version: 2, confirmed: true });
  assert.equal((await card(cookies[0])).completionNotice, null);
  await request(secondSongOpen, 200, master, { run, version: 2 });
  const permitted = (await card(cookies[0])).entries.find((entry: Entry) => entry.id === otherSong);
  assert.equal(permitted.confirmationPrompt, defaultMusicPrompt);
  assert.equal(permitted.body, undefined);
  await request(playerOpen('music', otherSong), 409, cookies[0], { run, version: 2, confirmed: true });
  assert.equal((await card(cookies[0])).completionNotice, null);
  await finishInterval(people[0]);
  await grant('music', otherSong, 2);
  await request(viewPath('music', otherSong), 204, cookies[0], { run, version: 2 });
  assert.ok(Number.isFinite(Date.parse((await draft()).memories.find((m: Entry) => m.id === otherSong).viewedAt)));
  assert.equal((await card(cookies[0])).completionNotice.read, false);
  const converted = { ...base, id: otherSong, version: 2, kind: 'item', name: 'Новый предмет', itemNumber: '5', pin: '0000' };
  await request(memoryPath(0), 400, master, { ...converted, pin: 'abc' });
  await request(memoryPath(0), 400, master, { ...converted, pin: '' });
  await request(memoryPath(0), 200, master, converted);
  assert.equal((await draft()).memories.find((m: Entry) => m.id === otherSong).viewedAt, null);
  await request(secondSongOpen, 404, master, { run, version: 2 });
  assert.equal((await card(cookies[0])).entries.find((entry: Entry) => entry.id === otherSong).body, undefined);
  const convertedOpen = player + '/memories/' + otherSong + '/open';
  await finishInterval(people[0]);
  for (let attempt = 0; attempt < 5; attempt++) await request(convertedOpen, 422, cookies[0], { run, pin: '1111' });
  await request(convertedOpen, 429, cookies[0], { run, pin: '0000' });
  await request(memoryPath(0), 200, master, { ...converted, version: 3, pin: '2222' });
  const convertedOpened = await (await request(convertedOpen, 200, cookies[0], { run, pin: '2222' })).json();
  await request(viewPath('item', otherSong), 204, cookies[0], { run, version: 4 });
  const convertedViewedAt = (await draft()).memories.find((m: Entry) => m.id === otherSong).viewedAt;
  await request(memoryPath(0), 200, master, { ...converted, version: 4, itemNumber: '6', pin: '', body: 'Правка предмета' });
  assert.equal((await draft()).memories.find((entry: Entry) => entry.id === otherSong).openedAt, convertedOpened.openedAt);
  assert.equal((await draft()).memories.find((entry: Entry) => entry.id === otherSong).viewedAt, convertedViewedAt);
  assert.equal((await card(cookies[0])).entries.find((entry: Entry) => entry.id === otherSong).body, 'Правка предмета');
  await request(memoryPath(0), 200, master, { ...converted, version: 5, kind: 'free', pin: '' });
  assert.equal((await card(cookies[0])).entries.find((entry: Entry) => entry.id === otherSong).body, undefined);
  assert.equal((await card(cookies[0])).entries.find((entry: Entry) => entry.id === otherSong).viewedAt, null);
  assert.equal((await draft()).memories.find((entry: Entry) => entry.id === otherSong).viewedAt, null);
  await request(memoryPath(0), 200, master, { ...converted, version: 6 });
  assert.equal((await card(cookies[0])).entries.find((entry: Entry) => entry.id === otherSong).body, undefined);

  const sceneSnapshot = active.scenes.find((entry: Entry) => entry.id === scene);
  const firstMember = active.members.find((entry: Member) => entry.sceneId === scene && entry.characterId === people[0]);
  const fragmentPath = admin + '/characters/' + people[0] + '/entries/scene/' + scene;
  const fragment = { run, sceneVersion: sceneSnapshot.version, version: firstMember.version, hint: 'Новая подсказка', body: 'Новый фрагмент' };
  const fragmentSaved = await (await request(fragmentPath, 200, master, fragment)).json();
  assert.deepEqual(await (await request(fragmentPath, 200, master, fragment)).json(), fragmentSaved);
  const changed = { ...sceneData, version: sceneSnapshot.version, name: 'Новый зал', members: [
    { characterId: people[0], hint: fragment.hint, body: fragment.body },
    { characterId: late.id, hint: '', body: 'Фрагмент нового игрока' }
  ] };
  await request(admin + '/scenes', 409, master, changed);
  await request(admin + '/scenes', 401, cookies[0], { ...changed, version: changed.version + 1 });
  await request(admin + '/scenes', 200, master, { ...changed, version: changed.version + 1 }, { ['image-' + late.id]: png });
  const updatedScene = await draft();
  assert.equal(updatedScene.scenes.find((entry: Entry) => entry.id === scene).openedAt, sceneSnapshot.openedAt);
  assert.ok(updatedScene.members.find((entry: Member) => entry.sceneId === scene && entry.characterId === people[0]).version > firstMember.version);
  assert.equal(updatedScene.members.find((entry: Member) => entry.sceneId === scene && entry.characterId === people[0]).viewedAt, firstMember.viewedAt);
  assert.equal(updatedScene.members.find((entry: Member) => entry.sceneId === scene && entry.characterId === late.id).viewedAt, null);
  await request(fragmentPath, 409, master, { ...fragment, body: 'Запоздавший фрагмент' });
  assert.equal((await card(cookies[0])).entries.find((entry: Entry) => entry.id === scene).body, fragment.body);
  assert.equal((await card(cookies[1])).entries.find((entry: Entry) => entry.id === scene), undefined);
  const latePending = (await card(lateCookie)).entries.find((entry: Entry) => entry.id === scene);
  assert.equal(latePending.body, undefined);
  await grant('scene', scene, latePending.openVersion, lateCookie);
  const lateFragment = (await card(lateCookie)).entries.find((entry: Entry) => entry.id === scene);
  assert.equal(lateFragment.name, changed.name);
  assert.equal(lateFragment.body, changed.members[1].body);
  await getImage(lateFragment.image, 200, lateCookie);
  await getImage(lateFragment.image, 404, cookies[0]);
  await getImage(images[1], 404, cookies[1]);
  assert.ok(readdirSync(process.env.MEDIA_DIR!).includes(images[1]));
  assert.equal(updatedScene.startedAt, active.startedAt);
  assert.equal(updatedScene.run, run);
  await request(viewPath('scene', scene), 404, cookies[1], { run, version: sceneSnapshot.version + 2 });
  await request(admin + '/scenes', 200, master, { ...changed, version: sceneSnapshot.version + 2, members: [
    ...changed.members, { characterId: people[1], hint: '', body: 'Возвращённый фрагмент' }
  ] });
  const readdedScene = await draft();
  assert.equal(readdedScene.members.find((entry: Member) => entry.sceneId === scene && entry.characterId === people[1]).viewedAt, null);
  assert.equal(readdedScene.members.find((entry: Member) => entry.sceneId === scene && entry.characterId === people[0]).viewedAt, firstMember.viewedAt);
  await request(viewPath('scene', scene), 409, cookies[1], { run, version: 5 });

  const nextRun = run + 1;
  const reset = admin + '/reset';
  const start = admin + '/start';
  const openItem = player + '/memories/' + item + '/open';
  const editItem = admin + '/characters/' + people[0] + '/entries/memory/' + item;
  const edit = { run, version: 1, hint: 'Новая подсказка', body: 'Исправленный текст' };
  await request(editItem, 200, master, edit);
  for (let attempt = 0; attempt < 5; attempt++) {
    await request(openItem, 422, cookies[0], { run, pin: '1234' });
  }
  await request(openItem, 429, cookies[0], { run, pin: '2468' });
  await request(reset, 401, cookies[0], { run });
  await request(reset, 400, master, {});
  const associationPath = player + '/entries/free/' + free + '/music-associations';
  const current = (await card(cookies[0])).entries.find((entry: Entry) => entry.id === free).musicAssociations;
  await request(associationPath, 200, cookies[0], { ...current, run,
    associationUrl1: 'https://example.org/player', associationUrl2: 'https://example.org/second' });
  const beforeReset = await draft();
  const [firstReset, repeatedReset] = await Promise.all([
    request(reset, 200, master, { run }), request(reset, 200, master, { run })
  ]);
  assert.deepEqual(await firstReset.json(), { run: nextRun });
  assert.deepEqual(await repeatedReset.json(), { run: nextRun });
  const waiting = await draft();
  assert.deepEqual(waiting, {
    ...beforeReset, serverNow: waiting.serverNow, startedAt: null, run: nextRun, introductionLocked: true,
    videoTask: { ...beforeReset.videoTask, locked: false, opened: false, manual: false },
    people: beforeReset.people.map((person: { nextBaseId: string | null }) => ({
      ...person, nextOpenAt: null, memoryComplete: false, baseFixed: false, baseId: person.nextBaseId,
      associationUrl1: null, associationUrl2: null, associationVersion: 1
    })),
    memories: beforeReset.memories.map((m: Entry) => ({ ...m, openedAt: null, playerOpenedAt: null, viewedAt: null, openable: false,
      available: beforeReset.memories.find((candidate: Entry) => candidate.characterId === m.characterId && candidate.kind === 'free')?.id === m.id })),
    scenes: beforeReset.scenes.map((s: { id: string }) => ({ ...s, openedAt: null })),
    members: beforeReset.members.map((m: Member) => ({ ...m, openedAt: null, available: false, openable: false, viewedAt: null, quality: '' }))
  });
  assert.equal((await card(cookies[0])).status, 'intro');
  assert.ok((await card(cookies[0])).entries.every((entry: Entry) => entry.viewedAt === null));
  assert.deepEqual((await card(cookies[0])).entries.filter((entry: { body?: string }) => entry.body !== undefined).map((entry: Entry) => entry.id), [free]);
  assert.deepEqual(await card(await login(1)), { status: 'waiting' });
  assert.equal((await card(lateCookie)).status, 'intro');
  await request(player + '/images/' + row(free).imageFile, 200, cookies[0]);
  await request(player + '/images/' + images[0], 404, cookies[0]);
  await getImage(editedSong.imageFile, 404);
  await getImage(lateFragment.image, 404, lateCookie);
  await request(admin + '/characters', 409, master, { ...renamed, version: 4 });
  await request(memoryPath(0), 409, master, { ...first, version: winner.version });
  await request(admin + '/scenes', 409, master, { ...changed, version: sceneSnapshot.version + 2 });
  await request(admin + '/music.zip', 200, master);

  await request(start, 409, master, { run });
  const newStart = await (await request(start, 200, master, { run: nextRun })).json();
  assert.notEqual(newStart.startedAt, beforeReset.startedAt);
  await request(openScene, 409, master, { run, version: 5 });
  await request(closeScene, 409, master, { run, version: 5 });
  await request(openMusic, 409, master, { run, version: winner.version });
  await request(openItem, 400, cookies[0], { pin: '2468' });
  await request(openItem, 409, cookies[0], { run, pin: '2468' });
  await request(editItem, 409, master, { ...edit, version: 2, body: 'Запоздавшая правка' });
  const newCard = await card(cookies[0]);
  assert.equal(newCard.run, nextRun);
  assert.deepEqual(newCard.entries.filter((entry: { body?: string }) => entry.body !== undefined)
    .map((entry: Entry) => entry.id), [free]);
  await request(viewPath('free', free), 409, cookies[0], { run, version: 1 });
  assert.equal((await draft()).memories.find((entry: Entry) => entry.id === free).viewedAt, null);
  await request(viewPath('free', free), 204, cookies[0], { run: nextRun, version: 1 });
  assert.ok(Number.isFinite(Date.parse((await draft()).memories.find((entry: Entry) => entry.id === free).viewedAt)));
  await request(player + '/images/' + editedSong.imageFile, 404, cookies[0]);
  assert.equal((await card(lateCookie)).entries.find((entry: Entry) => entry.id === lateFree.id).body, base.body);
  await request(openItem, 409, cookies[0], { run: nextRun, pin: '2468' });
  await request(reset, 200, master, { run });
  assert.deepEqual(await (await request(start, 200, master, { run: nextRun })).json(), newStart);
  await finishIntroduction();
  const elapsedStart = (await draft()).startedAt;
  await request(openItem, 409, cookies[0], { run: nextRun, pin: '2468' });
  await finishInterval(people[0]);
  const itemOpened = await (await request(openItem, 200, cookies[0], { run: nextRun, pin: '2468' })).json();
  assert.equal(itemOpened.body, edit.body);
  await request(reset, 200, master, { run });
  assert.deepEqual(await (await request(start, 200, master, { run: nextRun })).json(), { startedAt: elapsedStart });
  assert.equal((await draft()).memories.find((entry: Entry) => entry.id === item).openedAt, itemOpened.openedAt);
  const { cleanupMedia } = await import('@server/shared/media');
  await cleanupMedia(new Date(Date.now() + 25 * 3600_000));
  const remaining = readdirSync(process.env.MEDIA_DIR!);
  assert.ok(!remaining.includes(firstOpened.audioFile));
  assert.ok(!remaining.includes(images[1]));
  assert.ok(remaining.includes(editedSong.audioFile));
  assert.ok(remaining.includes(images[0]));
}
