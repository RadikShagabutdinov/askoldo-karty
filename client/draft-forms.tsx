import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Button, Field } from './controls';
import { endpoint, go, partyPath, request, type Character, type Draft, type Memory, type Scene } from './draft-api';

export function Back({ path, children }: { path: string; children: ReactNode }) {
  return <a className="back" href={'#' + path}>← {children}</a>;
}

export function SaveForm({ children, label, save }: {
  children: ReactNode; label: string; save: (data: FormData) => Promise<void>
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try { await save(data); }
    catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit}>
    <fieldset className="form-fields" disabled={busy}>{children}</fieldset>
    {error && <p className="message" role="alert">{error}</p>}
    <Button type="submit" disabled={busy}>{busy ? 'Сохраняем…' : label}</Button>
  </form>;
}

export function Area({ label, ...props }: React.ComponentProps<'textarea'> & { label: string }) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label>
    <textarea id={id} rows={3} maxLength={32000} {...props} /></div>;
}

export function CharacterForm({ draft, person }: { draft: Draft; person?: Character }) {
  const [id] = useState(() => person?.id ?? crypto.randomUUID());
  const base = partyPath(draft.id);
  return <>
    <Back path={person ? base + '/characters/' + id : base}>{person ? 'К персонажу' : 'К партии'}</Back>
    <h1>{person ? 'Карточка персонажа' : 'Новый персонаж'}</h1>
    <SaveForm label="Сохранить персонажа" save={async data => {
      await request(endpoint + '/' + draft.id + '/characters', { ...Object.fromEntries(data), id, version: person?.version ?? 0 });
      go(base + '/characters/' + id);
    }}>
      <Field label="Номер персонажа" name="number" defaultValue={person?.number} required pattern="[0-9]+" inputMode="numeric" maxLength={32} />
      <Field label="Первая черта" name="trait1" defaultValue={person?.trait1} maxLength={256} />
      <Field label="Вторая черта" name="trait2" defaultValue={person?.trait2} maxLength={256} />
      <Field label={person?.hasCode ? 'Новый секретный код' : 'Секретный код'} name="code" type="password" autoComplete="new-password" maxLength={256} />
      {person?.hasCode && <small>Оставьте поле пустым, чтобы сохранить прежний код.</small>}
    </SaveForm>
  </>;
}

export function MemoryForm({ draft, person, memory }: { draft: Draft; person: Character; memory?: Memory }) {
  const [id] = useState(() => memory?.id ?? crypto.randomUUID());
  const [kind, setKind] = useState(memory?.kind ?? 'free');
  const path = partyPath(draft.id) + '/characters/' + person.id;
  return <>
    <Back path={path}>К персонажу № {person.number}</Back>
    <h1>{memory ? 'Правка воспоминания' : 'Новое воспоминание'}</h1>
    <SaveForm label="Сохранить воспоминание" save={async data => {
      await request(endpoint + '/' + draft.id + '/characters/' + person.id + '/memories', {
        ...Object.fromEntries(data), id, version: memory?.version ?? 0, kind, pin: data.get('pin') ?? ''
      });
      go(path);
    }}>
      <Field label="Название" name="name" defaultValue={memory?.name} required maxLength={256} />
      <div className="field"><label htmlFor="memory-kind">Способ открытия</label><select id="memory-kind" value={kind} onChange={e => setKind(e.target.value as Memory['kind'])}>
        <option value="free">Свободное</option><option value="item">Предметное</option>
      </select></div>
      {kind === 'item' && <>
        <Field label="Номер предмета" name="itemNumber" defaultValue={memory?.itemNumber ?? ''} required pattern="[0-9]+" inputMode="numeric" maxLength={32} />
        <Field label="PIN с наклейки" name="pin" type="password" autoComplete="new-password" pattern="[0-9]+" inputMode="numeric" required={memory?.kind !== 'item'} maxLength={256} />
        {memory?.kind === 'item' && <small>Оставьте PIN пустым, чтобы сохранить прежний.</small>}
      </>}
      <Area label="Подсказка" name="hint" defaultValue={memory?.hint} />
      <Area label="Личный текст" name="body" defaultValue={memory?.body} />
    </SaveForm>
  </>;
}

export function SceneForm({ draft, scene }: { draft: Draft; scene?: Scene }) {
  const [id] = useState(() => scene?.id ?? crypto.randomUUID());
  const original = draft.members.filter(m => m.sceneId === id);
  const [selected, setSelected] = useState(() => new Set(original.map(m => m.characterId)));
  const [fragments, setFragments] = useState<Record<string, { hint: string; body: string }>>(
    () => Object.fromEntries(original.map(m => [m.characterId, { hint: m.hint, body: m.body }])));
  const [filter, setFilter] = useState('');
  const visible = draft.people.filter(p => p.number.includes(filter.trim()));
  const base = partyPath(draft.id);
  function toggle(personId: string) {
    const next = new Set(selected);
    if (next.has(personId)) next.delete(personId);
    else next.add(personId);
    setSelected(next);
  }
  function edit(personId: string, key: 'hint' | 'body', value: string) {
    setFragments(current => ({ ...current, [personId]: { ...(current[personId] ?? { hint: '', body: '' }), [key]: value } }));
  }
  return <>
    <Back path={base}>К партии</Back>
    <h1>{scene ? 'Редактор сцены' : 'Новая сцена'}</h1>
    <SaveForm label="Сохранить сцену" save={async data => {
      if (!selected.size) throw new Error('Выберите хотя бы одного участника.');
      const members = Array.from(selected, characterId => ({ characterId, ...(fragments[characterId] ?? { hint: '', body: '' }) }));
      await request(endpoint + '/' + draft.id + '/scenes', { id, name: data.get('name'), version: scene?.version ?? 0, members });
      go(base);
    }}>
      <Field label="Название сцены" name="name" defaultValue={scene?.name} required maxLength={256} />
      <fieldset className="participants">
        <legend>Участники · {selected.size}</legend>
        <Field label="Найти по номеру" type="search" inputMode="numeric" value={filter} onChange={e => setFilter(e.target.value)} />
        <div className="choices">{visible.map(p => <label key={p.id}>
          <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} />№ {p.number}
        </label>)}</div>
        {!visible.length && <p>{draft.people.length ? 'Совпадений нет.' : 'Сначала добавьте персонажа в партию.'}</p>}
      </fieldset>
      {draft.people.filter(p => selected.has(p.id)).map(p => <fieldset className="fragment" key={p.id}>
        <legend>Персонаж № {p.number}</legend>
        <Area label={'Подсказка для № ' + p.number} value={fragments[p.id]?.hint ?? ''} onChange={e => edit(p.id, 'hint', e.target.value)} />
        <Area label={'Личный текст для № ' + p.number} value={fragments[p.id]?.body ?? ''} onChange={e => edit(p.id, 'body', e.target.value)} />
      </fieldset>)}
    </SaveForm>
  </>;
}
