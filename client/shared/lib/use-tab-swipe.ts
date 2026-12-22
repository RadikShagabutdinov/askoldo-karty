import { useRef, type TouchEvent } from 'react';

const edgeInset = 24;
const swipeDistance = 48;
const verticalSlop = 12;

export function useTabSwipe<T extends string>(tabs: readonly T[], activeTab: T, changeTab: (tab: T) => void) {
  const start = useRef<{ id: number; x: number; y: number; tab: T } | null>(null);

  function onTouchStart(event: TouchEvent) {
    start.current = null;
    const touch = event.touches[0];
    if (event.touches.length !== 1 || !touch ||
        touch.clientX < edgeInset || touch.clientX > window.innerWidth - edgeInset) return;
    if (event.target instanceof Element &&
        event.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [data-no-tab-swipe]')) return;

    start.current = { id: touch.identifier, x: touch.clientX, y: touch.clientY, tab: activeTab };
  }

  function onTouchMove(event: TouchEvent) {
    const touch = event.touches[0];
    const origin = start.current;
    if (!origin) return;
    if (event.touches.length !== 1 || !touch || touch.identifier !== origin.id) {
      start.current = null;
      return;
    }
    const dx = Math.abs(touch.clientX - origin.x);
    const dy = Math.abs(touch.clientY - origin.y);
    if (dy > verticalSlop && dy >= dx) start.current = null;
  }

  function onTouchEnd(event: TouchEvent) {
    const origin = start.current;
    start.current = null;
    if (!origin || origin.tab !== activeTab || event.touches.length !== 0) return;
    const touch = Array.from(event.changedTouches).find(touch => touch.identifier === origin.id);
    if (!touch) return;
    const dx = touch.clientX - origin.x;
    const dy = touch.clientY - origin.y;
    if (Math.abs(dx) < swipeDistance || Math.abs(dx) < Math.abs(dy) * 1.5) return;

    const next = tabs[tabs.indexOf(activeTab) + (dx < 0 ? 1 : -1)];
    if (next === undefined) return;
    if (event.cancelable) event.preventDefault();
    changeTab(next);
  }

  return { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: () => { start.current = null; } };
}
