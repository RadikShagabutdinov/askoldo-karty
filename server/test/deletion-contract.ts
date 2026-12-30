import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import type { createApp } from '@server/app';

type Memory = { id: string; characterId: string; version: number; imageFile: string | null; audioFile: string | null };
type Scene = { id: string; version: number };
type Member = { sceneId: string; characterId: string; imageFile: string | null };
type Draft = { run: number; startedAt: string | null; people: { id: string; number: string }[];
  memories: Memory[]; scenes: Scene[]; members: Member[] };

export async function checkDeletionContract(app: Pick<ReturnType<typeof createApp>, 'request'>, master: string) {
  const { connection } = await import('@server/shared/db');
  const admin = '/api/admin/party';
  const player = '/api/player';
  const removed = randomUUID();
  const survivor = randomUUID();
  const code = '9876';
  const png = new File([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j9ioAAAAASUVORK5CYII=', 'base64')], 'фото.png');
  const wave = Buffer.alloc(46);
  wave.write('RIFF'); wave.writeUInt32LE(38, 4); wave.write('WAVEfmt ', 8);
  wave.writeUInt32LE(16, 16); wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22);
  wave.writeUInt32LE(8000, 24); wave.writeUInt32LE(16000, 28); wave.writeUInt16LE(2, 32);
  wave.writeUInt16LE(16, 34); wave.write('data', 36); wave.writeUInt32LE(2, 40);
  const audio = new File([wave], 'песня.wav');

  function fetchRecord(path: string, body?: object, cookie = master, files?: Record<string, File>) {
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
    return app.request(path, { method: body ? 'POST' : 'GET', headers, body: payload });
  }

  async function request(path: string, status: number, body?: object, cookie = master, files?: Record<string, File>) {
    const response = await fetchRecord(path, body, cookie, files);
    assert.equal(response.status, status, path + ' ' + await response.clone().text());
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    return response;
  }

  const draft = async (): Promise<Draft> => {
    const { serverNow, ...state } = await (await request(admin, 200)).json();
    return state;
  };
  const card = async (cookie: string) => (await request(player + '/card', 200, undefined, cookie)).json();
  const login = async (number: string) => (await request(player + '/login', 204, { number, code }, ''))
    .headers.get('set-cookie')!.split(';')[0];
  const mediaFiles = () => readdirSync(process.env.MEDIA_DIR!).sort();
  const zip = async () => Buffer.from(await (await request(admin + '/music.zip', 200)).arrayBuffer());
  const memoryPath = (owner: string) => admin + '/characters/' + owner + '/memories';
  const deleteMemoryPath = (owner: string, id: string) => memoryPath(owner) + '/' + id + '/delete';
  const deleteAudioPath = (owner: string, id: string) => memoryPath(owner) + '/' + id + '/audio/delete';
  const deleteCharacterPath = (id: string) => admin + '/characters/' + id + '/delete';
  const deleteScenePath = (id: string) => admin + '/scenes/' + id + '/delete';
  const sceneOrder = (value: Draft) => value.scenes.map(scene => scene.id);
  const hasEntry = (value: { entries: { id: string }[] }, id: string) => value.entries.some(entry => entry.id === id);
  const filesOf = (memory: Memory) => [memory.imageFile, memory.audioFile].filter((file): file is string => !!file);

  const initial = await draft();
  assert.ok(initial.startedAt, 'Проверку запрета удаления начинаем в активной партии.');
  let run = initial.run;
  const character = (id: string, number: string) => ({ id, run, version: 0, number, trait1: 'Гнев', trait2: 'Страх', code });
  await request(admin + '/characters', 200, character(removed, '98'));
  await request(admin + '/characters', 200, character(survivor, '99'));
  const removedCookie = await login('98');
  const survivorCookie = await login('99');
  const removedSecondCookie = await login('98');

  const base = { hint: 'Подсказка', body: 'Личный текст', pin: '', version: 0 };
  async function createMemory(owner: string, data: object, files: Record<string, File> = { image: png }) {
    const id = randomUUID();
    const record = { ...base, ...data, id, run };
    await request(memoryPath(owner), 200, record, master, files);
    return id;
  }
  const free = await createMemory(survivor, { kind: 'free', name: '01 Базовое' });
  const nextFree = await createMemory(survivor, { kind: 'free', name: '02 Свободное' });
  const item = await createMemory(survivor, { kind: 'item', name: 'Предмет', itemNumber: '98', pin: '9876' });
  const event = await createMemory(survivor, { kind: 'confirmation', name: 'Событие', confirmationPrompt: 'Видел?' });
  const song = await createMemory(survivor, { kind: 'music', name: 'DeleteSong60', traitSlot: 1,
    trackUrl: 'https://example.com/song' }, { image: png, audio });
  const fileOnly = await createMemory(survivor, { kind: 'music', name: 'KeepAudio60', traitSlot: 2 }, { image: png, audio });
  const removedFree = await createMemory(removed, { kind: 'free', name: 'Воспоминание удаляемого игрока' });
  const removedSong = await createMemory(removed, { kind: 'music', name: 'DeletePlayerSong60', traitSlot: 1 }, { image: png, audio });

  async function createScene(name: string, ids: string[]) {
    const id = randomUUID();
    await request(admin + '/scenes', 200, { id, run, version: 0, name,
      members: ids.map(characterId => ({ characterId, hint: name, body: characterId })) },
    master, Object.fromEntries(ids.map(characterId => ['image-' + characterId, png])));
    return id;
  }
  const shared = await createScene('Общая сцена удаления', [removed, survivor]);
  const individual = await createScene('Индивидуальная сцена удаления', [removed]);
  const deletedScene = await createScene('Удаляемая сцена', [removed, survivor]);
  const before = await draft();
  const memory = (id: string) => before.memories.find(memory => memory.id === id)!;
  const member = (sceneId: string, characterId: string) =>
    before.members.find(member => member.sceneId === sceneId && member.characterId === characterId)!;
  const deletionPaths = [
    deleteMemoryPath(survivor, free), deleteAudioPath(survivor, song),
    deleteCharacterPath(removed), deleteScenePath(deletedScene)
  ];
  const params = (version = 1) => ({ run, version });
  const beforeFiles = mediaFiles();
  for (const path of deletionPaths) {
    await request(path, 401, params(), '');
    await request(path, 401, params(), survivorCookie);
    await request(path, 409, params());
  }
  assert.deepEqual(await draft(), before);
  assert.deepEqual(mediaFiles(), beforeFiles);

  assert.deepEqual(await (await request(admin + '/reset', 200, { run })).json(), { run: run + 1 });
  run++;
  for (const path of deletionPaths) {
    await request(path, 409, { run: run - 1, version: 1 });
    await request(path, 409, params(2));
    await request(path, 400, { run, version: 0 });
  }
  await request(deleteMemoryPath(removed, free), 404, params());
  await request(deleteAudioPath(removed, song), 404, params());
  await request(deleteMemoryPath(survivor, randomUUID()), 404, params());
  await request(deleteScenePath(randomUUID()), 404, params());
  await request(deleteCharacterPath(randomUUID()), 404, params());
  await request(deleteAudioPath(survivor, fileOnly), 409, params());
  await request(deleteAudioPath(survivor, free), 409, params());
  assert.deepEqual(mediaFiles(), beforeFiles);

  const initialCard = await card(survivorCookie);
  assert.ok(hasEntry(initialCard, free));
  assert.ok(hasEntry(initialCard, item));
  assert.ok(hasEntry(initialCard, event));
  assert.ok(hasEntry(initialCard, deletedScene));
  assert.ok((await zip()).includes(Buffer.from('99-1 DeleteSong60.wav')));
  assert.ok((await zip()).includes(Buffer.from('98-1 DeletePlayerSong60.wav')));
  assert.ok((await zip()).includes(Buffer.from('99-2 KeepAudio60.wav')));
  const beforeAudio = (await draft()).memories.find(row => row.id === song)!;
  assert.deepEqual(await (await request(deleteAudioPath(survivor, song), 200, params())).json(), { id: song });
  assert.deepEqual((await draft()).memories.find(row => row.id === song),
    { ...beforeAudio, audioFile: null, version: beforeAudio.version + 1 });
  assert.ok(mediaFiles().includes(memory(song).audioFile!));
  assert.ok(mediaFiles().includes(memory(song).imageFile!));
  assert.ok(!(await zip()).includes(Buffer.from('99-1 DeleteSong60.wav')));
  assert.ok(hasEntry(await card(survivorCookie), song));
  await request(deleteMemoryPath(survivor, song), 409, params());

  await request(player + '/images/' + memory(free).imageFile, 200, undefined, survivorCookie);
  for (const id of [free, item, event, song]) {
    const version = id === song ? 2 : 1;
    assert.deepEqual(await (await request(deleteMemoryPath(survivor, id), 200, params(version))).json(), { id });
    assert.ok(!hasEntry(await card(survivorCookie), id));
    assert.ok(filesOf(memory(id)).every(file => mediaFiles().includes(file)));
    await request(deleteMemoryPath(survivor, id), 404, params(version));
  }
  await request(player + '/images/' + memory(free).imageFile, 404, undefined, survivorCookie);
  assert.equal((await card(survivorCookie)).entries.find((entry: { id: string }) => entry.id === nextFree).body, base.body);
  const newSong = await createMemory(survivor, { kind: 'music', name: 'NewSong60', traitSlot: 1 }, { audio });
  assert.ok((await zip()).includes(Buffer.from('99-1 NewSong60.wav')));
  const duplicate = await Promise.all([1, 2].map(() => fetchRecord(deleteMemoryPath(survivor, newSong), params())));
  assert.deepEqual(duplicate.map(response => response.status).sort(), [200, 404]);

  assert.deepEqual(await (await request(deleteScenePath(deletedScene), 200, params())).json(), { id: deletedScene });
  const afterScene = await draft();
  assert.deepEqual(sceneOrder(afterScene), sceneOrder(before).filter(id => id !== deletedScene));
  assert.ok(!afterScene.members.some(member => member.sceneId === deletedScene));
  for (const cookie of [removedCookie, survivorCookie]) assert.ok(!hasEntry(await card(cookie), deletedScene));
  for (const owner of [removed, survivor]) assert.ok(mediaFiles().includes(member(deletedScene, owner).imageFile!));
  await request(deleteScenePath(deletedScene), 404, params());

  assert.deepEqual(await (await request(deleteCharacterPath(removed), 200, params())).json(), { id: removed });
  const afterPlayer = await draft();
  assert.ok(!afterPlayer.people.some(person => person.id === removed));
  assert.ok(!afterPlayer.memories.some(memory => memory.characterId === removed));
  assert.ok(!afterPlayer.members.some(member => member.characterId === removed));
  assert.deepEqual(sceneOrder(afterPlayer), sceneOrder(afterScene));
  for (const id of [shared, individual]) {
    assert.equal(afterPlayer.scenes.find(scene => scene.id === id)!.version,
      afterScene.scenes.find(scene => scene.id === id)!.version + 1);
    assert.ok(mediaFiles().includes(member(id, removed).imageFile!));
  }
  assert.deepEqual(afterPlayer.members.filter(member => member.sceneId === shared), [member(shared, survivor)]);
  assert.ok(!afterPlayer.members.some(member => member.sceneId === individual));
  assert.ok(mediaFiles().includes(member(shared, survivor).imageFile!));
  assert.ok([...filesOf(memory(removedFree)), ...filesOf(memory(removedSong))].every(file => mediaFiles().includes(file)));
  assert.ok(!(await zip()).includes(Buffer.from('98-1 DeletePlayerSong60.wav')));
  assert.ok((await zip()).includes(Buffer.from('99-2 KeepAudio60.wav')));
  for (const cookie of [removedCookie, removedSecondCookie]) await request(player + '/card', 401, undefined, cookie);
  await request(admin + '/characters/' + removed + '/code', 404);
  assert.ok(!(await (await request(player + '/characters', 200, undefined, '')).json()).includes('98'));
  assert.equal((await connection`select 1 from player_session where character_id = ${removed}`).length, 0);
  assert.equal((await connection`select 1 from player_attempt where number = '98'`).length, 0);
  await request(player + '/login', 401, { number: '98', code }, '');
  await request(deleteCharacterPath(removed), 404, params());
  const replacement = randomUUID();
  await request(admin + '/characters', 200, character(replacement, '98'));
  assert.ok(await login('98'));

  const newMembers = [{ characterId: survivor, hint: '', body: 'Новый фрагмент' }];
  await request(admin + '/scenes', 409, { id: individual, run, version: 1, name: 'Устаревшая сцена', members: newMembers });
  await request(admin + '/scenes', 200, { id: individual, run, version: 2, name: 'Новая сцена', members: newMembers });
  assert.ok(hasEntry(await card(survivorCookie), individual));
  assert.ok(hasEntry(await card(survivorCookie), shared));
  await request(deleteScenePath(individual), 200, params(3));
  await request(deleteScenePath(shared), 200, params(2));
  await request(deleteCharacterPath(replacement), 200, params());

  const [startResponse, deletionResponse] = await Promise.all([
    fetchRecord(admin + '/start', { run }),
    fetchRecord(deleteMemoryPath(survivor, fileOnly), params())
  ]);
  assert.equal(startResponse.status, 200);
  assert.ok([200, 409].includes(deletionResponse.status));
  const started = await draft();
  assert.ok(started.startedAt);
  const deletionWon = deletionResponse.status === 200;
  assert.equal(started.memories.some(memory => memory.id === fileOnly), !deletionWon);
  assert.ok(filesOf(memory(fileOnly)).every(file => mediaFiles().includes(file)));
  await request(deleteCharacterPath(survivor), 409, params());
  await request(admin + '/reset', 200, { run });
  run++;

  await request(deleteCharacterPath(survivor), 200, params());
  assert.deepEqual(sceneOrder(await draft()), sceneOrder(initial));
  const { cleanupMedia } = await import('@server/shared/media');
  const pending = mediaFiles();
  await cleanupMedia();
  assert.deepEqual(mediaFiles(), pending);
  await cleanupMedia(new Date(Date.now() + 25 * 3600_000));
  const remaining = mediaFiles();
  for (const memory of before.memories.filter(row => row.characterId === survivor || row.characterId === removed)) {
    assert.ok(filesOf(memory).every(key => !remaining.includes(key)));
  }
  for (const fragment of before.members.filter(row => row.characterId === survivor || row.characterId === removed)) {
    assert.ok(!remaining.includes(fragment.imageFile!));
  }
}
