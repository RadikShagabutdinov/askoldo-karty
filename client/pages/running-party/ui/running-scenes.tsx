import type { Scene } from '@/entities/game';
import { partyPath } from '@/shared/navigation';
import { ActionLink, Row } from '@/shared/ui';

export function RunningScenes({ scenes }: { scenes: Scene[] }) {
  const path = partyPath + '/scenes';
  return <>
    <ActionLink href={'#' + path + '/new'}>Создать сцену</ActionLink>
    <div className="rows">{scenes.map(scene => <Row key={scene.id} title={scene.name} path={path + '/' + scene.id}
      trailing={scene.openedAt ? 'Открыта' : 'Закрыта'} />)}</div>
    {!scenes.length && <p>В партии нет сцен.</p>}
  </>;
}
