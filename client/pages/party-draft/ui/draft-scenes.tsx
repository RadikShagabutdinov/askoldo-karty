import type { Draft } from '../../../entities/game';
import { partyPath } from '../../../shared/navigation';
import { ActionLink, Row } from '../../../shared/ui';

export function DraftScenes({ draft }: { draft: Draft }) {
  const path = partyPath + '/scenes';

  return <>
    <ActionLink href={'#' + path + '/new'}>Создать сцену</ActionLink>
    <div className="rows">{draft.scenes.map(scene => <Row key={scene.id} title={scene.name} path={path + '/' + scene.id}
      detail={'Участников · ' + draft.members.filter(member => member.sceneId === scene.id).length} />)}</div>
    {!draft.scenes.length && <p>В партии пока нет сцен.</p>}
  </>;
}
