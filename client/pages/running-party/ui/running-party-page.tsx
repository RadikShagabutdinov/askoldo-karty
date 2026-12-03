import type { Draft } from '../../../entities/game';
import { PlayerLink } from '../../../features/share-party';
import { partyPath } from '../../../shared/navigation';
import { Back, Row } from '../../../shared/ui';

export function RunningPartyPage({ draft }: { draft: Draft }) {
  const base = partyPath(draft.id);
  return <>
    <Back path="/">К списку партий</Back>
    <h1>{draft.name}</h1>
    <p className="subtitle">Партия началась</p>
    <PlayerLink partyId={draft.id} />
    <section>
      <h2>Сцены</h2>
      <div className="rows">{draft.scenes.map(scene => <div className="list-row" key={scene.id}><div>
        {scene.name}<small>Подготовлена · участников {draft.members.filter(member => member.sceneId === scene.id).length}</small>
      </div></div>)}</div>
      {!draft.scenes.length && <p>В партии нет сцен.</p>}
    </section>
    <section>
      <h2>Персонажи</h2>
      <div className="rows">{draft.people.map(person => <Row key={person.id} title={'№ ' + person.number}
        path={base + '/characters/' + person.id} detail={person.trait1 + ' · ' + person.trait2} />)}</div>
    </section>
  </>;
}
