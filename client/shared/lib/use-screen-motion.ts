import { useLayoutEffect, useRef, type RefObject } from 'react';

const fade = [{ opacity: 0.64 }, { opacity: 1 }];
const motions = {
  fade: { duration: 180, keyframes: fade },
  detail: {
    duration: 210,
    keyframes: [{ opacity: 0.64, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }]
  },
  memory: {
    duration: 280,
    keyframes: [
      { opacity: 0.56, transform: 'translateY(10px) scale(0.98)', transformOrigin: 'center top' },
      { opacity: 1, transform: 'none', transformOrigin: 'center top' }
    ]
  },
  return: { duration: 150, keyframes: [{ opacity: 0.76 }, { opacity: 1 }] }
} satisfies Record<string, { duration: number; keyframes: Keyframe[] }>;

export function useScreenMotion(
  panel: RefObject<HTMLElement | null>,
  screen: string | null,
  motion: keyof typeof motions = 'fade',
  tab?: number
) {
  const previous = useRef({ screen, tab });

  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = { screen, tab };
    const element = panel.current;
    if (from.screen === null || screen === null || from.screen === screen ||
        typeof element?.animate !== 'function') return;

    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (preference.matches) return;

    const direction = (tab ?? 0) - (from.tab ?? 0);
    if (direction && document.documentElement.dataset.tabMotion) return;
    const { keyframes, duration } = direction ? {
      duration: 240,
      keyframes: [
        { opacity: 0, transform: 'translateX(' + (direction > 0 ? 32 : -32) + 'px)' },
        { opacity: 1, transform: 'none' }
      ]
    } : motions[motion];
    const animation = element.animate(keyframes, { duration, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
    function stopWhenReduced(event: MediaQueryListEvent) {
      if (event.matches) animation.cancel();
    }
    preference.addEventListener('change', stopWhenReduced);
    return () => {
      preference.removeEventListener('change', stopWhenReduced);
      animation.cancel();
    };
  }, [panel, screen, motion, tab]);
}
