import { useState } from 'react';
import { masterPartyApi, type Draft, type Scene } from '@/entities/game';
import { go, partyPath } from '@/shared/navigation';
import { Area, Back, CheckField, Field, Message, SubmitForm } from '@/shared/ui';
import { ImageField } from './image-field';
import { saveMedia } from './save-media';
import { DeleteRecord } from './delete-record';

export function SceneForm({ draft, scene, refresh }: { draft: Draft; scene?: Scene; refresh: () => Promise<void> }) {
  const [originalScene] = useState(scene);
  const [id] = useState(() => originalScene?.id ?? crypto.randomUUID());
  const [original] = useState(() => draft.members.filter(m => m.sceneId === id));
  const [selected, setSelected] = useState(() => new Set(original.map(m => m.characterId)));
  const [fragments, setFragments] = useState<Record<string, { hint: string; body: string }>>(
    () => Object.fromEntries(original.map(m => [m.characterId, { hint: m.hint, body: m.body }])));
  const [filter, setFilter] = useState('');
  const visible = draft.people.filter(p => p.number.includes(filter.trim()));
  const path = partyPath + '/scenes';
  const detailPath = path + '/' + id;
  const backPath = draft.startedAt && originalScene ? detailPath : path;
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
    <Back path={backPath}>{backPath === detailPath ? 'К сцене' : 'К сценам'}</Back>
    <h1>{originalScene ? 'Редактор сцены' : 'Новая сцена'}</h1>
    {originalScene?.version !== scene?.version && <Message role="status">Сцена уже изменилась. Откройте её заново, чтобы увидеть сохранённый вариант.</Message>}
    {scene?.openedAt && <p className="subtitle">Сцена открыта. Новые участники сразу получат доступ к своим воспоминаниям.</p>}
    <SubmitForm pendingLabel="Сохраняем…" label="Сохранить сцену" additionalActions={!draft.startedAt && originalScene ? busy =>
      <DeleteRecord url={masterPartyApi + '/scenes/' + id + '/delete'} run={draft.run} version={originalScene.version}
        path={path} label="Удалить сцену" title={'Удалить сцену «' + originalScene.name + '»?'} refresh={refresh} disabled={busy}>
        <p>Сцена и все связанные с ней личные воспоминания, изображения и качества участников будут удалены.</p>
      </DeleteRecord> : undefined} save={async data => {
      if (!selected.size) throw new Error('Выберите хотя бы одного участника.');
      const members = Array.from(selected, characterId => ({ characterId, removeImage: data.has('remove-image-' + characterId), ...(fragments[characterId] ?? { hint: '', body: '' }) }));
      await saveMedia(masterPartyApi + '/scenes', { id, run: draft.run, name: data.get('name'), version: originalScene?.version ?? 0, members }, data);
      await refresh();
      go(draft.startedAt ? detailPath : path);
    }}>
      <Field label="Название сцены" name="name" defaultValue={originalScene?.name} required maxLength={256} />
      <fieldset className="participants">
        <legend>Участники · {selected.size}</legend>
        <Field label="Найти по номеру" type="search" inputMode="numeric" value={filter} onChange={e => setFilter(e.target.value)} />
        <div className="choices">{visible.map(p => <CheckField key={p.id} label={'№\u00a0' + p.number}
          containerClassName={p.number.length > 6 ? 'choice-wide' : undefined}
          checked={selected.has(p.id)} onCheckedChange={() => toggle(p.id)} />)}</div>
        {!visible.length && <p>{draft.people.length ? 'Совпадений нет.' : 'Сначала добавьте персонажа в партию.'}</p>}
      </fieldset>
      {draft.people.filter(p => selected.has(p.id)).map(p => <fieldset className="fragment" key={p.id}>
        <legend>Персонаж № {p.number}</legend>
        <Area label={'Подсказка для № ' + p.number} value={fragments[p.id]?.hint ?? ''} onChange={e => edit(p.id, 'hint', e.target.value)} />
        <Area label={'Личный текст для № ' + p.number} value={fragments[p.id]?.body ?? ''} onChange={e => edit(p.id, 'body', e.target.value)} />
        <ImageField name={'image-' + p.id} saved={original.find(m => m.characterId === p.id)?.imageFile} />
      </fieldset>)}
    </SubmitForm>
  </>;
}
