import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { checkCleanupContract } from './cleanup-contract';
import { checkVideoContract } from './video-contract';
import { checkMediaContract } from './media-contract';
import { checkDeletionContract } from './deletion-contract';
import { startTestDatabase } from './database';

const defaultWaitMessage = 'Кажется, твоя память ещё не работает так быстро. Сейчас ты не можешь вспомнить этот момент. Попробуй чуть позже.';
const customWaitMessage = 'Память ещё пробуждается.\nПопробуй чуть позже.';

test('Действующий HTTP-контракт', { timeout: 120_000 }, async t => {
  const stopDatabase = startTestDatabase();
  let closeConnection: (() => Promise<void>) | undefined;
  t.after(async () => {
    try { await closeConnection?.(); } finally { stopDatabase(); }
  });
  const { db, connection } = await import('@server/shared/db');
  closeConnection = () => connection.end({ timeout: 5 });
  const { createApp } = await import('@server/app');
  async function migrateThrough(lastIndex: number) {
    const previousMigrations = mkdtempSync(join(tmpdir(), 'askoldo-migrations-'));
    try {
      const journal = JSON.parse(readFileSync('./drizzle/meta/_journal.json', 'utf8'));
      journal.entries = journal.entries.filter((entry: { idx: number }) => entry.idx <= lastIndex);
      mkdirSync(join(previousMigrations, 'meta'));
      writeFileSync(join(previousMigrations, 'meta', '_journal.json'), JSON.stringify(journal));
      for (const entry of journal.entries) {
        copyFileSync('./drizzle/' + entry.tag + '.sql', join(previousMigrations, entry.tag + '.sql'));
      }
      await migrate(db, { migrationsFolder: previousMigrations });
    } finally {
      rmSync(previousMigrations, { recursive: true, force: true });
    }
  }

  await t.test('Миграция сохраняет открытые и просмотренные записи текущей партии', async () => {
    await migrateThrough(10);
    const [existing] = await connection<{ id: string; completion_message: string }[]>`select id, completion_message from party`;
    const restoredPerson = randomUUID();
    const untouchedPerson = randomUUID();
    const stage57Person = randomUUID();
    const readFree = randomUUID(), unreadFree = randomUUID(), openedItem = randomUUID();
    const readMusic = randomUUID(), allowedMusic = randomUUID(), readScene = randomUUID();
    const grantedSong = randomUUID(), confirmation = randomUUID();
    const dates = [1, 2, 3, 4, 5].map(minute => new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString());
    await connection`update party set started_at = ${dates[0]} where id = ${existing.id}`;
    await connection`insert into character (id, party_id, number) values
      (${restoredPerson}, ${existing.id}, '91'), (${untouchedPerson}, ${existing.id}, '92')`;
    await connection`insert into memory (id, character_id, kind, name, hint, body, viewed_at) values
      (${readFree}, ${restoredPerson}, 'free', 'Прочитанное', '', 'Текст', ${dates[0]}),
      (${unreadFree}, ${restoredPerson}, 'free', 'Непрочитанное', '', 'Текст', null)`;
    await connection`insert into memory (id, character_id, kind, name, hint, body, item_number, pin_hash, opened_at)
      values (${openedItem}, ${restoredPerson}, 'item', 'Предмет', '', '', '1', 'old-hash', ${dates[1]})`;
    await connection`insert into memory (id, character_id, kind, name, hint, body, trait_slot, opened_at, viewed_at) values
      (${readMusic}, ${restoredPerson}, 'music', 'Песня 1', '', 'Текст', 1, ${dates[1]}, ${dates[2]}),
      (${allowedMusic}, ${restoredPerson}, 'music', 'Песня 2', '', 'Текст', 2, ${dates[4]}, null)`;
    await connection`insert into scene (id, party_id, name, position, opened_at)
      values (${readScene}, ${existing.id}, 'Сцена', 1, ${dates[2]})`;
    await connection`insert into scene_member (party_id, scene_id, character_id, hint, body, viewed_at) values
      (${existing.id}, ${readScene}, ${restoredPerson}, '', 'Фрагмент', ${dates[3]}),
      (${existing.id}, ${readScene}, ${untouchedPerson}, '', 'Фрагмент', null)`;
    try {
      await migrateThrough(11);
      await connection`insert into character (id, party_id, number, last_memory_opened_at)
        values (${stage57Person}, ${existing.id}, '93', ${dates[4]})`;
      await connection`insert into memory (id, character_id, kind, name, hint, body, trait_slot, opened_at, player_opened_at)
        values (${grantedSong}, ${stage57Person}, 'music', 'Открытая песня', '', 'Текст', 1, ${dates[3]}, ${dates[4]})`;
      await connection`insert into memory (id, character_id, kind, name, hint, body, confirmation_prompt)
        values (${confirmation}, ${stage57Person}, 'confirmation', 'Событие', '', 'Текст', 'Ты заметил событие?')`;
      const before = await connection`select id, opened_at, player_opened_at, viewed_at, confirmation_prompt from memory order by id`;
      assert.ok(before.filter(row => row.id !== confirmation).every(row => row.confirmation_prompt === ''));
      const pendingGrant = before.find(row => row.id === allowedMusic)!;
      assert.equal(pendingGrant.player_opened_at, null);
      assert.ok(pendingGrant.opened_at !== null);
      const previousCharacterState = await connection`select id, last_memory_opened_at from character order by id`;
      await migrateThrough(12);
      const migratedSongs = await connection`select id, confirmation_prompt from memory order by id`;
      const existingCompletion = 'Прежнее настраиваемое сообщение о завершении.';
      await connection`update party set completion_message = ${existingCompletion} where id = ${existing.id}`;
      await migrateThrough(16);
      await connection`update character set pause_ends_at = last_memory_opened_at + interval '2 minutes' where id = ${restoredPerson}`;
      const linkedImage = randomUUID() + '.png';
      await connection`update memory set image_file = ${linkedImage} where id = ${readFree}`;
      await connection`update scene_member set image_file = ${linkedImage} where scene_id = ${readScene}`;
      await migrateThrough(18);
      const savedReply = randomUUID(), oldVideoKey = randomUUID() + '.mp4';
      await connection`update scene set name = 'Ранее выданное задание' where id = ${readScene}`;
      await connection`insert into video_task (party_id, scene_id, enabled, title, body, locked)
        values (${existing.id}, ${readScene}, true, 'Ранее выданное задание', 'Сохранённый текст', true)`;
      await connection`insert into video_reply (id, party_id, character_id, run, status, file_key, viewed_at)
        values (${savedReply}, ${existing.id}, ${restoredPerson}, 1, 'ready', ${oldVideoKey}, ${dates[4]})`;
      await migrate(db, { migrationsFolder: './drizzle' });
      const [oldTask] = await connection`select * from video_task where party_id = ${existing.id}`;
      assert.equal(oldTask.title, 'Ранее выданное задание');
      assert.equal(oldTask.body, 'Сохранённый текст');
      assert.equal(oldTask.legacy_scene_id, readScene);
      assert.equal(oldTask.scene_id, readScene);
      const [reply] = await connection`select file_key, viewed_at from video_reply where id = ${savedReply}`;
      assert.equal(reply.file_key, oldVideoKey);
      assert.equal(new Date(reply.viewed_at).toISOString(), dates[4]);
      const [refs] = await connection`select references_count from media_file where key = ${oldVideoKey}`;
      assert.equal(refs.references_count, 1);
      const [linked] = await connection`select references_count, detached_at from media_file where key = ${linkedImage}`;
      assert.deepEqual(linked, { references_count: 3, detached_at: null });
      const [settings] = await connection`select pause_minutes from party where id = ${existing.id}`;
      assert.equal(settings.pause_minutes, 5);
      const [migrated] = await connection`select * from character where id = ${restoredPerson}`;
      assert.equal('pause_ends_at' in migrated, false);
      const [legacyPin] = await connection`select pin_hash, pin_box from memory where id = ${openedItem}`;
      assert.deepEqual(legacyPin, { pin_hash: 'old-hash', pin_box: null });
      assert.deepEqual(await connection`select id, confirmation_prompt from memory order by id`, migratedSongs);
      const [messages] = await connection`select completion_message, opening_wait_message from party where id = ${existing.id}`;
      assert.deepEqual(messages, { completion_message: existingCompletion, opening_wait_message: defaultWaitMessage });
      const after = await connection`select id, opened_at, player_opened_at, viewed_at, confirmation_prompt from memory order by id`;
      assert.deepEqual(Array.from(after), before.map(row => ({ ...row,
        confirmation_prompt: [readMusic, allowedMusic, grantedSong].includes(row.id) ? 'Ты услышал свою песню?' : row.confirmation_prompt
      })));
      assert.deepEqual(await connection`select id, last_memory_opened_at from character order by id`, previousCharacterState);
      const personal = await connection`select id, position from memory where character_id = ${restoredPerson} order by position`;
      assert.deepEqual(personal.map(row => row.id), [unreadFree, readFree, openedItem, readMusic, allowedMusic]);
      const [slot] = await connection`select position from scene_member where character_id = ${restoredPerson}`;
      assert.equal(slot.position, 6);
      const [base] = await connection`select base_memory_id, base_fixed from character where id = ${restoredPerson}`;
      assert.deepEqual(base, { base_memory_id: unreadFree, base_fixed: true });
      const grants = await connection<{ id: string; player_opened_at: string | null }[]>`select id, player_opened_at from memory`;
      const asIso = (value: string | null | undefined) => value ? new Date(value).toISOString() : null;
      const opened = (id: string) => asIso(grants.find(row => row.id === id)?.player_opened_at);
      assert.equal(opened(readFree), dates[0]);
      assert.equal(opened(unreadFree), null);
      assert.equal(opened(openedItem), dates[1]);
      assert.equal(opened(readMusic), dates[2]);
      assert.equal(opened(allowedMusic), null);
      assert.equal(opened(grantedSong), dates[4]);
      const [musicPermission] = await connection<{ opened_at: string }[]>`select opened_at from memory where id = ${allowedMusic}`;
      assert.equal(asIso(musicPermission.opened_at), dates[4]);
      const members = await connection<{ character_id: string; opened_at: string | null }[]>`select character_id, opened_at from scene_member`;
      assert.equal(asIso(members.find(row => row.character_id === restoredPerson)?.opened_at), dates[3]);
      assert.equal(members.find(row => row.character_id === untouchedPerson)?.opened_at, null);
      const people = await connection<{ id: string; last_memory_opened_at: string | null }[]>`select id, last_memory_opened_at from character`;
      assert.equal(asIso(people.find(row => row.id === restoredPerson)?.last_memory_opened_at), dates[3]);
      assert.equal(people.find(row => row.id === untouchedPerson)?.last_memory_opened_at, null);
    } finally {
      await connection`update video_task set scene_id = null, legacy_scene_id = null, locked = false,
        title = 'Дополнительное воспоминание', body = 'Что вы хотите запомнить об этой встрече?' where party_id = ${existing.id}`;
      await connection`delete from scene_member where scene_id = ${readScene}`;
      await connection`delete from scene where id = ${readScene}`;
      await connection`delete from memory where character_id in (${restoredPerson}, ${stage57Person})`;
      await connection`delete from character where id in (${restoredPerson}, ${untouchedPerson}, ${stage57Person})`;
      await connection`update party set started_at = null, completion_message = ${existing.completion_message} where id = ${existing.id}`;
    }
  });
  await t.test('Очистка файлов использует последнюю привязку, выдерживает сутки и повторяет неудачные удаления', checkCleanupContract);
  const app = createApp();

  const cabinet = '/api/admin/cabinet';
  const draft = '/api/admin/party';
  const legacyMaster = '/api/admin/parties/';
  const [initialParty] = await connection<{ id: string; name: string; started_at: Date | null }[]>`select * from party`;
  const party = initialParty.id;
  const other = randomUUID();
  const person = randomUUID();
  const secondMember = randomUUID();
  const unassigned = randomUUID();
  const free = randomUUID();
  const item = randomUUID();
  const secondFree = randomUUID();
  const secondLater = randomUUID();
  const scene = randomUUID();
  const baseQuality = (name: string, slot: 1 | 2) => ({ name, source: 'base', slot });
  const sceneQuality = (name: string, sceneId = scene) => ({ name, source: 'scene', sceneId });
  const firstQualities = [baseQuality('Внимательность', 1), baseQuality('Терпение', 2)];
  const secondQualities = [baseQuality('Внимательность', 1), baseQuality('Смелость', 2)];
  const player = '/api/player';
  const open = player + '/memories/' + item + '/open';
  const openEntryPath = (kind: string, id: string) => player + '/entries/' + kind + '/' + id + '/open';
  const finishInterval = (characterId: string) => connection`update character set last_memory_opened_at = clock_timestamp() - interval '5 minutes' where id = ${characterId}`;
  const openEntry = (kind: string, id: string, version: number, cookie = playerCookie) =>
    request(openEntryPath(kind, id), 204, { run: 1, version }, cookie);
  const viewPath = (kind: string, id: string) => player + '/entries/' + kind + '/' + id + '/view';
  const sceneOpenPath = (sceneId: string) => draft + '/scenes/' + sceneId + '/open';
  const openScene = sceneOpenPath(scene);
  const closeScene = draft + '/scenes/' + scene + '/close';
  const closedSceneEntry = { id: scene, kind: 'scene', name: 'У окна', hint: 'Вспомните окно', itemNumber: null, viewedAt: null };
  const secondSceneEntry = { ...closedSceneEntry, hint: 'Вспомните разговор' };
  const masterCode = 'карта';
  const recoveredCode = 'сцена';
  const playerCode = '0007';
  const invalidPlayerCodes = ['123', '12345', '12a4', '12-3', ' 123', '1234\n', '１２３４', 1234, null, undefined];
  const pin = '0042';
  let masterCookie = '';
  let playerCookie = '';
  let otherCookie = '';

  async function request(path: string, status: number, body?: object, cookie = '') {
    const response = await app.request(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        ...(cookie && { Cookie: cookie }),
        ...(body !== undefined && { 'Content-Type': 'application/json' })
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    assert.equal(response.status, status, path + ' ' + await response.clone().text());
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    const json = status === 204 ? undefined : await response.json();
    return { response, json };
  }

  function session(response: Response, name: string) {
    const cookie = response.headers.get('Set-Cookie') ?? '';
    assert.match(cookie, new RegExp('^' + name + '=[a-f0-9]{64};'));
    for (const attribute of ['Max-Age=43200', 'Path=/', 'HttpOnly', 'Secure', 'SameSite=Strict']) {
      assert.ok(cookie.includes(attribute), attribute);
    }
    return cookie.split(';')[0];
  }

  async function memoryViewedAt(id: string) {
    const { json } = await request(draft, 200, undefined, masterCookie);
    return json.memories.find((memory: { id: string }) => memory.id === id).viewedAt;
  }

  async function playerViewedAt(id: string, cookie = playerCookie) {
    const { json } = await request(player + '/card', 200, undefined, cookie);
    return json.entries.find((entry: { id: string }) => entry.id === id).viewedAt;
  }

  async function sceneViewedAt(characterId: string) {
    const { json } = await request(draft, 200, undefined, masterCookie);
    return json.members.find((member: { sceneId: string; characterId: string }) =>
      member.sceneId === scene && member.characterId === characterId).viewedAt;
  }

  await t.test('HTTP, вход мастера и счётчик попыток', async () => {
    await request(cabinet, 401);
    await request(draft, 401, {});
    await request(legacyMaster + party, 401);
    const badType = await app.request('/api/login', { method: 'POST', body: '{}' });
    assert.equal(badType.status, 415);
    assert.deepEqual(await badType.json(), { error: 'Требуется JSON.' });
    assert.equal((await app.request('/api/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'x'.repeat(4096) })
    })).status, 413);
    await request('/api/login', 503, { code: masterCode });
    const invalidSetup = spawnSync('npm', ['run', 'admin:setup'], { input: 'коро\n', encoding: 'utf8' });
    assert.equal(invalidSetup.status, 1, invalidSetup.stderr);
    execFileSync('npm', ['run', 'admin:setup'], { input: masterCode + '\n', encoding: 'utf8' });
    masterCookie = session((await request('/api/login', 204, { code: masterCode })).response, '__Host-askoldo_session');
    assert.deepEqual((await request(cabinet, 200, undefined, masterCookie)).json, { title: 'Кабинет мастера' });
    for (let index = 0; index < 4; index++) await request('/api/login', 401, { code: 'wrong' });
    assert.equal((await request('/api/login', 429, { code: masterCode })).response.headers.get('Retry-After'), '60');
  });

  await t.test('Единственная партия, версии и состав', async () => {
    assert.equal(initialParty.name, 'тест2');
    assert.equal(initialParty.started_at, null);
    const { json: initial } = await request(draft, 200, undefined, masterCookie);
    assert.deepEqual((await request(player + '/characters', 200)).json, []);
    assert.equal(initial.name, 'тест2');
    assert.equal(initial.id, undefined);
    const legacy = await app.request(legacyMaster + party, { headers: { Cookie: masterCookie } });
    assert.equal(legacy.status, 302);
    assert.equal(legacy.headers.get('Location'), draft);
    await request(legacyMaster + other, 404, undefined, masterCookie);
    await assert.rejects(connection`insert into party (id, name) values (${other}, 'Другая партия')`,
      { code: '23505', constraint_name: 'single_party' });
    assert.equal((await app.request(draft, {
      method: 'POST', headers: { Cookie: masterCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: other, name: 'Другая партия' })
    })).status, 404);
    const tooLarge = await app.request(draft, {
      method: 'POST',
      headers: { Cookie: masterCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'x'.repeat(4 * 1024 * 1024) })
    });
    assert.equal(tooLarge.status, 413);
    assert.deepEqual(await tooLarge.json(), { error: 'Слишком большой объём текста для одного сохранения.' });
    assert.deepEqual((await request(draft + '/start', 409, { run: 1 }, masterCookie)).json, { error: 'Добавьте хотя бы одного персонажа.' });
    const baseCharacter = { id: person, run: 1, version: 0, number: '0007', trait1: 'Внимательность', trait2: '', code: playerCode };
    for (const code of invalidPlayerCodes) {
      await request(draft + '/characters', 400, { ...baseCharacter, code }, masterCookie);
    }
    await request(draft + '/characters', 200, baseCharacter, masterCookie);
    await request(draft + '/characters', 409, baseCharacter, masterCookie);
    assert.deepEqual((await request(draft + '/start', 409, { run: 1 }, masterCookie)).json.incomplete,
      [{ number: '7', fields: ['вторая черта'] }]);
    await request(draft + '/characters', 400, { ...baseCharacter, version: 1, code: 'abcd' }, masterCookie);
    await request(draft + '/characters', 200, { ...baseCharacter, version: 1, trait2: 'Терпение', code: '' }, masterCookie);
    const incomplete = { ...baseCharacter, id: unassigned, number: '18', trait2: 'Смелость', code: '' };
    await request(draft + '/characters', 200, incomplete, masterCookie);
    await request(draft + '/characters', 200, { ...baseCharacter, id: secondMember, number: '8', trait2: 'Смелость' }, masterCookie);
    assert.deepEqual((await request(player + '/characters', 200)).json, ['7', '8']);
    await request(draft + '/characters', 200, { ...incomplete, version: 1, code: playerCode }, masterCookie);
    assert.deepEqual((await request(player + '/characters', 200)).json, ['7', '8', '18']);
    assert.deepEqual((await request(draft + '/characters/' + person + '/code', 200, undefined, masterCookie)).json, { code: playerCode });
    await request(draft + '/characters/' + other + '/code', 404, undefined, masterCookie);
    const memories = draft + '/characters/' + person + '/memories';
    await request(memories, 200, { id: free, run: 1, version: 0, kind: 'free', name: 'Мелодия', hint: '', body: 'Свободный текст', pin: '' }, masterCookie);
    const secondMemories = draft + '/characters/' + secondMember + '/memories';
    await request(secondMemories, 200, { id: secondLater, run: 1, version: 0, kind: 'free', name: 'Ясность', hint: 'Позже', body: 'Второй текст', pin: '' }, masterCookie);
    await request(secondMemories, 200, { id: secondFree, run: 1, version: 0, kind: 'free', name: 'Начало', hint: '', body: 'Базовый текст второго игрока', pin: '' }, masterCookie);
    const previousKeys = ['memory/' + secondLater, 'memory/' + secondFree];
    await request(secondMemories + '/order', 200, { run: 1, previousKeys, entryKeys: [...previousKeys].reverse() }, masterCookie);
    await request(memories, 200, { id: item, run: 1, version: 0, kind: 'item', name: 'Ключ', hint: 'На столе', body: 'Личный предмет', itemNumber: '9', pin }, masterCookie);
    await request(draft + '/scenes', 200, { id: scene, run: 1, version: 0, name: 'У окна',
      members: [
        { characterId: person, hint: closedSceneEntry.hint, body: 'Личный фрагмент' },
        { characterId: secondMember, hint: secondSceneEntry.hint, body: 'Второй личный фрагмент' }
      ] }, masterCookie);
    const { json } = await request(draft, 200, undefined, masterCookie);
    assert.equal(json.people[0].version, 2);
    assert.equal(json.people[0].hasCode, true);
    assert.deepEqual(json.people[0].qualities, firstQualities);
    assert.equal('trait1' in json.people[0] || 'trait2' in json.people[0], false);
    assert.equal(json.members.find((member: { characterId: string }) => member.characterId === person).body, 'Личный фрагмент');
    assert.equal(json.scenes[0].openedAt, null);
    await request(openScene, 409, { run: 1, version: 1 }, masterCookie);
    await request(closeScene, 409, { run: 1, version: 1 }, masterCookie);
    await request(draft + '/scenes/' + scene + '/participants/' + person + '/quality', 409,
      { run: 1, version: 1, sceneVersion: 1, quality: 'Доверие' }, masterCookie);
    assert.equal(json.memories.find((memory: { id: string }) => memory.id === item).pin, pin);
    assert.doesNotMatch(JSON.stringify(json), /partyId|codeHash|codeBox|pinHash|pinBox|pinAttempts|pinWindowStart/);
  });

  await t.test('Мастер видит PIN предмета после сохранения и смены способа открытия', async () => {
    const memories = draft + '/characters/' + person + '/memories';
    const id = randomUUID();
    const save = (version: number, value: string, kind = 'item') => request(memories, 200,
      { id, run: 1, version, kind, name: 'Книга', itemNumber: '10', pin: value, hint: '', body: '' }, masterCookie);
    const read = async () => (await request(draft, 200, undefined, masterCookie)).json.memories
      .find((memory: { id: string }) => memory.id === id).pin;
    await save(0, '0005');
    assert.equal(await read(), '0005');
    const [stored] = await connection`select pin_box, pin_hash from memory where id = ${id}`;
    assert.ok(stored.pin_box && stored.pin_box !== '0005');
    await save(1, '');
    assert.equal(await read(), '0005');
    assert.deepEqual((await connection`select pin_box, pin_hash from memory where id = ${id}`)[0], stored);
    await save(2, '0088');
    assert.equal(await read(), '0088');
    await save(3, '', 'free');
    assert.equal(await read(), null);
    await request(memories + '/' + id + '/delete', 200, { run: 1, version: 4 }, masterCookie);
  });

  await t.test('Сеансы игроков, состояние ожидания и изоляция', async () => {
    const legacy = await app.request('/?party=' + party);
    assert.equal(legacy.status, 302);
    assert.equal(legacy.headers.get('Location'), '/');
    assert.equal(legacy.headers.get('Cache-Control'), 'no-store');
    const previousPlayerPage = await app.request('/play');
    assert.equal(previousPlayerPage.status, 302);
    assert.equal(previousPlayerPage.headers.get('Location'), '/');
    assert.equal(previousPlayerPage.headers.get('Cache-Control'), 'no-store');
    assert.equal((await app.request('/?party=' + other)).status, 404);
    assert.equal((await app.request('/?party=bad')).status, 404);
    await request(player + '/card', 401, undefined, masterCookie);
    const credentials = { number: '007', code: playerCode };
    for (const code of ['', ...invalidPlayerCodes]) {
      await request(player + '/login', 400, { ...credentials, code });
    }
    playerCookie = session((await request(player + '/login', 204, credentials)).response, '__Host-askoldo_player');
    otherCookie = session((await request(player + '/login', 204, { ...credentials, number: '8' })).response, '__Host-askoldo_player');
    for (const [cookie, baseId] of [[playerCookie, free], [otherCookie, secondFree]]) {
      const { json: card } = await request(player + '/card', 200, undefined, cookie);
      assert.equal(card.status, 'intro');
      assert.equal(card.openingWaitMessage, defaultWaitMessage);
      assert.deepEqual(card.entries.filter((entry: { body?: string }) => entry.body !== undefined)
        .map((entry: { id: string }) => entry.id), [baseId]);
    }
    await request(viewPath('free', secondFree), 204, { run: 1, version: 1 }, otherCookie);
    await request(viewPath('free', secondLater), 409, { run: 1, version: 1 }, otherCookie);
    await request(viewPath('free', secondFree), 404, { run: 1, version: 1 }, playerCookie);
    await request(cabinet, 401, undefined, playerCookie);
    await request(draft, 401, undefined, playerCookie);
    await request(draft + '/start', 401, { run: 1 }, playerCookie);
    assert.deepEqual((await request(open, 409, { run: 1, pin }, playerCookie)).json,
      { error: defaultWaitMessage, code: 'memory_wait' });
    await request(viewPath('item', item), 409, { run: 1, version: 1 }, playerCookie);
    for (let index = 0; index < 4; index++) await request(player + '/login', 401, { ...credentials, code: '9999' });
    assert.equal((await request(player + '/login', 429, credentials)).response.headers.get('Retry-After'), '60');
  });

  await t.test('Системные сообщения ожидания и завершения памяти', async () => {
    const path = draft + '/messages';
    const state = async () => (await request(draft, 200, undefined, masterCookie)).json;
    const before = await state();
    const completionMessage = 'Память полностью восстановлена.';
    const messages = { openingWaitMessage: customWaitMessage, completionMessage };
    const values = { run: 1, ...messages };
    assert.equal(before.openingWaitMessage, defaultWaitMessage);
    await request(path, 401, values);
    await request(path, 401, values, playerCookie);
    await request(path, 409, { ...values, run: 2 }, masterCookie);
    for (const field of ['openingWaitMessage', 'completionMessage'] as const) {
      for (const invalid of ['', '   ', null, 123, undefined, 'x'.repeat(4001)]) {
        await request(path, 400, { ...values, [field]: invalid }, masterCookie);
      }
    }
    assert.equal((await state()).openingWaitMessage, before.openingWaitMessage);
    assert.equal((await state()).completionMessage, before.completionMessage);
    const saved = await request(path, 200, { run: 1, openingWaitMessage: '  ' + customWaitMessage + ' ',
      completionMessage: '  ' + completionMessage + '\n' }, masterCookie);
    assert.deepEqual(saved.json, messages);
    assert.equal((await state()).openingWaitMessage, customWaitMessage);
    assert.equal((await state()).completionMessage, completionMessage);
    for (const cookie of [playerCookie, otherCookie]) {
      assert.equal((await request(player + '/card', 200, undefined, cookie)).json.openingWaitMessage, customWaitMessage);
    }
    assert.deepEqual((await request(open, 409, { run: 1, pin }, playerCookie)).json,
      { error: customWaitMessage, code: 'memory_wait' });
    assert.deepEqual((await request(openEntryPath('free', secondLater), 409, { run: 1, version: 1 }, otherCookie)).json,
      { error: customWaitMessage, code: 'memory_wait' });
  });

  await t.test('Конкурентный старт, закрытые тексты и правка по версии', async () => {
    const starts = await Promise.all(Array.from({ length: 3 }, () => request(draft + '/start', 200, { run: 1 }, masterCookie)));
    assert.ok(Number.isFinite(Date.parse(starts[0].json.startedAt)));
    assert.deepEqual(starts[1].json, starts[0].json);
    assert.deepEqual(starts[2].json, starts[0].json);
    assert.deepEqual((await request(draft + '/start', 200, { run: 1 }, masterCookie)).json, starts[0].json);
    const messagesPath = draft + '/messages';
    const currentMessages = (await request(draft, 200, undefined, masterCookie)).json;
    const updatedWaitMessage = 'Ещё рано вспоминать этот момент.';
    const editMessages = { run: 1, openingWaitMessage: updatedWaitMessage, completionMessage: currentMessages.completionMessage };
    await request(messagesPath, 200, editMessages, masterCookie);
    assert.equal((await request(player + '/card', 200, undefined, playerCookie)).json.openingWaitMessage, updatedWaitMessage);
    assert.deepEqual((await request(open, 409, { run: 1, pin }, playerCookie)).json,
      { error: updatedWaitMessage, code: 'memory_wait' });
    assert.notEqual((await request(open, 409, { run: 2, pin }, playerCookie)).json.code, 'memory_wait');
    await request(messagesPath, 200, { ...editMessages, openingWaitMessage: customWaitMessage }, masterCookie);
    await request(draft + '/characters', 409, { id: person, run: 1, version: 1, number: '7', trait1: '', trait2: '', code: '' }, masterCookie);
    const entry = draft + '/characters/' + person + '/entries/memory/' + item;
    const edit = { run: 1, version: 1, hint: 'Под столом', body: 'Новый личный текст' };
    assert.deepEqual((await request(entry, 200, edit, masterCookie)).json, { version: 2 });
    assert.deepEqual((await request(entry, 200, edit, masterCookie)).json, { version: 2 });
    await request(entry, 409, { ...edit, body: 'Старая версия' }, masterCookie);
    const intro = (await request(player + '/card', 200, undefined, playerCookie)).json;
    assert.equal(intro.status, 'intro');
    assert.deepEqual(intro.entries.filter((entry: { body?: string }) => entry.body !== undefined)
      .map((entry: { id: string }) => entry.id), [free]);
    const hiddenItem = intro.entries.find((entry: { id: string }) => entry.id === item);
    assert.equal(hiddenItem.name, '');
    assert.equal(hiddenItem.hint, '');
    assert.equal(hiddenItem.itemNumber, '9');
    assert.equal(hiddenItem.body, undefined);
    assert.equal((await request(player + '/card', 200, undefined, otherCookie)).json.status, 'intro');
    assert.deepEqual((await request(open, 409, { run: 1, pin }, playerCookie)).json,
      { error: customWaitMessage, code: 'memory_wait' });
    await request(viewPath('free', secondLater), 409, { run: 1, version: 1 }, otherCookie);
    // Move the disposable database clock reference across the real ten-minute threshold.
    await connection`update party set started_at = clock_timestamp() - interval '9 minutes 50 seconds'`;
    const beforeThreshold = (await request(player + '/card', 200, undefined, playerCookie)).json;
    assert.equal(beforeThreshold.status, 'intro');
    assert.deepEqual(beforeThreshold.entries.find((entry: { id: string }) => entry.id === item), hiddenItem);
    await connection`update party set started_at = clock_timestamp() - interval '10 minutes'`;
    const later = (await request(player + '/card', 200, undefined, otherCookie)).json;
    assert.equal(later.status, 'started');
    const laterMemory = later.entries.find((entry: { id: string }) => entry.id === secondLater);
    assert.equal(laterMemory.body, undefined);
    assert.equal(laterMemory.openable, true);
    assert.equal(laterMemory.openVersion, 1);
    assert.ok(Date.parse(later.nextOpenAt) > Date.parse(later.serverNow));
    const cooldown = await request(openEntryPath('free', secondLater), 409, { run: 1, version: 1 }, otherCookie);
    assert.deepEqual(cooldown.json, { error: customWaitMessage, code: 'memory_wait' });
    assert.ok(Number(cooldown.response.headers.get('Retry-After')) > 0);
    assert.ok(Number(cooldown.response.headers.get('Retry-After')) <= 300);
    assert.equal((await request(player + '/card', 200, undefined, playerCookie)).json.nextOpenAt, null);
    await finishInterval(secondMember);
    await openEntry('free', secondLater, 1, otherCookie);
    assert.equal((await request(player + '/card', 200, undefined, otherCookie)).json.entries
      .find((entry: { id: string }) => entry.id === secondLater).body, 'Второй текст');
    const { json } = await request(player + '/card', 200, undefined, playerCookie);
    const { serverNow, nextOpenAt, ...rest } = json;
    assert.ok(Number.isFinite(Date.parse(serverNow)));
    assert.equal(nextOpenAt, null);
    const entries = rest.entries.map(({ openable, openVersion, confirmationPrompt, ...entry }: Record<string, unknown>) => entry);
    assert.deepEqual({ ...rest, entries }, { status: 'started', run: 1, number: '7', qualities: firstQualities, videoTask: null, completionNotice: null, openingWaitMessage: customWaitMessage, entries: [
      { id: free, kind: 'free', name: 'Мелодия', hint: '', itemNumber: null, body: 'Свободный текст', viewVersion: 1, viewedAt: null,
        musicAssociations: { trait1: 'Внимательность', trait2: 'Терпение', associationUrl1: null,
          associationUrl2: null, associationVersion: 1, characterVersion: 2 } },
      { id: item, kind: 'item', name: 'Ключ', hint: 'Под столом', itemNumber: '9', viewedAt: null },
      closedSceneEntry
    ] });
  });

  await t.test('Регистрация просмотра свободного воспоминания', async () => {
    const receipt = { run: 1, version: 1 };
    const view = viewPath('free', free);
    assert.equal(await memoryViewedAt(free), null);
    await request(view, 401, receipt);
    await request(view, 401, receipt, masterCookie);
    await request(view, 404, receipt, otherCookie);
    await request(viewPath('free', randomUUID()), 404, receipt, playerCookie);
    await request(viewPath('unknown', free), 400, receipt, playerCookie);
    await request(view, 400, { run: 1 }, playerCookie);
    await request(view, 409, { ...receipt, version: 2 }, playerCookie);
    await request(view, 409, { ...receipt, run: 2 }, playerCookie);
    assert.equal(await memoryViewedAt(free), null);
    await Promise.all([request(view, 204, receipt, playerCookie), request(view, 204, receipt, playerCookie)]);
    const viewedAt = await memoryViewedAt(free);
    assert.ok(Number.isFinite(Date.parse(viewedAt)));
    assert.equal(await playerViewedAt(free), viewedAt);
    await request(view, 204, receipt, playerCookie);
    assert.equal(await memoryViewedAt(free), viewedAt);
    const edit = draft + '/characters/' + person + '/entries/memory/' + free;
    await request(edit, 200, { ...receipt, hint: '', body: 'Исправленный свободный текст' }, masterCookie);
    assert.equal(await memoryViewedAt(free), viewedAt);
    assert.equal(await playerViewedAt(free), viewedAt);
    await request(view, 409, receipt, playerCookie);
    await request(view, 204, { ...receipt, version: 2 }, playerCookie);
    assert.equal(await memoryViewedAt(free), viewedAt);
  });

  await t.test('Открытие сцены, отмена и повтор запросов', async () => {
    async function playerSession(number: string) {
      return session((await request(player + '/login', 204, { number, code: playerCode })).response, '__Host-askoldo_player');
    }
    async function scenesOnCard(cookie: string) {
      const { json } = await request(player + '/card', 200, undefined, cookie);
      return json.entries.filter((entry: { kind: string }) => entry.kind === 'scene')
        .map(({ openable, openVersion, confirmationPrompt, ...entry }: Record<string, unknown>) => entry);
    }
    const secondCookie = await playerSession('8');
    const unassignedCookie = await playerSession('18');
    const qualityPath = (characterId: string) => draft + '/scenes/' + scene + '/participants/' + characterId + '/quality';
    async function qualities(cookie: string, characterId: string) {
      const list = (await request(player + '/card', 200, undefined, cookie)).json.qualities;
      const { json } = await request(draft, 200, undefined, masterCookie);
      assert.deepEqual(json.people.find((person: { id: string }) => person.id === characterId).qualities, list);
      return list;
    }
    const quality = { run: 1, version: 1, sceneVersion: 2, quality: '  Доверие  ' };
    const opening = { run: 1, version: 1 };
    const closing = { run: 1, version: 2 };
    await request(openScene, 401, opening);
    await request(openScene, 401, opening, playerCookie);
    await request(closeScene, 401, closing, playerCookie);
    assert.match((await request(openScene, 400, { run: 1 }, masterCookie)).json.error, /Обновите страницу/);
    await request(closeScene, 400, { run: 1, version: '2' }, masterCookie);
    await request(sceneOpenPath(randomUUID()), 404, opening, masterCookie);
    assert.deepEqual(await scenesOnCard(playerCookie), [closedSceneEntry]);
    assert.deepEqual(await scenesOnCard(secondCookie), [secondSceneEntry]);
    assert.deepEqual(await scenesOnCard(unassignedCookie), []);
    const viewScene = viewPath('scene', scene);
    await request(viewScene, 409, opening, playerCookie);
    await request(qualityPath(person), 409, quality, masterCookie);

    const [first, concurrent] = await Promise.all([
      request(openScene, 200, opening, masterCookie), request(openScene, 200, opening, masterCookie)
    ]);
    const { openedAt } = first.json;
    assert.ok(Number.isFinite(Date.parse(openedAt)));
    assert.deepEqual(first.json, { openedAt });
    assert.deepEqual(concurrent.json, first.json);
    assert.deepEqual((await request(openScene, 200, opening, masterCookie)).json, first.json);
    assert.equal((await request(draft, 200, undefined, masterCookie)).json.scenes[0].openedAt, openedAt);
    assert.deepEqual(await scenesOnCard(playerCookie), [closedSceneEntry]);
    assert.deepEqual(await scenesOnCard(secondCookie), [secondSceneEntry]);
    await request(openEntryPath('scene', scene), 409, closing, playerCookie);
    await request(openEntryPath('scene', scene), 409, closing, secondCookie);
    await finishInterval(person);
    await openEntry('scene', scene, 2);
    assert.deepEqual(await scenesOnCard(secondCookie), [secondSceneEntry]);
    await finishInterval(secondMember);
    await openEntry('scene', scene, 2, secondCookie);
    assert.deepEqual(await scenesOnCard(playerCookie), [{ ...closedSceneEntry, body: 'Личный фрагмент', viewVersion: 2 }]);
    assert.deepEqual(await scenesOnCard(secondCookie), [{ ...secondSceneEntry, body: 'Второй личный фрагмент', viewVersion: 2 }]);
    assert.deepEqual(await scenesOnCard(unassignedCookie), []);
    assert.equal(await sceneViewedAt(person), null);
    assert.equal(await sceneViewedAt(secondMember), null);
    await request(qualityPath(person), 401, quality, playerCookie);
    await request(qualityPath(unassigned), 404, quality, masterCookie);
    await request(qualityPath(person), 400, { ...quality, quality: 'x'.repeat(257) }, masterCookie);
    const savedQuality = { quality: 'Доверие', version: 2 };
    assert.deepEqual((await request(qualityPath(person), 200, quality, masterCookie)).json, savedQuality);
    assert.deepEqual((await request(qualityPath(person), 200, quality, masterCookie)).json, savedQuality);
    await request(qualityPath(person), 409, { ...quality, quality: 'Устаревшее качество' }, masterCookie);
    await request(qualityPath(secondMember), 200, { ...quality, quality: 'Решительность' }, masterCookie);
    assert.deepEqual(await qualities(playerCookie, person), [...firstQualities, sceneQuality('Доверие')]);
    assert.deepEqual(await qualities(secondCookie, secondMember), [...secondQualities, sceneQuality('Решительность')]);
    assert.deepEqual(await qualities(unassignedCookie, unassigned), secondQualities);
    await request(viewScene, 404, closing, unassignedCookie);
    await request(viewScene, 204, closing, playerCookie);
    assert.ok(Number.isFinite(Date.parse(await sceneViewedAt(person))));
    assert.equal(await sceneViewedAt(secondMember), null);
    assert.equal(await playerViewedAt(scene), await sceneViewedAt(person));
    assert.equal(await playerViewedAt(scene, secondCookie), null);
    await request(viewScene, 204, closing, secondCookie);
    assert.ok(Number.isFinite(Date.parse(await sceneViewedAt(secondMember))));
    assert.equal(await playerViewedAt(scene, secondCookie), await sceneViewedAt(secondMember));

    const closures = await Promise.all([
      request(closeScene, 200, closing, masterCookie), request(closeScene, 200, closing, masterCookie)
    ]);
    for (const result of closures) assert.deepEqual(result.json, { openedAt: null });
    assert.equal(await sceneViewedAt(person), null);
    assert.equal(await sceneViewedAt(secondMember), null);
    await request(openScene, 409, opening, masterCookie);
    assert.deepEqual(await scenesOnCard(playerCookie), [closedSceneEntry]);
    assert.deepEqual(await scenesOnCard(secondCookie), [secondSceneEntry]);
    assert.deepEqual(await scenesOnCard(unassignedCookie), []);
    assert.deepEqual(await qualities(playerCookie, person), firstQualities);
    assert.deepEqual(await qualities(secondCookie, secondMember), secondQualities);

    const reopening = { run: 1, version: 3 };
    const reopened = (await request(openScene, 200, reopening, masterCookie)).json;
    assert.notEqual(reopened.openedAt, openedAt);
    assert.deepEqual((await request(openScene, 200, reopening, masterCookie)).json, reopened);
    await request(closeScene, 409, closing, masterCookie);
    const current = (await request(draft, 200, undefined, masterCookie)).json.scenes[0];
    assert.equal(current.version, 4);
    assert.equal(current.openedAt, reopened.openedAt);
    assert.deepEqual(await scenesOnCard(playerCookie), [closedSceneEntry]);
    await finishInterval(person);
    await openEntry('scene', scene, 4);
    await finishInterval(secondMember);
    await openEntry('scene', scene, 4, secondCookie);
    assert.deepEqual(await scenesOnCard(playerCookie), [{ ...closedSceneEntry, body: 'Личный фрагмент', viewVersion: 4 }]);
    assert.deepEqual(await qualities(playerCookie, person), [...firstQualities, sceneQuality('Доверие')]);
    assert.deepEqual(await qualities(secondCookie, secondMember), [...secondQualities, sceneQuality('Решительность')]);
    await request(qualityPath(person), 409, { ...quality, version: 2 }, masterCookie);
    await request(qualityPath(person), 200, { ...quality, sceneVersion: 4, version: 2, quality: 'Терпеливость' }, masterCookie);
    await request(qualityPath(secondMember), 200, { ...quality, sceneVersion: 4, version: 2, quality: '' }, masterCookie);
    assert.deepEqual(await qualities(playerCookie, person), [...firstQualities, sceneQuality('Терпеливость')]);
    assert.deepEqual(await qualities(secondCookie, secondMember), secondQualities);
    await request(viewScene, 409, closing, playerCookie);
    assert.equal(await sceneViewedAt(person), null);
    await request(viewScene, 204, { run: 1, version: 4 }, playerCookie);
    assert.ok(Number.isFinite(Date.parse(await sceneViewedAt(person))));
    assert.equal(await sceneViewedAt(secondMember), null);
  });

  await t.test('Качества нескольких сцен сохраняются при правке и очищаются при сбросе', async () => {
    const id = randomUUID();
    const data = { id, run: 1, version: 0, name: 'Ясный день', members: [person, secondMember]
      .map(characterId => ({ characterId, hint: '', body: 'Текст' })) };
    await request(draft + '/scenes', 200, data, masterCookie);
    await request(sceneOpenPath(id), 200, { run: 1, version: 1 }, masterCookie);
    const path = draft + '/scenes/' + id + '/participants/' + person + '/quality';
    await request(path, 200, { run: 1, version: 1, sceneVersion: 2, quality: 'Храбрость' }, masterCookie);
    await request(draft + '/scenes/' + id + '/participants/' + secondMember + '/quality', 200,
      { run: 1, version: 1, sceneVersion: 2, quality: 'Стойкость' }, masterCookie);
    await request(draft + '/scenes', 200, { ...data, version: 2, members: [{ ...data.members[0], body: 'Другой текст' }] }, masterCookie);
    await request(draft + '/scenes', 200, { ...data, version: 3 }, masterCookie);
    const { json } = await request(draft, 200, undefined, masterCookie);
    const restored = json.members.find((member: { sceneId: string; characterId: string }) => member.sceneId === id && member.characterId === secondMember);
    assert.equal(restored.quality, '');
    const qualities = [...firstQualities, sceneQuality('Терпеливость'), sceneQuality('Храбрость', id)];
    assert.deepEqual(json.people.find((character: { id: string }) => character.id === person).qualities, qualities);
    assert.deepEqual((await request(player + '/card', 200, undefined, playerCookie)).json.qualities,
      [...firstQualities, sceneQuality('Терпеливость')]);
    await finishInterval(person);
    await openEntry('scene', id, 4);
    assert.deepEqual((await request(player + '/card', 200, undefined, playerCookie)).json.qualities, qualities);
  });

  await t.test('Неверные PIN, лимит и повтор открытия', async () => {
    const viewItem = viewPath('item', item);
    const receipt = { run: 1, version: 2 };
    await request(viewItem, 409, receipt, playerCookie);
    await request(open, 404, { run: 1, pin }, otherCookie);
    await request(open, 400, { run: 1, pin: 42 }, playerCookie);
    const cooldown = await request(open, 409, { run: 1, pin }, playerCookie);
    assert.deepEqual(cooldown.json, { error: customWaitMessage, code: 'memory_wait' });
    assert.ok(Number(cooldown.response.headers.get('Retry-After')) > 0);
    await finishInterval(person);
    const attempts = await Promise.all(Array.from({ length: 5 }, () => request(open, 422, { run: 1, pin: '1234' }, playerCookie)));
    assert.deepEqual(attempts[0].json, { error: 'Неверный PIN. Проверьте цифры на наклейке.' });
    const limited = await request(open, 429, { run: 1, pin }, playerCookie);
    const delay = Number(limited.response.headers.get('Retry-After'));
    assert.ok(delay >= 1 && delay <= 60);
    await connection`update memory set pin_window_start = now() - interval '61 seconds' where id = ${item}`;
    const [first, repeated] = await Promise.all([request(open, 200, { run: 1, pin }, playerCookie), request(open, 200, { run: 1, pin }, playerCookie)]);
    assert.equal(first.json.body, 'Новый личный текст');
    assert.ok(Number.isFinite(Date.parse(first.json.openedAt)));
    assert.deepEqual(repeated.json, first.json);
    const { json } = await request(player + '/card', 200, undefined, playerCookie);
    assert.equal(json.entries[1].body, first.json.body);
    assert.equal(json.entries[1].viewVersion, receipt.version);
    assert.equal(json.entries[1].viewedAt, null);
    assert.equal(await memoryViewedAt(item), null);
    await request(viewItem, 204, receipt, playerCookie);
    assert.ok(Number.isFinite(Date.parse(await memoryViewedAt(item))));
    assert.equal(await playerViewedAt(item), await memoryViewedAt(item));
  });

  await t.test('Завершение памяти, системное сообщение и отметка мастера', async () => {
    const path = draft + '/completion-message';
    const read = player + '/completion-message/read';
    const message = 'Вы вспомнили всё!\nСообщите мастеру.';
    const run = 1;
    const card = async (cookie = playerCookie) => (await request(player + '/card', 200, undefined, cookie)).json;
    const isComplete = async (id: string) => (await request(draft, 200, undefined, masterCookie)).json.people
      .find((person: { id: string }) => person.id === id).memoryComplete;
    await request(path, 401, { run, message }, playerCookie);
    await request(path, 400, { run, message: '  ' }, masterCookie);
    await request(path, 409, { run: 2, message }, masterCookie);
    assert.deepEqual((await request(path, 200, { run, message }, masterCookie)).json, { message });
    assert.equal((await card()).completionNotice, null);
    assert.equal(await isComplete(person), false);
    assert.equal(await isComplete(unassigned), false);
    await request(read, 401, { run });
    await request(read, 409, { run }, playerCookie);
    const finalScene = (await card()).entries.find((entry: { name: string }) => entry.name === 'Ясный день');
    await request(viewPath('scene', finalScene.id), 204, { run, version: finalScene.viewVersion }, playerCookie);
    assert.deepEqual((await card()).completionNotice, { message, read: false });
    assert.equal(await isComplete(person), true);
    assert.equal(await isComplete(secondMember), false);
    assert.equal((await card(otherCookie)).completionNotice, null);
    await request(read, 409, { run }, otherCookie);
    await request(read, 409, { run: 2 }, playerCookie);
    await Promise.all([request(read, 204, { run }, playerCookie), request(read, 204, { run }, playerCookie)]);
    assert.deepEqual((await card()).completionNotice, { message, read: true });
    const editedMessage = 'Память восстановлена.';
    await request(path, 200, { run, message: editedMessage }, masterCookie);
    assert.deepEqual((await card()).completionNotice, { message: editedMessage, read: true });
    await request(closeScene, 200, { run, version: 4 }, masterCookie);
    assert.equal((await card()).completionNotice, null);
    assert.equal(await isComplete(person), false);
    await request(openScene, 200, { run, version: 5 }, masterCookie);
    assert.equal((await card()).completionNotice, null);
    await finishInterval(person);
    await openEntry('scene', scene, 6);
    await request(viewPath('scene', scene), 204, { run, version: 6 }, playerCookie);
    assert.deepEqual((await card()).completionNotice, { message: editedMessage, read: true });
    assert.equal(await isComplete(person), true);
  });

  await t.test('Подтверждение событий и общий пятиминутный интервал', async () => {
    const id = randomUUID();
    const second = randomUUID();
    const memoryPath = draft + '/characters/' + unassigned + '/memories';
    const prompt = 'Вы почувствовали запах кофе?';
    const editedPrompt = 'Вы нашли и понюхали кофе?';
    const memory = { id, run: 1, version: 0, kind: 'confirmation', name: 'Запах кофе',
      hint: 'Найдите кофе', body: 'Личный текст события', pin: '', confirmationPrompt: prompt };
    await request(memoryPath, 400, { ...memory, confirmationPrompt: '' }, masterCookie);
    await request(memoryPath, 200, memory, masterCookie);
    await request(memoryPath, 200, { ...memory, version: 1, confirmationPrompt: editedPrompt }, masterCookie);
    await request(memoryPath, 200, { ...memory, id: second, name: 'Звонок', confirmationPrompt: 'Вы услышали звонок?' }, masterCookie);
    const cookie = session((await request(player + '/login', 204, { number: '18', code: playerCode })).response, '__Host-askoldo_player');
    const card = async (currentCookie = cookie) => (await request(player + '/card', 200, undefined, currentCookie)).json;
    const entry = (data: { entries: { id: string; confirmationPrompt?: string; openable: boolean; body?: string }[] }, entryId: string) => data.entries.find(row => row.id === entryId)!;
    const prepared = await card();
    assert.equal(prepared.nextOpenAt, null);
    assert.equal(entry(prepared, id).confirmationPrompt, editedPrompt);
    assert.equal(entry(prepared, id).openable, true);
    assert.equal(entry(prepared, id).body, undefined);
    const versionFor = (entryId: string) => entryId === id ? 2 : 1;
    const grant = (entryId: string) => ({ run: 1, version: versionFor(entryId), confirmed: true });
    const path = openEntryPath('confirmation', id);
    await request(path, 401, grant(id));
    await request(path, 404, grant(id), playerCookie);
    await request(path, 409, { ...grant(id), version: 1 }, cookie);
    await request(path, 400, { run: 1, version: 2 }, cookie);
    await request(path, 400, { ...grant(id), confirmed: false }, cookie);
    await request(viewPath('confirmation', id), 409, { run: 1, version: 2 }, cookie);
    assert.equal(entry(await card(), id).body, undefined);
    const attempt = (entryId: string) => app.request(openEntryPath('confirmation', entryId), {
      method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify(grant(entryId))
    });
    const responses = await Promise.all([attempt(id), attempt(second)]);
    assert.deepEqual(responses.map(response => response.status).sort(), [204, 409]);
    const winning = responses[0].status === 204 ? id : second;
    const waiting = winning === id ? second : id;
    const after = await card();
    assert.equal(entry(after, winning).body, memory.body);
    assert.equal(entry(after, waiting).body, undefined);
    assert.ok(Date.parse(after.nextOpenAt) - Date.parse(after.serverNow) > 295_000);
    await request(openEntryPath('confirmation', winning), 204, grant(winning), cookie);
    await request(viewPath('confirmation', winning), 204, { run: 1, version: versionFor(winning) }, cookie);
    assert.equal((await card()).nextOpenAt, after.nextOpenAt);
    assert.equal((await card(otherCookie)).entries.find((row: { id: string }) => row.id === winning), undefined);
    await connection`update character set last_memory_opened_at = clock_timestamp() - interval '4 minutes 50 seconds' where id = ${unassigned}`;
    await request(openEntryPath('confirmation', waiting), 409, grant(waiting), cookie);
    await finishInterval(unassigned);
    await request(openEntryPath('confirmation', waiting), 204, grant(waiting), cookie);
    assert.equal(entry(await card(), waiting).body, memory.body);
  });

  const sceneOrderPath = draft + '/scenes/order';
  const readDraft = async () => (await request(draft, 200, undefined, masterCookie)).json;
  const orderedSceneIds = (state: { scenes: { id: string }[] }) => state.scenes.map(entry => entry.id);

  await t.test('Ручной порядок сцен, конфликты и сохранение прогресса', async () => {
    const previousIds = orderedSceneIds(await readDraft());
    const third = randomUUID();
    const newScene = { id: third, run: 1, version: 0, name: 'А начало', members: [{ characterId: unassigned, hint: '', body: 'Фрагмент' }] };
    await request(draft + '/scenes', 200, newScene, masterCookie);
    const initialIds = [...previousIds, third];
    assert.deepEqual(orderedSceneIds(await readDraft()), initialIds);
    await request(sceneOrderPath, 409, { run: 1, previousIds, sceneIds: [...previousIds].reverse() }, masterCookie);
    await request(draft + '/scenes', 200, { ...newScene, version: 1, name: 'А первая сцена' }, masterCookie);
    const before = await readDraft();
    assert.deepEqual(orderedSceneIds(before), initialIds);
    assert.deepEqual(before.scenes.map((entry: { position: number }) => entry.position), [1, 2, 3]);
    const beforeCard = (await request(player + '/card', 200, undefined, playerCookie)).json;
    const beforeSecondCard = (await request(player + '/card', 200, undefined, otherCookie)).json;
    const sceneIds = [initialIds[1], initialIds[0], third];
    const data = { run: 1, previousIds: initialIds, sceneIds };
    await request(sceneOrderPath, 401, data);
    await request(sceneOrderPath, 401, data, playerCookie);
    await request(sceneOrderPath, 400, { ...data, sceneIds: [initialIds[0], initialIds[0], third] }, masterCookie);
    await request(sceneOrderPath, 400, { ...data, sceneIds: [initialIds[0], initialIds[1], randomUUID()] }, masterCookie);
    await request(sceneOrderPath, 400, { ...data, sceneIds: [initialIds[0], initialIds[1]] }, masterCookie);
    await request(sceneOrderPath, 409, { ...data, run: 2 }, masterCookie);
    const alternate = [third, ...previousIds];
    const concurrent = await Promise.all([sceneIds, alternate].map(ids => app.request(sceneOrderPath, {
      method: 'POST', headers: { Cookie: masterCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...data, sceneIds: ids })
    })));
    assert.deepEqual(concurrent.map(response => response.status).sort(), [200, 409]);
    const winner = orderedSceneIds(await readDraft());
    assert.deepEqual(winner, concurrent[0].status === 200 ? sceneIds : alternate);
    await request(sceneOrderPath, 200, { ...data, previousIds: winner }, masterCookie);
    assert.deepEqual((await request(sceneOrderPath, 200, data, masterCookie)).json, { sceneIds });
    const after = await readDraft();
    const positions = new Map(sceneIds.map((id, index) => [id, index + 1]));
    assert.deepEqual(orderedSceneIds(after), sceneIds);
    for (const old of before.scenes) {
      assert.deepEqual(after.scenes.find((entry: { id: string }) => entry.id === old.id), { ...old, position: positions.get(old.id) });
    }
    const withoutPosition = ({ position, ...member }: { position: number }) => member;
    assert.deepEqual(after.members.map(withoutPosition), [...before.members]
      .sort((a, b) => positions.get(a.sceneId)! - positions.get(b.sceneId)!).map(withoutPosition));
    assert.deepEqual(after.memories, before.memories);
    for (const [cookie, card, characterId] of [[playerCookie, beforeCard, person], [otherCookie, beforeSecondCard, secondMember]] as const) {
      const reordered = (await request(player + '/card', 200, undefined, cookie)).json;
      const sceneEntries = card.entries.filter((entry: { kind: string }) => entry.kind === 'scene');
      const baseEntries = card.entries.filter((entry: { kind: string }) => entry.kind !== 'scene');
      assert.deepEqual(reordered.entries, [...baseEntries, ...sceneEntries.reverse()]);
      const baseQualities = card.qualities.filter((quality: { source: string }) => quality.source === 'base');
      const sceneQualities = card.qualities.filter((quality: { source: string }) => quality.source === 'scene');
      assert.deepEqual(reordered.qualities, [...baseQualities, ...sceneQualities.reverse()]);
      assert.deepEqual(after.people.find((entry: { id: string }) => entry.id === characterId).qualities, reordered.qualities);
      assert.equal(reordered.status, card.status);
      assert.deepEqual(reordered.completionNotice, card.completionNotice);
    }
  });

  await t.test('Изображения, музыка и сброс репетиции', async () => {
    const beforeResetOrder = orderedSceneIds(await readDraft());
    const { json } = await request(draft + '/reset', 200, { run: 1 }, masterCookie);
    const reset = (await request(draft, 200, undefined, masterCookie)).json;
    assert.equal(reset.completionMessage, 'Память восстановлена.');
    assert.equal(reset.openingWaitMessage, customWaitMessage);
    const resetPlayer = (await request(player + '/card', 200, undefined, playerCookie)).json;
    assert.equal(resetPlayer.openingWaitMessage, customWaitMessage);
    assert.equal(resetPlayer.nextOpenAt, null);
    await request(viewPath('free', free), 204, { run: json.run, version: 2 }, playerCookie);
    const resetWait = await request(open, 409, { run: json.run, pin }, playerCookie);
    assert.deepEqual(resetWait.json, { error: customWaitMessage, code: 'memory_wait' });
    assert.ok(reset.people.every((person: { memoryComplete: boolean }) => !person.memoryComplete));
    assert.ok((await connection`select completion_message_read from character`).every(row => !row.completion_message_read));
    assert.ok(reset.members.every((member: { quality: string }) => member.quality === ''));
    assert.deepEqual(reset.people.find((character: { id: string }) => character.id === person).qualities, firstQualities);
    assert.deepEqual(orderedSceneIds(reset), beforeResetOrder);
    const draftOrder = { run: json.run, previousIds: beforeResetOrder, sceneIds: [...beforeResetOrder].reverse() };
    await request(sceneOrderPath, 409, { ...draftOrder, run: 1 }, masterCookie);
    await request(sceneOrderPath, 200, draftOrder, masterCookie);
    assert.deepEqual(orderedSceneIds(await readDraft()), draftOrder.sceneIds);
    await request(draft + '/scenes/' + scene + '/participants/' + person + '/quality', 409,
      { run: 1, version: 3, sceneVersion: 4, quality: 'Запоздавшее качество' }, masterCookie);
    await checkMediaContract(app, masterCookie, json.run);
  });

  await t.test('Смена и восстановление пароля мастера', async () => {
    const password = '/api/admin/password';
    const newCode = 'игрок';
    const change = { currentCode: masterCode, newCode };
    await connection`update master set window_start = now() - interval '61 seconds'`;
    const secondCookie = session((await request('/api/login', 204, { code: masterCode })).response, '__Host-askoldo_session');
    const beforeParty = (await request(draft, 200, undefined, masterCookie)).json;
    const beforeCard = (await request(player + '/card', 200, undefined, playerCookie)).json;
    const [before] = await connection<{ code_hash: string }[]>`select code_hash from master`;
    await request(password, 401, change);
    await request(password, 401, change, playerCookie);
    await request(password, 400, {}, masterCookie);
    await request(password, 413, { ...change, newCode: 'x'.repeat(4096) }, masterCookie);
    for (const invalid of ['коро', '           x', 'x'.repeat(257), 'with\nnew-line', masterCode]) {
      await request(password, 400, { ...change, newCode: invalid }, masterCookie);
    }
    for (let index = 0; index < 4; index++) {
      await request(password, 422, { ...change, currentCode: 'wrong' }, masterCookie);
    }
    assert.equal((await request(password, 429, change, masterCookie)).response.headers.get('Retry-After'), '60');
    await request('/api/login', 429, { code: masterCode });
    assert.equal((await connection`select code_hash from master`)[0].code_hash, before.code_hash);
    await request(cabinet, 200, undefined, secondCookie);

    await connection`update master set window_start = now() - interval '61 seconds'`;
    const post = (path: string, body: object, cookie?: string) => app.request(path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) },
      body: JSON.stringify(body)
    });
    const [changed, repeated, oldLogin] = await Promise.all([
      post(password, change, masterCookie),
      post(password, change, masterCookie),
      post('/api/login', { code: masterCode })
    ]);
    const statuses = [changed.status, repeated.status];
    assert.equal(statuses.filter(status => status === 204).length, 1);
    assert.ok(statuses.every(status => [204, 409, 422].includes(status)));
    assert.ok(oldLogin.status === 204 || oldLogin.status === 401);
    if (oldLogin.status === 204) {
      await request(cabinet, 401, undefined, session(oldLogin, '__Host-askoldo_session'));
    }
    await request(cabinet, 200, undefined, masterCookie);
    await request(cabinet, 401, undefined, secondCookie);
    await request('/api/login', 401, { code: masterCode });
    const changedCookie = session((await request('/api/login', 204, { code: newCode })).response, '__Host-askoldo_session');
    const [after] = await connection<{ code_hash: string }[]>`select code_hash from master`;
    assert.match(after.code_hash, /^scrypt-v1\$/);
    assert.notEqual(after.code_hash, before.code_hash);

    const invalidReset = spawnSync('npm', ['run', 'admin:reset-password'], { input: 'коро\n', encoding: 'utf8' });
    assert.equal(invalidReset.status, 1, invalidReset.stderr);
    await request(cabinet, 200, undefined, changedCookie);
    execFileSync('npm', ['run', 'admin:setup'], { input: 'ignored-setup-code\n', encoding: 'utf8' });
    assert.equal((await connection`select code_hash from master`)[0].code_hash, after.code_hash);
    execFileSync('npm', ['run', 'admin:reset-password'], { input: recoveredCode + '\n', encoding: 'utf8' });
    await request(cabinet, 401, undefined, masterCookie);
    await request(cabinet, 401, undefined, changedCookie);
    await request('/api/login', 401, { code: newCode });
    masterCookie = session((await request('/api/login', 204, { code: recoveredCode })).response, '__Host-askoldo_session');
    const afterParty = await readDraft();
    assert.deepEqual(afterParty, { ...beforeParty, serverNow: afterParty.serverNow });
    const { serverNow: beforeNow, ...beforePlayerCard } = beforeCard;
    const { serverNow: afterNow, ...afterPlayerCard } = (await request(player + '/card', 200, undefined, playerCookie)).json;
    assert.deepEqual(afterPlayerCard, beforePlayerCard);
    assert.ok(Date.parse(afterNow) >= Date.parse(beforeNow));
    assert.deepEqual((await request(draft + '/characters/' + person + '/code', 200, undefined, masterCookie)).json,
      { code: playerCode });
  });

  await t.test('Удаление игроков, воспоминаний, музыки и сцен', async () => {
    await checkDeletionContract(app, masterCookie);
  });

  await t.test('Порядок персонажа, фиксация старта, музыка и сцены вне тройки', async () => {
    const { run } = await readDraft();
    const owner = randomUUID(), neighbor = randomUUID();
    const path = draft + '/characters/' + owner + '/memories';
    const orderPath = path + '/order';
    const post = (url: string, body: object, status = 200) => request(url, status, { run, ...body }, masterCookie);
    const login = async (number: string) => session((await request(player + '/login', 204, { number, code: playerCode })).response, '__Host-askoldo_player');
    for (const [id, number] of [[owner, '81'], [neighbor, '82']]) {
      await post(draft + '/characters', { id, number, version: 0, code: playerCode, trait1: 'Смелость', trait2: 'Покой' });
    }
    const cookie = await login('81'), otherPlayer = await login('82');
    const card = async (session = cookie) => (await request(player + '/card', 200, undefined, session)).json;
    type Entry = { id: string; kind: string; body?: string; openable: boolean; queued?: boolean; confirmationPrompt?: string };
    const ids = (state: { entries: Entry[] }, filter: (entry: Entry) => boolean) => state.entries.filter(filter).map(entry => entry.id);
    const visible = (state: { entries: Entry[] }) => ids(state, entry => entry.body !== undefined);
    const ready = (state: { entries: Entry[] }) => ids(state, entry => entry.openable);
    const openRequest = (kind: string, id: string, version: number, status: number) =>
      request(openEntryPath(kind, id), status, { run, version, confirmed: true }, cookie);
    const create = async (kind: string, name: string, fields: object = {}, url = path) => {
      const id = randomUUID();
      await post(url, { id, version: 0, kind, name, body: name, hint: 'Подсказка', pin: '', ...fields });
      return id;
    };
    const first = await create('free', 'Я');
    const next = await create('free', 'А');
    const song = await create('music', 'Песня', { traitSlot: 1 });
    const object = await create('item', 'Ключ', { itemNumber: '42', pin });
    const event = await create('confirmation', 'Событие', { confirmationPrompt: 'Видел?' });
    const extra = await create('free', 'Вторая запись');
    const shared = randomUUID(), second = randomUUID();
    const members = [owner, neighbor].map(characterId => ({ characterId, hint: 'Вспомни', body: characterId }));
    for (const id of [shared, second]) await post(draft + '/scenes', { id, version: 0, name: id, members });
    const otherPath = draft + '/characters/' + neighbor + '/memories';
    const otherBase = await create('free', 'Базовое', {}, otherPath);
    const otherNext = await create('free', 'Позже', {}, otherPath);
    const keys = (list: string[]) => list.map(id => (id === shared || id === second ? 'scene/' : 'memory/') + id);
    const change = (before: string[], after: string[]) => ({ previousKeys: keys(before), entryKeys: keys(after) });
    const original = [first, next, song, object, event, extra, shared, second];
    const chosen = [shared, next, song, object, first, second, event, extra];
    const order = [shared, first, song, object, next, second, event, extra];
    assert.deepEqual(visible(await card()), [first]);
    const associations = async (id: string, session = cookie) => {
      const entries = (await card(session)).entries.filter((entry: Entry) => 'musicAssociations' in entry);
      assert.deepEqual(entries.map((entry: Entry) => entry.id), [id]);
      return entries[0].musicAssociations;
    };
    const send = (id: string, values: object, status = 200, session = cookie) =>
      request(player + '/entries/free/' + id + '/music-associations', status, { run, ...values }, session);
    const initialLinks = await associations(first);
    assert.deepEqual(initialLinks, { trait1: 'Смелость', trait2: 'Покой', associationUrl1: null,
      associationUrl2: null, associationVersion: 1, characterVersion: 1 });
    const links = { ...initialLinks, associationUrl1: 'https://example.org/first', associationUrl2: '' };
    await send(first, links, 401, '');
    await send(first, links, 404, otherPlayer);
    await send(next, links, 404);
    for (const associationUrl2 of ['javascript:alert(1)', 'https://example.org/' + 'a'.repeat(2048)]) {
      await send(first, { ...links, associationUrl2 }, 400);
    }
    const submitted = (await send(first, links)).json;
    assert.equal(submitted.associationVersion, 2);
    assert.deepEqual((await send(first, links)).json, submitted);
    assert.equal((await associations(otherBase, otherPlayer)).associationUrl1, null);
    await post(draft + '/characters', { id: owner, number: '81', version: 1, code: '', trait1: 'Отвага', trait2: 'Покой' });
    await send(first, { ...submitted, associationUrl2: 'http://example.org/second' }, 409);
    const renamedLinks = await associations(first);
    assert.equal(renamedLinks.trait1, 'Отвага');
    assert.equal(renamedLinks.associationUrl1, links.associationUrl1);
    const competing = [chosen, order].map(list => app.request(orderPath, {
      method: 'POST', headers: { Cookie: masterCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ run, ...change(original, list) })
    }));
    const saved = await Promise.all(competing);
    assert.deepEqual(saved.map(response => response.status).sort(), [200, 409]);
    if (saved[0].status === 409) await post(orderPath, change(order, chosen));
    assert.deepEqual(visible(await card()), [next]);
    assert.deepEqual(await associations(next), renamedLinks);
    await send(first, renamedLinks, 404);
    await request(viewPath('free', next), 204, { run, version: 1 }, cookie);
    await post(orderPath, change(chosen, order));
    assert.deepEqual(visible(await card(await login('81'))), [next]);
    await post(orderPath, change(chosen, order));
    await post(orderPath, change(original, chosen), 409);
    await post(orderPath, change(order, order.slice(1)), 400);
    await post(orderPath, change(order, [...order.slice(1), extra]), 400);
    await post(orderPath, change([otherBase], [otherBase]), 409);
    await request(orderPath, 401, { run, ...change(order, chosen) }, cookie);
    const pause = draft + '/pause';
    const setPause = async (pauseMinutes: number) => {
      assert.deepEqual((await post(pause, { pauseMinutes })).json, { pauseMinutes });
      assert.equal((await readDraft()).pauseMinutes, pauseMinutes);
    };
    assert.equal((await readDraft()).pauseMinutes, 5);
    await request(pause, 401, { run, pauseMinutes: 0 }, cookie);
    const oldRoute = await app.request(draft + '/characters/' + owner + '/pause', {
      method: 'POST', headers: { Cookie: masterCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ run, action: 'clear' })
    });
    assert.equal(oldRoute.status, 404);
    for (const pauseMinutes of [-1, 61, 1.5, '2', null]) await post(pause, { pauseMinutes }, 400);
    await post(pause, { run: run + 1, pauseMinutes: 0 }, 409);
    await setPause(2);
    await post(draft + '/start', {});
    const secondUrl = 'http://example.org/second';
    const updatedLinks = (await send(next, { ...renamedLinks, associationUrl2: secondUrl })).json;
    await send(next, { ...renamedLinks, associationUrl2: 'https://example.org/stale' }, 409);
    assert.deepEqual(await associations(next, await login('81')), updatedLinks);
    const cleared = (await send(next, { ...updatedLinks, associationUrl1: '' })).json;
    assert.equal(cleared.associationUrl1, null);
    assert.equal(cleared.associationUrl2, secondUrl);
    await send(otherBase, { ...initialLinks, associationUrl1: 'https://example.org/other', associationUrl2: '' }, 200, otherPlayer);
    const players = (await readDraft()).people;
    assert.equal(players.find((p: { id: string }) => p.id === owner).associationUrl2, secondUrl);
    assert.equal(players.find((p: { id: string }) => p.id === neighbor).associationUrl1, 'https://example.org/other');
    await post(otherPath + '/order', change([shared, second, otherBase, otherNext], [otherNext, shared, otherBase, second]));
    assert.deepEqual(visible(await card(otherPlayer)), [otherBase]);
    await openRequest('scene', shared, 1, 409);
    await openRequest('music', song, 1, 409);
    await post(sceneOpenPath(shared), { version: 1 });
    await post(draft + '/music/' + song + '/open', { version: 1 });
    assert.deepEqual(ready(await card()), []);
    const initial = await readDraft();
    assert.equal(initial.pauseMinutes, 2);
    const ownerEnd = initial.people.find((p: { id: string }) => p.id === owner).nextOpenAt;
    assert.equal((await card()).nextOpenAt, ownerEnd);
    assert.ok(Date.parse(ownerEnd) - Date.parse(initial.serverNow) > 115_000);
    await request(viewPath('free', otherBase), 204, { run, version: 1 }, otherPlayer);
    const neighborEnd = (await card(otherPlayer)).nextOpenAt;
    await setPause(60);
    assert.equal(Date.parse((await card(await login('81'))).nextOpenAt), Date.parse(ownerEnd) + 58 * 60_000);
    assert.equal(Date.parse((await card(otherPlayer)).nextOpenAt), Date.parse(neighborEnd) + 58 * 60_000);
    await setPause(0);
    assert.equal((await card()).nextOpenAt, null);
    assert.equal((await card(otherPlayer)).nextOpenAt, null);
    await request(openEntryPath('free', first), 409, { run, version: 1 }, cookie);
    await openRequest('scene', shared, 2, 409);
    await openRequest('music', song, 1, 409);
    assert.equal((await card()).status, 'intro');
    await connection`update party set started_at = clock_timestamp() - interval '10 minutes'`;
    await connection`update character set last_memory_opened_at = clock_timestamp() - interval '3 minutes' where id = ${owner}`;
    await setPause(2);
    assert.equal((await card()).nextOpenAt, null);
    assert.ok((await card(otherPlayer)).nextOpenAt);
    await setPause(5);
    const resumed = await card();
    assert.ok(Date.parse(resumed.nextOpenAt) - Date.parse(resumed.serverNow) > 115_000);
    await openRequest('free', first, 1, 409);
    await setPause(2);
    const qualified = await card();
    assert.deepEqual(ready(qualified), [shared, first, song, object, event]);
    assert.deepEqual(ids(qualified, entry => !!entry.queued), [extra]);
    assert.deepEqual(ready(await card(otherPlayer)), [otherNext, shared]);
    const itemPath = player + '/memories/' + object + '/open';
    await openRequest('free', extra, 1, 409);
    const eventLast = [shared, first, song, object, next, second, extra, event];
    await post(orderPath, change(order, eventLast));
    await openRequest('confirmation', event, 1, 409);
    const itemLast = [shared, first, song, event, next, second, extra, object];
    await post(orderPath, change(eventLast, itemLast));
    await request(itemPath, 409, { run, pin: '9999' }, cookie);
    const [attempts] = await connection`select pin_attempts from memory where id = ${object}`;
    assert.equal(attempts.pin_attempts, 0);
    const moved = [object, event, extra, song, first, shared, next, second];
    await post(orderPath, change(itemLast, moved));
    const reordered = await card();
    assert.deepEqual(ready(reordered), [object, event, extra, song, shared]);
    assert.deepEqual(ids(reordered, entry => !!entry.queued), [first]);
    assert.ok(reordered.entries.find((entry: Entry) => entry.id === song).confirmationPrompt);
    const master = await readDraft();
    assert.equal(master.memories.find((entry: Entry) => entry.id === song).openable, true);
    assert.equal(master.members.find((entry: { characterId: string; sceneId: string }) =>
      entry.characterId === owner && entry.sceneId === shared).openable, true);
    await openRequest('scene', second, 1, 409);
    await request(viewPath('scene', shared), 409, { run, version: 2 }, cookie);
    await request(viewPath('music', song), 409, { run, version: 1 }, cookie);
    await request(openEntryPath('music', song), 400, { run, version: 1 }, cookie);
    await openRequest('scene', shared, 2, 204);
    const afterScene = await card();
    assert.ok(afterScene.nextOpenAt);
    assert.deepEqual(ready(afterScene), [object, event, extra, song]);
    await openRequest('music', song, 1, 409);
    assert.deepEqual(ready(await card(otherPlayer)), [otherNext, shared]);
    await post(draft + '/scenes/' + shared + '/close', { version: 2 });
    assert.deepEqual(ready(await card(otherPlayer)), [otherNext]);
    assert.deepEqual(visible(await card()), [next]);
    await setPause(0);
    await Promise.all([openRequest('music', song, 1, 204), openRequest('music', song, 1, 204)]);
    const afterSong = await card();
    assert.equal(afterSong.nextOpenAt, null);
    assert.deepEqual(ready(afterSong), [object, event, extra]);
    assert.deepEqual(ids(afterSong, entry => !!entry.queued), [first]);
    await request(itemPath, 422, { run, pin: '9999' }, cookie);
    assert.deepEqual(ready(await card()), [object, event, extra]);
    await openRequest('free', extra, 1, 204);
    assert.equal((await card()).nextOpenAt, null);
    await setPause(2);
    const fresh = await card();
    assert.ok(Date.parse(fresh.nextOpenAt) - Date.parse(fresh.serverNow) > 115_000);
    assert.deepEqual(ready(await card()), [object, event, first]);
    await openRequest('free', extra, 1, 204);
    await openRequest('confirmation', event, 1, 409);
    await connection`update character set last_memory_opened_at = clock_timestamp() - interval '2 minutes' where id = ${owner}`;
    const openings = await Promise.all([event, first].map(id => app.request(openEntryPath(id === event ? 'confirmation' : 'free', id), {
      method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ run, version: 1, confirmed: true })
    })));
    assert.deepEqual(openings.map(response => response.status).sort(), [204, 409]);
    const opened = openings[0].status === 204 ? event : first;
    const scenes = orderedSceneIds(await readDraft());
    const swapped = scenes.map(id => id === shared ? second : id === second ? shared : id);
    await post(sceneOrderPath, { previousIds: scenes, sceneIds: swapped });
    const finalOrder = [object, event, extra, song, first, second, next, shared];
    assert.deepEqual(ids(await card(), () => true), finalOrder);
    assert.deepEqual(visible(await card()), finalOrder.filter(id => [extra, song, next, opened].includes(id)));
    assert.deepEqual(await associations(next), cleared);
    await send(extra, cleared, 404);
    await post(path, { id: next, version: 1, kind: 'confirmation', name: 'Событие', confirmationPrompt: 'Слышал?', hint: '', body: 'Текст', pin: '' });
    assert.deepEqual(visible(await card()), finalOrder.filter(id => [extra, song, opened].includes(id)));
    await post(draft + '/reset', {});
    assert.equal((await readDraft()).pauseMinutes, 5);
    assert.equal((await card()).nextOpenAt, null);
    const [resetTimes] = await connection`select last_memory_opened_at from character where id = ${owner}`;
    assert.equal(resetTimes.last_memory_opened_at, null);
    assert.deepEqual(ids(await card(), () => true), finalOrder);
    assert.deepEqual(visible(await card()), [extra]);
    assert.deepEqual(visible(await card(otherPlayer)), [otherNext]);
    assert.equal((await associations(extra)).associationUrl2, null);
    assert.equal((await associations(otherNext, otherPlayer)).associationUrl1, null);
    await send(extra, links, 409);
    await request(orderPath, 409, { run, ...change(finalOrder, moved) }, masterCookie);
  });

  await t.test('Видеоответы 18 игроков, просмотр мастерами и очистка после сброса', () => checkVideoContract(app, masterCookie));

  await t.test('Выход и истёкшие сеансы', async () => {
    const left = await request(player + '/logout', 204, {}, playerCookie);
    assert.match(left.response.headers.get('Set-Cookie') ?? '', /^__Host-askoldo_player=;/);
    await request(player + '/card', 401, undefined, playerCookie);
    await connection`update player_session set expires_at = now() - interval '1 second'`;
    await request(player + '/card', 401, undefined, otherCookie);
    const logout = '/api/admin/logout';
    await request(logout, 204, {}, masterCookie);
    await request(cabinet, 401, undefined, masterCookie);
    await connection`update master set window_start = now() - interval '61 seconds'`;
    const newCookie = session((await request('/api/login', 204, { code: recoveredCode })).response, '__Host-askoldo_session');
    await connection`update master_session set expires_at = now() - interval '1 second'`;
    await request(cabinet, 401, undefined, newCookie);
  });
});
