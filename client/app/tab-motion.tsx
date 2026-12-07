import { flushSync } from 'react-dom';

export const roles = ['player', 'master'] as const;
export const cabinetTabs = ['scenes', 'characters', 'music'] as const;

export function TabIndicator({ index }: { index: number }) {
  return <span aria-hidden="true" className="tab-indicator" style={{ gridColumn: (index + 1) + ' / span 1' }} />;
}

const root = document.documentElement;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
let active: ViewTransition | undefined;
let indicatorMotion: Animation | undefined;

function clearTransition() {
  active = undefined;
  delete root.dataset.tabMotion;
  delete root.dataset.tabSnapshot;
  root.style.removeProperty('--tab-clip-top');
}

reduced.addEventListener('change', () => {
  if (reduced.matches) {
    active?.skipTransition();
    indicatorMotion?.cancel();
  }
});

export function changeTabScreen(direction: number, update: () => void) {
  active?.skipTransition();
  clearTransition();
  if (!direction || reduced.matches) {
    update();
    return;
  }

  function commit() {
    const oldIndicator = document.querySelector('.tab-indicator');
    const from = oldIndicator?.getBoundingClientRect().left;
    // Switching roles remounts the access shell, including its two tab labels.
    const labels = Array.from(document.querySelectorAll<HTMLElement>('.access-tabs [role="tab"]'));
    const colors = labels.map(label => getComputedStyle(label).color);
    indicatorMotion?.cancel();
    flushSync(update);
    const indicator = document.querySelector('.tab-indicator');
    if (reduced.matches || from === undefined || !indicator?.animate) return;
    if (labels.length && !labels[0].isConnected) {
      const nextLabels = document.querySelectorAll<HTMLElement>('.access-tabs [role="tab"]');
      nextLabels.forEach((label, index) => { label.style.color = colors[index]; });
      // Resolve the starting colors before letting the normal CSS transition take over.
      if (nextLabels[0]) getComputedStyle(nextLabels[0]).color;
      nextLabels.forEach(label => label.style.removeProperty('color'));
    }
    const distance = from - indicator.getBoundingClientRect().left;
    indicatorMotion = indicator.animate([
      { transform: 'translateX(' + distance + 'px)' }, { transform: 'none' }
    ], { duration: 240, easing: 'cubic-bezier(.22,.7,.25,1)' });
  }

  if (!document.startViewTransition) {
    commit();
    return;
  }

  const header = document.querySelector('.cabinet-header, .access-tabs');
  root.style.setProperty('--tab-clip-top', Math.max(0, header?.getBoundingClientRect().bottom ?? 0) + 'px');
  root.dataset.tabMotion = direction > 0 ? 'forward' : 'backward';
  root.dataset.tabSnapshot = 'old';
  const transition = document.startViewTransition(() => {
    if (active !== transition) return;
    root.dataset.tabSnapshot = 'new';
    commit();
  });
  active = transition;
  // An interrupted capture still commits through the most recent navigation.
  void transition.ready.catch(() => {});
  void transition.finished.then(() => {
    if (active === transition) clearTransition();
  });
}
