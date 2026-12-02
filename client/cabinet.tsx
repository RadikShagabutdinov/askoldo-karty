import { useEffect, useState, type ReactNode } from 'react';
import { Button, Field } from './controls';
import { endpoint, go, partyPath, request, type Character, type Draft, type Party } from './draft-api';
import { Back, CharacterForm, MemoryForm, SaveForm, SceneForm } from './draft-forms';

function Load<T>({ url, children }: { url: string; children: (value: T) => ReactNode }) {
  const [value, setValue] = useState<T>();
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    request<T>(url).then(data => { if (active) setValue(data); })
      .catch(reason => { if (active) setError(reason.message); });
    return () => { active = false; };
  }, [url, attempt]);
  if (error) return <><p className="message" role="alert">{error}</p><Button onClick={() => {
    setError(''); retry(attempt + 1);
  }}>Повторить</Button><Back path="/">К списку партий</Back></>;
  return value ? children(value) : <p role="status">Загружаем…</p>;
}

function Row({ path, title, detail }: { path: string; title: string; detail?: string }) {
  return <a className="list-row" href={'#' + path}><span>{title}{detail && <small>{detail}</small>}</span><span aria-hidden="true">›</span></a>;
}

function Parties({ parties }: { parties: Party[] }) {
  const [id] = useState(() => crypto.randomUUID());
  return <>
    <h1>Мои партии</h1>
    <section className="rows">{parties.map(p => <Row key={p.id} path={partyPath(p.id)} title={p.name} detail="Черновик" />)}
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

function Dashboard({ draft }: { draft: Draft }) {
  const [filter, setFilter] = useState('');
  const [copied, setCopied] = useState('');
  const visible = draft.people.filter(p => p.number.includes(filter.trim()));
  const base = partyPath(draft.id);
  const link = new URL('/', location.origin);
  link.searchParams.set('party', draft.id);
  return <>
    <Back path="/">К списку партий</Back>
    <h1>{draft.name}</h1><p className="subtitle">Черновик партии</p>
    <details className="share"><summary>Ссылка для игроков</summary>
      <Field label="Общая ссылка партии" readOnly value={link.href} onFocus={e => e.target.select()} />
      <Button className="secondary" onClick={async () => {
        try { await navigator.clipboard.writeText(link.href); setCopied('Ссылка скопирована.'); }
        catch { setCopied('Выделите и скопируйте ссылку из поля.'); }
      }}>Скопировать ссылку</Button><span role="status">{copied}</span>
    </details>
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

function CharacterCard({ draft, person }: { draft: Draft; person: Character }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const base = partyPath(draft.id);
  const path = base + '/characters/' + person.id;
  const assigned = draft.members.filter(m => m.characterId === person.id);
  return <>
    <Back path={base}>К партии</Back>
    <h1>Персонаж № {person.number}</h1>
    <p className="subtitle">{[person.trait1, person.trait2].filter(Boolean).join(' · ') || 'Черты пока не указаны'}</p>
    <a className="action" href={'#' + path + '/edit'}>Изменить карточку</a>
    <section><h2>Данные для входа</h2>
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
    </section>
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
  if (!group) return <Dashboard draft={draft} />;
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

export function Cabinet() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = () => { setHash(location.hash); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  const [group, id, ...route] = hash.slice(1).split('/').filter(Boolean);
  if (group !== 'parties' || !id) return <Load<Party[]> key="list" url={endpoint}>{parties => <Parties parties={parties} />}</Load>;
  return <Load<Draft> key={hash} url={endpoint + '/' + encodeURIComponent(id)}>{draft => <Editor draft={draft} route={route} />}</Load>;
}
