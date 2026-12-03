import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { startTestDatabase } from './database';

test('Действующий HTTP-контракт', { timeout: 60_000 }, async t => {
  const stopDatabase = startTestDatabase();
  let closeConnection: (() => Promise<void>) | undefined;
  t.after(async () => {
    try { await closeConnection?.(); } finally { stopDatabase(); }
  });
  const { db, connection, master } = await import('../shared/db');
  closeConnection = () => connection.end({ timeout: 5 });
  const { createApp } = await import('../app');
  const { hashCode } = await import('../shared/codes');
  await migrate(db, { migrationsFolder: './drizzle' });
  const app = createApp();

  const cabinet = '/api/admin/cabinet';
  const parties = '/api/admin/parties';
  const party = randomUUID();
  const other = randomUUID();
  const person = randomUUID();
  const otherPerson = randomUUID();
  const free = randomUUID();
  const item = randomUUID();
  const scene = randomUUID();
  const draft = parties + '/' + party;
  const player = '/api/player/parties/' + party;
  const otherPlayer = '/api/player/parties/' + other;
  const open = player + '/memories/' + item + '/open';
  const masterCode = 'test-master-code';
  const playerCode = 'test-player-code';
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

  await t.test('HTTP, вход мастера и счётчик попыток', async () => {
    await request(cabinet, 401);
    await request(parties, 401, {});
    const badType = await app.request('/api/login', { method: 'POST', body: '{}' });
    assert.equal(badType.status, 415);
    assert.deepEqual(await badType.json(), { error: 'Требуется JSON.' });
    assert.equal((await app.request('/api/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'x'.repeat(4096) })
    })).status, 413);
    await request('/api/login', 503, { code: masterCode });
    await db.insert(master).values({ codeHash: await hashCode(masterCode) });
    masterCookie = session((await request('/api/login', 204, { code: masterCode })).response, '__Host-askoldo_session');
    assert.deepEqual((await request(cabinet, 200, undefined, masterCookie)).json, { title: 'Кабинет мастера' });
    for (let index = 0; index < 4; index++) await request('/api/login', 401, { code: 'wrong' });
    assert.equal((await request('/api/login', 429, { code: masterCode })).response.headers.get('Retry-After'), '60');
  });

  await t.test('Подготовка двух партий, версии и состав', async () => {
    for (const [id, name] of [[party, 'Основная партия'], [other, 'Другая партия']]) {
      assert.deepEqual((await request(parties, 200, { id, name }, masterCookie)).json, { id });
    }
    assert.equal((await request(parties, 200, undefined, masterCookie)).json.length, 2);
    const tooLarge = await app.request(parties, {
      method: 'POST',
      headers: { Cookie: masterCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'x'.repeat(4 * 1024 * 1024) })
    });
    assert.equal(tooLarge.status, 413);
    assert.deepEqual(await tooLarge.json(), { error: 'Слишком большой объём текста для одного сохранения.' });
    assert.deepEqual((await request(draft + '/start', 409, {}, masterCookie)).json, { error: 'Добавьте хотя бы одного персонажа.' });
    const baseCharacter = { id: person, version: 0, number: '0007', trait1: 'Внимательность', trait2: '', code: playerCode };
    await request(draft + '/characters', 200, baseCharacter, masterCookie);
    await request(draft + '/characters', 409, baseCharacter, masterCookie);
    assert.deepEqual((await request(draft + '/start', 409, {}, masterCookie)).json.incomplete,
      [{ number: '7', fields: ['вторая черта'] }]);
    await request(draft + '/characters', 200, { ...baseCharacter, version: 1, trait2: 'Терпение', code: '' }, masterCookie);
    await request(parties + '/' + other + '/characters', 200,
      { ...baseCharacter, id: otherPerson, trait2: 'Смелость' }, masterCookie);
    assert.deepEqual((await request(draft + '/characters/' + person + '/code', 200, undefined, masterCookie)).json, { code: playerCode });
    await request(draft + '/characters/' + otherPerson + '/code', 404, undefined, masterCookie);
    const memories = draft + '/characters/' + person + '/memories';
    await request(memories, 200, { id: free, version: 0, kind: 'free', name: 'Мелодия', hint: '', body: 'Свободный текст', pin: '' }, masterCookie);
    await request(memories, 200, { id: item, version: 0, kind: 'item', name: 'Ключ', hint: 'На столе', body: 'Личный предмет', itemNumber: '9', pin }, masterCookie);
    await request(draft + '/scenes', 200, { id: scene, version: 0, name: 'У окна',
      members: [{ characterId: person, hint: 'Вспомните окно', body: 'Личный фрагмент' }] }, masterCookie);
    const { json } = await request(draft, 200, undefined, masterCookie);
    assert.equal(json.people[0].version, 2);
    assert.equal(json.people[0].hasCode, true);
    assert.equal(json.members[0].body, 'Личный фрагмент');
    assert.doesNotMatch(JSON.stringify(json), /codeHash|codeBox|pinHash|pinAttempts|pinWindowStart/);
  });

  await t.test('Сеансы игроков, состояние ожидания и изоляция', async () => {
    await request('/api/player/parties/bad/card', 404);
    await request(player + '/card', 401, undefined, masterCookie);
    const credentials = { number: '007', code: playerCode };
    playerCookie = session((await request(player + '/login', 204, credentials)).response, '__Host-askoldo_player');
    otherCookie = session((await request(otherPlayer + '/login', 204, credentials)).response, '__Host-askoldo_player');
    assert.deepEqual((await request(player + '/card', 200, undefined, playerCookie)).json, { status: 'waiting' });
    await request(otherPlayer + '/card', 401, undefined, playerCookie);
    await request(player + '/card', 401, undefined, otherCookie);
    await request(cabinet, 401, undefined, playerCookie);
    await request(open, 409, { pin }, playerCookie);
    for (let index = 0; index < 4; index++) await request(player + '/login', 401, { ...credentials, code: 'wrong' });
    assert.equal((await request(player + '/login', 429, credentials)).response.headers.get('Retry-After'), '60');
  });

  await t.test('Конкурентный старт, закрытые тексты и правка по версии', async () => {
    const starts = await Promise.all(Array.from({ length: 3 }, () => request(draft + '/start', 200, {}, masterCookie)));
    assert.ok(Number.isFinite(Date.parse(starts[0].json.startedAt)));
    assert.deepEqual(starts[1].json, starts[0].json);
    assert.deepEqual(starts[2].json, starts[0].json);
    assert.deepEqual((await request(draft + '/start', 200, {}, masterCookie)).json, starts[0].json);
    await request(draft + '/characters', 409, { id: person, version: 2, number: '7', trait1: '', trait2: '', code: '' }, masterCookie);
    const entry = draft + '/characters/' + person + '/entries/memory/' + item;
    const edit = { version: 1, hint: 'Под столом', body: 'Новый личный текст' };
    assert.deepEqual((await request(entry, 200, edit, masterCookie)).json, { version: 2 });
    assert.deepEqual((await request(entry, 200, edit, masterCookie)).json, { version: 2 });
    await request(entry, 409, { ...edit, body: 'Старая версия' }, masterCookie);
    const { json } = await request(player + '/card', 200, undefined, playerCookie);
    assert.deepEqual(json, { status: 'started', number: '7', trait1: 'Внимательность', trait2: 'Терпение', entries: [
      { id: free, kind: 'free', name: 'Мелодия', hint: '', itemNumber: null, body: 'Свободный текст' },
      { id: item, kind: 'item', name: 'Ключ', hint: 'Под столом', itemNumber: '9' },
      { id: scene, kind: 'scene', name: 'У окна', hint: 'Вспомните окно', itemNumber: null }
    ] });
  });

  await t.test('Неверные PIN, лимит и повтор открытия', async () => {
    await request(open, 401, { pin }, otherCookie);
    await request(open, 400, { pin: 42 }, playerCookie);
    const attempts = await Promise.all(Array.from({ length: 5 }, () => request(open, 422, { pin: '1234' }, playerCookie)));
    assert.deepEqual(attempts[0].json, { error: 'Неверный PIN. Проверьте цифры на наклейке.' });
    const limited = await request(open, 429, { pin }, playerCookie);
    const delay = Number(limited.response.headers.get('Retry-After'));
    assert.ok(delay >= 1 && delay <= 60);
    await connection`update memory set pin_window_start = now() - interval '61 seconds' where id = ${item}`;
    const [first, repeated] = await Promise.all([request(open, 200, { pin }, playerCookie), request(open, 200, { pin }, playerCookie)]);
    assert.equal(first.json.body, 'Новый личный текст');
    assert.ok(Number.isFinite(Date.parse(first.json.openedAt)));
    assert.deepEqual(repeated.json, first.json);
    assert.equal((await request(player + '/card', 200, undefined, playerCookie)).json.entries[1].body, first.json.body);
  });

  await t.test('Выход и истёкшие сеансы', async () => {
    const left = await request(player + '/logout', 204, {}, playerCookie);
    assert.match(left.response.headers.get('Set-Cookie') ?? '', /^__Host-askoldo_player=;/);
    await request(player + '/card', 401, undefined, playerCookie);
    await connection`update player_session set expires_at = now() - interval '1 second'`;
    await request(otherPlayer + '/card', 401, undefined, otherCookie);
    const logout = '/api/admin/logout';
    await request(logout, 204, {}, masterCookie);
    await request(cabinet, 401, undefined, masterCookie);
    await connection`update master set window_start = now() - interval '61 seconds'`;
    const newCookie = session((await request('/api/login', 204, { code: masterCode })).response, '__Host-askoldo_session');
    await connection`update master_session set expires_at = now() - interval '1 second'`;
    await request(cabinet, 401, undefined, newCookie);
  });
});
