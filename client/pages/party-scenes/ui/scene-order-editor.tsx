import { useState } from 'react';
import { createPortal } from 'react-dom';
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { masterPartyApi, masterRequest, type Draft, type Scene } from '@/entities/game';
import { Button, Message } from '@/shared/ui';

function sameOrder(left: string[], right: string[]) {
  return left.length === right.length && left.every((id, index) => id === right[index]);
}

function SortableScene({ scene, index, count, busy, dragging, move }: {
  scene: Scene; index: number; count: number; busy: boolean; dragging: boolean; move: (id: string, offset: number) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: scene.id, disabled: busy });
  return <li className="scene-order-row" ref={setNodeRef} data-dragging={isDragging}
    style={{ transform: CSS.Translate.toString(transform), transition }}>
    <Button {...attributes} {...listeners} ref={setActivatorNodeRef} variant="ghost" className="scene-drag-handle"
      data-no-tab-swipe aria-label={'Перетащить сцену «' + scene.name + '»'} disabled={busy}>
      <GripVertical aria-hidden="true" />
    </Button>
    <span className="scene-order-name">{scene.name}</span>
    <Button variant="ghost" className="scene-order-arrow" aria-label={'Поднять сцену «' + scene.name + '»'}
      disabled={busy || dragging || index === 0} onClick={() => move(scene.id, -1)}><ArrowUp aria-hidden="true" /></Button>
    <Button variant="ghost" className="scene-order-arrow" aria-label={'Опустить сцену «' + scene.name + '»'}
      disabled={busy || dragging || index === count - 1} onClick={() => move(scene.id, 1)}><ArrowDown aria-hidden="true" /></Button>
  </li>;
}

export function SceneOrderEditor({ draft, refresh, close }: { draft: Draft; refresh: () => Promise<void>; close: () => void }) {
  const [original] = useState(draft.scenes);
  const [ids, setIds] = useState(() => original.map(scene => scene.id));
  const [activeId, setActiveId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const originalIds = original.map(scene => scene.id);
  const sceneById = new Map([...original, ...draft.scenes].map(scene => [scene.id, scene]));
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const sceneName = (id: string | number) => sceneById.get(String(id))?.name ?? '';
  function move(id: string, offset: number) {
    setIds(current => {
      const index = current.indexOf(id);
      const next = index + offset;
      return index < 0 || next < 0 || next >= current.length ? current : arrayMove(current, index, next);
    });
  }
  function finishDrag({ active, over }: DragEndEvent) {
    setActiveId(null);
    if (!over || active.id === over.id) return;
    setIds(current => {
      const from = current.indexOf(String(active.id));
      const to = current.indexOf(String(over.id));
      return from >= 0 && to >= 0 ? arrayMove(current, from, to) : current;
    });
  }
  async function save() {
    if (busy || conflict || activeId || sameOrder(ids, originalIds)) return;
    setBusy(true);
    setError('');
    try {
      await masterRequest(masterPartyApi + '/scenes/order', { run: draft.run, previousIds: originalIds, sceneIds: ids });
      await refresh();
      close();
    } catch (reason) {
      setError((reason as Error).message);
      if ((reason as { status?: number }).status === 409) {
        setConflict(true);
        await refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return <>
    <h1>Порядок сцен</h1>
    <p className="subtitle">Перетаскивайте сцены за ручку или меняйте их местами стрелками.</p>
    <DndContext sensors={sensors} collisionDetection={closestCenter} autoScroll
      onDragStart={({ active }) => setActiveId(String(active.id))}
      onDragEnd={finishDrag} onDragCancel={() => setActiveId(null)}
      accessibility={{
        screenReaderInstructions: {
          draggable: 'Нажмите пробел, чтобы взять сцену. Используйте стрелки вверх и вниз для перемещения, пробел для завершения и Escape для отмены.'
        },
        announcements: {
          onDragStart: ({ active }) => 'Выбрана сцена «' + sceneName(active.id) + '».',
          onDragOver: ({ active, over }) => over ? 'Сцена «' + sceneName(active.id) + '», позиция ' + (ids.indexOf(String(over.id)) + 1) + '.' : undefined,
          onDragEnd: ({ active, over }) => over ? 'Сцена «' + sceneName(active.id) + '» перемещена.' : 'Перемещение отменено.',
          onDragCancel: () => 'Перемещение отменено.'
        }
      }}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ol className="scene-order-list">{ids.map((id, index) => <SortableScene key={id} scene={sceneById.get(id)!}
          index={index} count={ids.length} busy={busy || conflict} dragging={Boolean(activeId)} move={move} />)}</ol>
      </SortableContext>
      {createPortal(<DragOverlay>{activeId && <div className="scene-order-row scene-order-overlay" aria-hidden="true">
        <GripVertical /><span className="scene-order-name">{sceneName(activeId)}</span>
      </div>}</DragOverlay>, document.body)}
    </DndContext>
    {error && <Message>{error}</Message>}
    {conflict && <p className="subtitle">Отмените изменения и заново откройте редактор порядка.</p>}
    <div className="scene-order-actions">
      <Button onClick={save} disabled={busy || conflict || Boolean(activeId) || sameOrder(ids, originalIds)}>
        {busy ? 'Сохраняем…' : 'Сохранить порядок'}
      </Button>
      <Button variant="ghost" onClick={close} disabled={busy || Boolean(activeId)}>Отменить</Button>
    </div>
  </>;
}
