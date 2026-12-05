import { useState } from 'react';
import type { Draft } from '../../entities/game';
import { partyPath } from '../../shared/navigation';
import { ActionLink, Field, Row } from '../../shared/ui';

export function PartyPlayers({ draft }: { draft: Draft }) {
  const [filter, setFilter] = useState('');
  const needle = filter.trim();
  const visible = draft.people.filter(person => person.number.includes(needle));
  const path = partyPath + '/characters';

  return <>
    {!draft.startedAt && <ActionLink href={'#' + path + '/new'}>Добавить персонажа</ActionLink>}
    {draft.people.length > 0
      ? <Field label="Найти по номеру" type="search" inputMode="numeric" value={filter} onChange={e => setFilter(e.target.value)} />
      : <p>В партии пока нет игроков.</p>}
    <div className="rows">{visible.map(person => <Row key={person.id} title={'№ ' + person.number}
      path={path + '/' + person.id} detail={[person.trait1, person.trait2].filter(Boolean).join(' · ')} />)}</div>
    {!visible.length && needle && <p>Совпадений нет.</p>}
  </>;
}
