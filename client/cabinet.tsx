import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Button, Field } from './controls';
import { endpoint, go, partyPath, request, type Character, type Draft, type Party } from './draft-api';
import { Area, Back, CharacterForm, MemoryForm, SaveForm, SceneForm } from './draft-forms';
import { useRefresh } from './refresh';

function Load<T>({ url, poll, children }: {
  url: string; poll?: (value: T) => boolean; children: (value: T, refresh: () => Promise<void>) => ReactNode;
}) {
  const load = useCallback(() => request<T>(url), [url]);
  const { value, error, refresh } = useRefresh(load, poll ?? false);
  return <>
    {error && <div className="connection">
      <p className="message" role="alert">{error}</p>
      <Button className="secondary" onClick={refresh}>Повторить</Button>
      {!value && <Back path="/">К списку партий</Back>}
    </div>}
    {value ? children(value, refresh) : !error && <p role="status">Загружаем…</p>}
  </>;
}

function Row({ path, title, detail }: { path: string; title: string; detail?: string }) {
  return <a className="list-row" href={'#' + path}><span>{title}{detail && <small>{detail}</small>}</span><span aria-hidden="true">›</span></a>;
}

function Parties({ parties }: { parties: Party[] }) {
  const [id] = useState(() => crypto.randomUUID());
  return <>
    <h1>Мои партии</h1>
    <section className="rows">{parties.map(p => <Row key={p.id} path={partyPath(p.id)} title={p.name} detail={p.startedAt ? 'Партия началась' : 'Черновик'} />)}
      {!parties.length && <p>У вас пока нет партий.</p>}
    </section>
    <SaveForm label="Создать партию" save={async data => {
      await request(endpoint, { id, name: data.get('name') });
      go(partyPath(id));
    }}>
      <Field label="Название новой партии" required maxLength={256} name="name" />
    </SaveForm>
  </>;
}

function PlayerLink({ partyId }: { partyId: string }) {
  const [copied, setCopied] = useState('');
  const link = new URL('/', location.origin);
  link.searchParams.set('party', partyId);
  return <details className="share"><summary>Ссылка для игроков</summary>
    <Field label="Общая ссылка партии" readOnly value={link.href} onFocus={e => e.target.select()} />
    <Button className="secondary" onClick={async () => {
      try { await navigator.clipboard.writeText(link.href); setCopied('Ссылка скопирована.'); }
      catch { setCopied('Выделите и скопируйте ссылку из поля.'); }
    }}>Скопировать ссылку</Button><span role="status">{copied}</span>
  </details>;
}

type Incomplete = { number: string; fields: string[] };

function Dashboard({ draft, refresh, startPending, setStartPending }: {
  draft: Draft; refresh: () => Promise<void>; startPending: boolean; setStartPending: (value: boolean) => void;
}) {
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [incomplete, setIncomplete] = useState<Incomplete[]>([]);
  const visible = draft.people.filter(p => p.number.includes(filter.trim()));
  const base = partyPath(draft.id);

  async function start() {
    setBusy(true);
    setError('');
    setIncomplete([]);
    setStartPending(true);
    try {
      await request(endpoint + '/' + draft.id + '/start', {});
      await refresh();
    } catch (reason) {
      const failure = reason as Error & { incomplete?: Incomplete[]; status?: number };
      setError(failure.message);
      setIncomplete(failure.incomplete ?? []);
      if (failure.status === 409) setStartPending(false);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <Back path="/">К списку партий</Back>
    <h1>{draft.name}</h1><p className="subtitle">Черновик партии</p>
    <PlayerLink partyId={draft.id} />
    <Button disabled={busy} onClick={start}>{busy ? 'Запускаем…' : startPending ? 'Повторить' : 'Начать партию'}</Button>
    {error && <p className="message" role="alert">{error}</p>}
    {incomplete.length > 0 && <ul>{incomplete.map(person => <li key={person.number}>
      № {person.number} · {person.fields.join(', ')}
    </li>)}</ul>}
    <section>
      <div className="section-head"><h2>Сцены <small>{draft.scenes.length}</small></h2>
        <a className="action" href={'#' + base + '/scenes/new'}>Создать сцену</a></div>
      <div className="rows">{draft.scenes.map(s => <Row key={s.id} title={s.name} path={base + '/scenes/' + s.id}
        detail={'Участников · ' + draft.members.filter(m => m.sceneId === s.id).length} />)}</div>
    </section>
    <section>
      <div className="section-head"><h2>Персонажи <small>{draft.people.length}</small></h2>
        <a className="action" href={'#' + base + '/characters/new'}>Добавить персонажа</a></div>
      {draft.people.length > 0 && <Field label="Найти по номеру" type="search" inputMode="numeric" value={filter} onChange={e => setFilter(e.target.value)} />}
      <div className="rows">{visible.map(p => <Row key={p.id} title={'№ ' + p.number} path={base + '/characters/' + p.id}
        detail={[p.trait1, p.trait2].filter(Boolean).join(' · ')} />)}</div>
      {!visible.length && filter && <p>Совпадений нет.</p>}
    </section>
  </>;
}

function PlayerCode({ draft, person }: { draft: Draft; person: Character }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return <section><h2>Данные для входа</h2>
      {person.hasCode ? <>
        <Button className="secondary" disabled={busy} onClick={async () => {
          if (code) { setCode(''); return; }
          setBusy(true); setError('');
          try { const data = await request<{ code: string }>(endpoint + '/' + draft.id + '/characters/' + person.id + '/code'); setCode(data.code); }
          catch (reason) { setError((reason as Error).message); }
          finally { setBusy(false); }
        }}>{code ? 'Скрыть код' : 'Показать код'}</Button>
        {code && <Field label="Секретный код игрока" readOnly value={code} onFocus={e => e.target.select()} />}
        {error && <p role="alert">{error}</p>}
      </> : <p>Секретный код ещё не задан.</p>}
    </section>;
}

function CharacterCard({ draft, person }: { draft: Draft; person: Character }) {
  const base = partyPath(draft.id);
  const path = base + '/characters/' + person.id;
  const assigned = draft.members.filter(m => m.characterId === person.id);
  return <>
    <Back path={base}>К партии</Back>
    <h1>Персонаж № {person.number}</h1>
    <p className="subtitle">{[person.trait1, person.trait2].filter(Boolean).join(' · ') || 'Черты пока не указаны'}</p>
    <a className="action" href={'#' + path + '/edit'}>Изменить карточку</a>
    <PlayerCode draft={draft} person={person} />
    <section><div className="section-head"><h2>Воспоминания</h2>
      <a className="action" href={'#' + path + '/memories/new'}>Добавить воспоминание</a></div>
      <div className="rows">{draft.memories.filter(m => m.characterId === person.id).map(m => <Row key={m.id} path={path + '/memories/' + m.id}
        title={m.name} detail={m.kind === 'item' ? 'Предмет № ' + m.itemNumber : 'Свободное'} />)}
        {assigned.map(m => <Row key={m.sceneId} path={base + '/scenes/' + m.sceneId}
          title={draft.scenes.find(s => s.id === m.sceneId)!.name} detail="Сценическое" />)}
      </div>
    </section>
  </>;
}

function Editor({ draft, route }: { draft: Draft; route: string[] }) {
  const [group, id, sub, entryId] = route;
  if (!group) return null;
  if (group === 'scenes') {
    const scene = draft.scenes.find(s => s.id === id);
    if (scene || id === 'new') return <SceneForm draft={draft} scene={scene} />;
  }
  if (group === 'characters') {
    const person = draft.people.find(p => p.id === id);
    if (id === 'new' || (person && sub === 'edit')) return <CharacterForm draft={draft} person={person} />;
    if (person && !sub) return <CharacterCard draft={draft} person={person} />;
    if (person && sub === 'memories') {
      const memory = draft.memories.find(m => m.characterId === person.id && m.id === entryId);
      if (entryId === 'new' || memory) return <MemoryForm draft={draft} person={person} memory={memory} />;
    }
  }
  return <><Back path={partyPath(draft.id)}>К партии</Back><h1>Запись не найдена</h1></>;
}

function RunningParty({ draft, route }: { draft: Draft; route: string[] }) {
  const [group, personId, section, kind, entryId] = route;
  const person = group === 'characters' ? draft.people.find(p => p.id === personId) : undefined;
  const base = partyPath(draft.id);
  const path = base + '/characters/' + personId;
  const entries = person ? [
    ...draft.memories.filter(m => m.characterId === person.id).map(m => ({
      ...m, source: 'memory', available: m.kind === 'free' || Boolean(m.openedAt)
    })),
    ...draft.members.filter(m => m.characterId === person.id).map(m => ({
      ...m, id: m.sceneId, source: 'scene', available: false,
      name: draft.scenes.find(s => s.id === m.sceneId)!.name
    }))
  ] : [];
  const entry = section === 'entries' ? entries.find(e => e.id === entryId && e.source === kind) : undefined;
  if (entry && person) {
    return <RunningEntry key={entry.source + entry.id + person.id} entry={entry} path={path}
      url={endpoint + '/' + draft.id + '/characters/' + person.id + '/entries/' + entry.source + '/' + entry.id} />;
  }
  return <>
    <Back path={person ? base : '/'}>{person ? 'К партии' : 'К списку партий'}</Back>
    <h1>{person ? 'Персонаж № ' + person.number : draft.name}</h1>
    <p className="subtitle">{person ? person.trait1 + ' · ' + person.trait2 : 'Партия началась'}</p>
    {person ? <><PlayerCode key={person.id} draft={draft} person={person} /><section><h2>Воспоминания</h2>
      {!entries.length && <p>На карте пока нет воспоминаний.</p>}
      <div className="rows">{entries.map(e => <Row key={e.source + e.id} title={e.name}
        detail={e.available ? 'Доступно' : 'Закрыто'} path={path + '/entries/' + e.source + '/' + e.id} />)}</div>
    </section></> : <>
      <PlayerLink partyId={draft.id} />
      <section><h2>Сцены</h2>
        <div className="rows">{draft.scenes.map(scene => <div className="list-row" key={scene.id}><div>
          {scene.name}<small>Подготовлена · участников {draft.members.filter(m => m.sceneId === scene.id).length}</small>
        </div></div>)}</div>
        {!draft.scenes.length && <p>В партии нет сцен.</p>}
      </section>
      <section><h2>Персонажи</h2>
        <div className="rows">{draft.people.map(p => <Row key={p.id} title={'№ ' + p.number}
          path={base + '/characters/' + p.id} detail={p.trait1 + ' · ' + p.trait2} />)}</div>
      </section>
    </>}
  </>;
}

function RunningEntry({ entry, url, path }: {
  entry: { name: string; hint: string; body: string; version: number; available: boolean }; url: string; path: string;
}) {
  const [original] = useState(entry);
  return <>
    <Back path={path}>К персонажу</Back>
    <h1>{entry.name}</h1>
    <p className="subtitle">{entry.available ? 'Доступно' : 'Закрыто'}</p>
    {original.version !== entry.version && <p className="message" role="status">
      Текст изменился. Чтобы загрузить сохранённый вариант, вернитесь к персонажу и откройте ячейку снова.
    </p>}
    <SaveForm label="Сохранить воспоминание" save={async data => {
      await request(url, { ...Object.fromEntries(data), version: original.version });
      go(path);
    }}>
      <Area label="Подсказка" name="hint" defaultValue={original.hint} />
      <Area label="Личный текст" name="body" defaultValue={original.body} />
    </SaveForm>
  </>;
}

function PartyPage({ id, route }: { id: string; route: string[] }) {
  const [startPending, setStartPending] = useState(false);
  return <Load<Draft> url={endpoint + '/' + encodeURIComponent(id)} poll={draft => Boolean(draft.startedAt)}>
    {(draft, refresh) => draft.startedAt ? <RunningParty draft={draft} route={route} />
      : route.length ? <Editor draft={draft} route={route} />
      : <Dashboard draft={draft} refresh={refresh} startPending={startPending} setStartPending={setStartPending} />}
  </Load>;
}

export function Cabinet() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = () => { setHash(location.hash); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  const [group, id, ...route] = hash.slice(1).split('/').filter(Boolean);
  if (group !== 'parties' || !id) return <Load<Party[]> key="list" url={endpoint}>{parties => <Parties parties={parties} />}</Load>;
  return <PartyPage key={hash} id={id} route={route} />;
}
