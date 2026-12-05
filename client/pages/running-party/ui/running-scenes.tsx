import type { Draft } from '../../../entities/game';
import { OpenMemory } from '../../../features/open-memory';
import { ListItem } from '../../../shared/ui';

export function RunningScenes({ draft, refresh }: { draft: Draft; refresh: () => Promise<void> }) {
  return <>
    <div className="rows">{draft.scenes.map(scene => {
      const memberIds = new Set(draft.members.filter(member => member.sceneId === scene.id).map(member => member.characterId));
      const numbers = draft.people.filter(person => memberIds.has(person.id)).map(person => '№ ' + person.number);
      return <ListItem className="scene-row" key={scene.id}>
        <div className="scene-details">{scene.name}<small>Участники {numbers.join(', ')}</small></div>
        {scene.openedAt
          ? <small role="status">Открыта</small>
          : <OpenMemory run={draft.run} kind="scene" id={scene.id} refresh={refresh} />}
      </ListItem>;
    })}</div>
    {!draft.scenes.length && <p>В партии нет сцен.</p>}
  </>;
}
