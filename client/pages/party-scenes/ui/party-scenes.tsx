import { useState } from 'react';
import type { Draft } from '@/entities/game';
import { partyPath } from '@/shared/navigation';
import { ActionLink, Button, Row } from '@/shared/ui';
import { SceneOrderEditor } from './scene-order-editor';

export function PartyScenes({ draft, refresh }: { draft: Draft; refresh: () => Promise<void> }) {
  const [editingOrder, setEditingOrder] = useState(false);
  const path = partyPath + '/scenes';

  if (editingOrder) return <SceneOrderEditor draft={draft} refresh={refresh} close={() => setEditingOrder(false)} />;

  return <>
    <div className="scene-list-actions">
      <ActionLink href={'#' + path + '/new'}>Создать сцену</ActionLink>
      {draft.scenes.length > 1 && <Button variant="link" onClick={() => setEditingOrder(true)}>Изменить порядок</Button>}
    </div>
    <div className="rows">{draft.scenes.map(scene => <Row key={scene.id} title={scene.name}
      path={path + '/' + scene.id + (draft.startedAt ? '' : '/edit')}
      className={draft.startedAt && scene.openedAt ? 'scene-open' : undefined}
      trailing={draft.startedAt ? (scene.openedAt ? 'Открыта' : 'Закрыта') : undefined} />)}</div>
    {!draft.scenes.length && <p>В партии пока нет сцен.</p>}
  </>;
}
