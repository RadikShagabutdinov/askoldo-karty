import { CircleCheck, Video } from 'lucide-react';
import { useState } from 'react';
import type { Draft } from '@/entities/game';
import { PartyPause } from '@/features/party-pause';
import { partyPath } from '@/shared/navigation';
import { ActionLink, Field, Row } from '@/shared/ui';

export function PartyPlayers({ draft, refresh }: { draft: Draft; refresh: () => Promise<void> }) {
  const [filter, setFilter] = useState('');
  const needle = filter.trim();
  const visible = draft.people.filter(person => person.number.includes(needle));
  const path = partyPath + '/characters';

  return <>
    <PartyPause key={draft.run} run={draft.run} pauseMinutes={draft.pauseMinutes} refresh={refresh} />
    <ActionLink href={'#' + path + '/new'}>Добавить персонажа</ActionLink>
    {draft.people.length > 0
      ? <Field label="Найти по номеру" type="search" inputMode="numeric" value={filter} onChange={e => setFilter(e.target.value)} />
      : <p>В партии пока нет игроков.</p>}
    <div className="rows">{visible.map(person => {
      const qualities = person.qualities.map(quality => quality.name).join(' · ');
      return <Row key={person.id} title={<>№ {person.number}
        {person.videoReply && <span className="video-badge" data-viewed={Boolean(person.videoReply.viewedAt)}>
          <Video aria-hidden="true" /><span className="sr-only">{person.videoReply.viewedAt ? 'Видео просмотрено' : 'Новый видеоответ'}</span>
        </span>}</>} path={path + '/' + person.id}
        detail={person.memoryComplete ? <>
          {qualities}
          <span className="completion-status"><CircleCheck aria-hidden="true" />Вся память открыта</span>
        </> : qualities} />;
    })}</div>
    {!visible.length && needle && <p>Совпадений нет.</p>}
  </>;
}
