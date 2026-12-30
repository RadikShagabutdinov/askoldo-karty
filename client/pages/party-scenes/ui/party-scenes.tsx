import { useState } from 'react';
import { masterPartyApi, masterRequest, type Draft } from '@/entities/game';
import { partyPath } from '@/shared/navigation';
import { ActionLink, Button, OrderEditor, Row } from '@/shared/ui';

export function PartyScenes({ draft, refresh }: { draft: Draft; refresh: () => Promise<void> }) {
  const [editingOrder, setEditingOrder] = useState(false);
  const path = partyPath + '/scenes';

  if (editingOrder) return <OrderEditor items={draft.scenes} title="Порядок сцен" noun="сцену"
    instructions="Перетаскивайте сцены за ручку или меняйте их местами стрелками."
    saveOrder={(previousIds, sceneIds) => masterRequest(masterPartyApi + '/scenes/order', { run: draft.run, previousIds, sceneIds })}
    refresh={refresh} close={() => setEditingOrder(false)} />;

  return <>
    <div className="scene-list-actions">
      <ActionLink href={'#' + path + '/new'}>Создать сцену</ActionLink>
      {draft.scenes.length > 1 && <Button variant="link" onClick={() => setEditingOrder(true)}>Изменить порядок</Button>}
    </div>
    <div className="rows">{draft.scenes.map(scene => <Row key={scene.id} title={scene.name}
      detail={draft.videoTask.enabled && !draft.videoTask.manual && draft.videoTask.sceneId === scene.id ? 'Дополнительное воспоминание для всех' : undefined}
      path={path + '/' + scene.id + (draft.startedAt ? '' : '/edit')}
      className={draft.startedAt && scene.openedAt ? 'scene-open' : undefined}
      trailing={draft.startedAt ? (scene.openedAt ? 'Открыта' : 'Закрыта') : undefined} />)}</div>
    {!draft.scenes.length && <p>В партии пока нет сцен.</p>}
  </>;
}
