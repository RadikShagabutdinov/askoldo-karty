import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import type { createApp } from '../app';

export async function checkMediaContract(app: Pick<ReturnType<typeof createApp>, 'request'>, master: string, run: number) {
  const admin = '/api/admin/party';
  const player = '/api/player';
  const people = [randomUUID(), randomUUID()];
  const code = 'music-test';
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
  const memoryPath = (index: number) => admin + '/characters/' + people[index] + '/memories';
  const login = async (index: number) => (await request(player + '/login', 204, '', { number: String(index + 1), code }))
    .headers.get('set-cookie')!.split(';')[0];
  for (const [i, id] of people.entries()) {
    await request(admin + '/characters', 200, master, { id, version: 0, number: String(i + 1), trait1: 'Гнев', trait2: 'Страх', code });
  }
  const base = { version: 0, hint: 'Прислушайтесь', body: 'Секрет', pin: '' };
  const first = { ...base, id: randomUUID(), kind: 'music', name: 'У окна', traitSlot: 1, trackUrl: 'https://music.yandex.ru/album/1/track/2' };
  await request(memoryPath(0), 200, master, first, { image: png });
  await request(memoryPath(0), 409, master, { ...first, id: randomUUID() });
  await request(memoryPath(0), 400, master, { ...first, traitSlot: 2, trackUrl: 'bad' });
  const initialFiles = readdirSync(process.env.MEDIA_DIR!);
  await request(memoryPath(0), 409, master, { ...first, id: randomUUID() }, { image: png, audio });
  assert.deepEqual(readdirSync(process.env.MEDIA_DIR!), initialFiles);
  await request(admin + '/music.zip', 409, master);
  await request(memoryPath(0), 400, master, { ...first, version: 1 }, { audio: png });
  await request(memoryPath(0), 200, master, { ...first, version: 1 }, { audio });
  const otherSong = randomUUID();
  for (const [i, slot] of [[0, 2], [1, 1], [1, 2]]) {
    await request(memoryPath(i), 200, master, { ...first, id: i === 0 ? otherSong : randomUUID(),
      traitSlot: slot, name: 'Море', trackUrl: '' }, { audio });
  }
  const free = randomUUID(), item = randomUUID();
  await request(memoryPath(0), 200, master, { ...base, id: free, name: 'Комната', kind: 'free' }, { image: png });
  await request(memoryPath(0), 200, master, { ...base, id: item, name: 'Стол', kind: 'item', pin: '2468', itemNumber: '3' }, { image: png });
  const sceneData = { id: scene, name: 'Встреча', version: 0, members: people.map(characterId => ({ characterId, hint: '', body: characterId })) };
  await request(admin + '/scenes', 200, master, sceneData, Object.fromEntries(people.map(id => ['image-' + id, png])));
  const before = await draft();
  await request(admin + '/scenes', 200, master, { ...sceneData, name: 'В окне', version: 1 });
  const saved = await draft();
  type Entry = { id: string; imageFile: string; audioFile: string };
  const row = (id: string): Entry => saved.memories.find((m: Entry) => m.id === id);
  const images: string[] = people.map(id => saved.members.find((m: { characterId: string }) => m.characterId === id).imageFile);
  assert.deepEqual(new Set(images), new Set(before.members
    .filter((member: { sceneId: string }) => member.sceneId === scene)
    .map((member: Entry) => member.imageFile)));
  const cookies = await Promise.all([login(0), login(1)]);
  const getImage = (file: string, status: number, cookie = cookies[0]) => request(player + '/images/' + file, status, cookie);
  const openMusic = admin + '/music/' + first.id + '/open';
  const card = async (cookie: string) => (await request(player + '/card', 200, cookie)).json();
  const files = [row(first.id).imageFile, row(free).imageFile, row(item).imageFile, ...images];
  for (const file of files) {
    await getImage(file, 401, '');
    await getImage(file, 404);
    const response = await request(admin + '/images/' + file, 200, master);
    assert.equal(response.headers.get('Content-Type'), 'image/png');
    assert.deepEqual(await response.arrayBuffer(), await png.arrayBuffer());
  }
  await request(admin + '/music.zip', 401, cookies[0]);
  await request(admin + '/music.zip', 401, '');
  const archive = Buffer.from(await (await request(admin + '/music.zip', 200, master)).arrayBuffer());
  for (const name of ['1-1 У окна.wav', '1-2 Море.wav', '2-1 Море.wav', '2-2 Море.wav']) assert.ok(archive.includes(Buffer.from(name)));
  await request(openMusic, 409, master, { run });
  await request(admin + '/start', 200, master, { run });
  await request(openMusic, 401, cookies[0], {});
  await request(memoryPath(0), 409, master, { ...first, version: 2 }, { audio });
  const closed = await card(cookies[0]);
  assert.deepEqual(closed.entries.find((entry: Entry) => entry.id === first.id), {
    id: first.id, kind: 'music', name: 'Музыка · 1', hint: first.hint, itemNumber: null
  });
  assert.doesNotMatch(JSON.stringify(closed), /music\.yandex|У окна|audioFile|imageFile|trackUrl/);
  await getImage(row(free).imageFile, 200);
  for (const file of [row(item).imageFile, row(first.id).imageFile, ...images]) await getImage(file, 404);
  await request(player + '/memories/' + first.id + '/open', 404, cookies[0], { run, pin: '2468' });
  const [a, b] = await Promise.all([request(openMusic, 200, master, { run }), request(openMusic, 200, master, { run })]);
  assert.deepEqual(await a.json(), await b.json());
  const opened = await card(await login(0));
  assert.equal(opened.entries.find((m: Entry) => m.id === first.id).image, row(first.id).imageFile);
  assert.equal(opened.entries.find((m: Entry) => m.id === otherSong).body, undefined);
  await getImage(row(first.id).imageFile, 200);
  await getImage(row(first.id).audioFile, 404);
  await request(player + '/memories/' + item + '/open', 200, cookies[0], { run, pin: '2468' });
  await getImage(row(item).imageFile, 200);
  const scenePath = admin + '/scenes/' + scene;
  const openScene = scenePath + '/open';
  const closeScene = scenePath + '/close';
  await request(openScene, 200, master, { run, version: 2 });
  for (const [index, cookie] of cookies.entries()) {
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
    const cardEntry = (await card(cookie)).entries.find((entry: Entry) => entry.id === scene);
    assert.equal(cardEntry.body, people[index]);
    assert.equal(cardEntry.image, images[index]);
    await getImage(images[index], 200, cookie);
  }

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
  const beforeReset = await draft();
  const [firstReset, repeatedReset] = await Promise.all([
    request(reset, 200, master, { run }), request(reset, 200, master, { run })
  ]);
  assert.deepEqual(await firstReset.json(), { run: nextRun });
  assert.deepEqual(await repeatedReset.json(), { run: nextRun });
  const waiting = await draft();
  assert.deepEqual(waiting, {
    ...beforeReset, startedAt: null, run: nextRun,
    memories: beforeReset.memories.map((m: Entry) => ({ ...m, openedAt: null })),
    scenes: beforeReset.scenes.map((s: { id: string }) => ({ ...s, openedAt: null }))
  });
  assert.deepEqual(await card(cookies[0]), { status: 'waiting' });
  assert.deepEqual(await card(await login(1)), { status: 'waiting' });
  await request(player + '/images/' + row(free).imageFile, 404, cookies[0]);
  await request(player + '/images/' + images[0], 404, cookies[0]);
  await request(admin + '/music.zip', 200, master);

  await request(start, 409, master, { run });
  const newStart = await (await request(start, 200, master, { run: nextRun })).json();
  assert.notEqual(newStart.startedAt, beforeReset.startedAt);
  await request(openScene, 409, master, { run, version: 5 });
  await request(closeScene, 409, master, { run, version: 5 });
  await request(openMusic, 409, master, { run });
  await request(openItem, 400, cookies[0], { pin: '2468' });
  await request(openItem, 409, cookies[0], { run, pin: '2468' });
  await request(editItem, 409, master, { ...edit, version: 2, body: 'Запоздавшая правка' });
  const newCard = await card(cookies[0]);
  assert.equal(newCard.run, nextRun);
  assert.deepEqual(newCard.entries.filter((entry: { body?: string }) => entry.body !== undefined)
    .map((entry: Entry) => entry.id), [free]);
  await request(player + '/images/' + row(first.id).imageFile, 404, cookies[0]);
  const itemOpened = await (await request(openItem, 200, cookies[0], { run: nextRun, pin: '2468' })).json();
  assert.equal(itemOpened.body, edit.body);
  await request(reset, 200, master, { run });
  assert.deepEqual(await (await request(start, 200, master, { run: nextRun })).json(), newStart);
  assert.equal((await draft()).memories.find((entry: Entry) => entry.id === item).openedAt, itemOpened.openedAt);
}
