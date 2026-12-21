import { createRoot } from 'react-dom/client';
import { App } from './app';
import './styles.css';

const root = document.documentElement;
const navigationKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape', 'Enter', ' '];
// Keep programmatic focus while suppressing its outline after touch input.
root.toggleAttribute('data-touch-input', matchMedia('(hover: none) and (pointer: coarse)').matches);
document.addEventListener('pointerdown', event => {
  root.toggleAttribute('data-touch-input', event.pointerType === 'touch' || event.pointerType === 'pen');
}, { capture: true, passive: true });
document.addEventListener('keydown', event => {
  const editable = event.target instanceof Element && event.target.closest('input, textarea, [contenteditable]');
  if (event.key === 'Tab' || (!editable && navigationKeys.includes(event.key))) {
    root.removeAttribute('data-touch-input');
  }
}, { capture: true });

createRoot(document.getElementById('root')!).render(<App />);
