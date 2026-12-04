import type { Draft } from '../../../entities/game';
import { OpenMemory } from '../../../features/open-memory';
import { ResetParty } from '../../../features/reset-party';
import { PlayerLink } from '../../../features/share-party';
import { partyPath } from '../../../shared/navigation';
import { ActionLink, Back, ListItem, Row } from '../../../shared/ui';

export function RunningPartyPage({ draft, refresh }: { draft: Draft; refresh: () => Promise<void> }) {
  const base = partyPath(draft.id);
  return <>
    <Back path="/">К списку партий</Back>
    <h1>{draft.name}</h1>
    <p className="subtitle">Партия началась</p>
    <PlayerLink partyId={draft.id} />
    <ActionLink href={'#' + base + '/music'}>Музыка партии</ActionLink>
    <section>
      <h2>Сцены</h2>
      <div className="rows">{draft.scenes.map(scene => {
        const memberIds = new Set(draft.members.filter(member => member.sceneId === scene.id).map(member => member.characterId));
        const numbers = draft.people.filter(person => memberIds.has(person.id)).map(person => '№ ' + person.number);
        return <ListItem className="scene-row" key={scene.id}>
          <div className="scene-details">{scene.name}<small>Участники {numbers.join(', ')}</small></div>
          {scene.openedAt
            ? <small role="status">Открыта</small>
            : <OpenMemory run={draft.run} partyId={draft.id} kind="scene" id={scene.id} refresh={refresh} />}
        </ListItem>;
      })}</div>
      {!draft.scenes.length && <p>В партии нет сцен.</p>}
    </section>
    <section>
      <h2>Персонажи</h2>
      <div className="rows">{draft.people.map(person => <Row key={person.id} title={'№ ' + person.number}
        path={base + '/characters/' + person.id} detail={person.trait1 + ' · ' + person.trait2} />)}</div>
    </section>
    <ResetParty party={draft} refresh={refresh} />
  </>;
}
