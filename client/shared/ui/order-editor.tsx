import { useState } from 'react';
import { createPortal } from 'react-dom';
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { Button } from './button';
import { Message } from './message';

type OrderItem = { id: string; name: string; detail?: string };

function sameOrder(left: string[], right: string[]) {
  return left.length === right.length && left.every((id, index) => id === right[index]);
}

function SortableRow({ item, noun, index, count, busy, dragging, move }: {
  item: OrderItem; noun: string; index: number; count: number; busy: boolean; dragging: boolean; move: (id: string, offset: number) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id, disabled: busy });
  return <li className="order-row" ref={setNodeRef} data-dragging={isDragging}
    style={{ transform: CSS.Translate.toString(transform), transition }}>
    <Button {...attributes} {...listeners} ref={setActivatorNodeRef} variant="ghost" className="order-drag-handle"
      data-no-tab-swipe aria-label={'Перетащить ' + noun + ' «' + item.name + '»'} disabled={busy}>
      <GripVertical aria-hidden="true" />
    </Button>
    <span className="order-name">{item.name}{item.detail && <small>{item.detail}</small>}</span>
    <Button variant="ghost" className="order-arrow" aria-label={'Поднять ' + noun + ' «' + item.name + '»'}
      disabled={busy || dragging || index === 0} onClick={() => move(item.id, -1)}><ArrowUp aria-hidden="true" /></Button>
    <Button variant="ghost" className="order-arrow" aria-label={'Опустить ' + noun + ' «' + item.name + '»'}
      disabled={busy || dragging || index === count - 1} onClick={() => move(item.id, 1)}><ArrowDown aria-hidden="true" /></Button>
  </li>;
}

export function OrderEditor({ items, title, noun, instructions, saveOrder, refresh, close }: {
  items: OrderItem[]; title: string; noun: string; instructions: string;
  saveOrder: (previous: string[], next: string[]) => Promise<unknown>;
  refresh: () => Promise<void>; close: () => void;
}) {
  const [original] = useState(items);
  const [ids, setIds] = useState(() => original.map(item => item.id));
  const [activeId, setActiveId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const originalIds = original.map(item => item.id);
  const itemById = new Map([...original, ...items].map(item => [item.id, item]));
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const itemName = (id: string | number) => itemById.get(String(id))?.name ?? '';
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
      await saveOrder(originalIds, ids);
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
    <h1>{title}</h1>
    <p className="subtitle">{instructions}</p>
    <DndContext sensors={sensors} collisionDetection={closestCenter} autoScroll
      onDragStart={({ active }) => setActiveId(String(active.id))}
      onDragEnd={finishDrag} onDragCancel={() => setActiveId(null)}
      accessibility={{
        screenReaderInstructions: {
          draggable: 'Нажмите пробел, чтобы взять ' + noun + '. Используйте стрелки вверх и вниз для перемещения, пробел для завершения и Escape для отмены.'
        },
        announcements: {
          onDragStart: ({ active }) => 'Выбрано «' + itemName(active.id) + '».',
          onDragOver: ({ active, over }) => over ? '«' + itemName(active.id) + '», позиция ' + (ids.indexOf(String(over.id)) + 1) + '.' : undefined,
          onDragEnd: ({ active, over }) => over ? '«' + itemName(active.id) + '» перемещено.' : 'Перемещение отменено.',
          onDragCancel: () => 'Перемещение отменено.'
        }
      }}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ol className="order-list">{ids.map((id, index) => <SortableRow key={id} noun={noun} item={itemById.get(id)!}
          index={index} count={ids.length} busy={busy || conflict} dragging={Boolean(activeId)} move={move} />)}</ol>
      </SortableContext>
      {createPortal(<DragOverlay>{activeId && <div className="order-row order-overlay" aria-hidden="true">
        <GripVertical /><span className="order-name">{itemName(activeId)}</span>
      </div>}</DragOverlay>, document.body)}
    </DndContext>
    {error && <Message>{error}</Message>}
    {conflict && <p className="subtitle">Отмените изменения и заново откройте редактор порядка.</p>}
    <div className="order-actions">
      <Button onClick={save} disabled={busy || conflict || Boolean(activeId) || sameOrder(ids, originalIds)}>
        {busy ? 'Сохраняем…' : 'Сохранить порядок'}
      </Button>
      <Button variant="ghost" onClick={close} disabled={busy || Boolean(activeId)}>Отменить</Button>
    </div>
  </>;
}
