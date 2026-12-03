import { useState } from 'react';
import { masterParties, type Draft, type Scene } from '../../../entities/game';
import { go, partyPath } from '../../../shared/navigation';
import { Area, Field, Back, SubmitForm } from '../../../shared/ui';
import { ImageField } from './image-field';
import { saveMedia } from './save-media';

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
    <SubmitForm pendingLabel="Сохраняем…" label="Сохранить сцену" save={async data => {
      if (!selected.size) throw new Error('Выберите хотя бы одного участника.');
      const members = Array.from(selected, characterId => ({ characterId, removeImage: data.has('remove-image-' + characterId), ...(fragments[characterId] ?? { hint: '', body: '' }) }));
      await saveMedia(masterParties + '/' + draft.id + '/scenes', { id, name: data.get('name'), version: scene?.version ?? 0, members }, data);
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
        <ImageField partyId={draft.id} name={'image-' + p.id} saved={original.find(m => m.characterId === p.id)?.imageFile} />
      </fieldset>)}
    </SubmitForm>
  </>;
}
