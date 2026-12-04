import { useState } from 'react';
import type { Draft } from '../../../entities/game';
import { PlayerLink } from '../../../features/share-party';
import { StartParty } from '../../../features/start-party';
import { partyPath } from '../../../shared/navigation';
import { ActionLink, Back, Field, Row } from '../../../shared/ui';

export function DraftPage({ draft, refresh }: { draft: Draft; refresh: () => Promise<void> }) {
  const [filter, setFilter] = useState('');
  const visible = draft.people.filter(p => p.number.includes(filter.trim()));
  const base = partyPath(draft.id);

  return <>
    <Back path="/">К списку партий</Back>
    <h1>{draft.name}</h1><p className="subtitle">{draft.run > 1 ? 'Ожидание старта' : 'Черновик партии'}</p>
    <PlayerLink partyId={draft.id} />
    <StartParty run={draft.run} partyId={draft.id} refresh={refresh} />
    <ActionLink href={'#' + base + '/music'}>Музыка партии</ActionLink>
    <section>
      <div className="section-head"><h2>Сцены <small>{draft.scenes.length}</small></h2>
        <ActionLink href={'#' + base + '/scenes/new'}>Создать сцену</ActionLink></div>
      <div className="rows">{draft.scenes.map(s => <Row key={s.id} title={s.name} path={base + '/scenes/' + s.id}
        detail={'Участников · ' + draft.members.filter(m => m.sceneId === s.id).length} />)}</div>
    </section>
    <section>
      <div className="section-head"><h2>Персонажи <small>{draft.people.length}</small></h2>
        <ActionLink href={'#' + base + '/characters/new'}>Добавить персонажа</ActionLink></div>
      {draft.people.length > 0 && <Field label="Найти по номеру" type="search" inputMode="numeric" value={filter} onChange={e => setFilter(e.target.value)} />}
      <div className="rows">{visible.map(p => <Row key={p.id} title={'№ ' + p.number} path={base + '/characters/' + p.id}
        detail={[p.trait1, p.trait2].filter(Boolean).join(' · ')} />)}</div>
      {!visible.length && filter && <p>Совпадений нет.</p>}
    </section>
  </>;
}
