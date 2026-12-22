import { useEffect, useRef, useState } from 'react';
import { loadLoginNumbers, loginPlayer } from '@/entities/game';
import { useRefresh, useScreenMotion } from '@/shared/lib';
import { Button, ConnectionMessage } from '@/shared/ui';
import { PlayerPinPad } from './player-pin-pad';

export function PlayerLoginPage({ refresh }: { refresh: () => Promise<void> }) {
  const { value: numbers, error, refresh: reloadNumbers } = useRefresh(loadLoginNumbers, true);
  const [selected, setSelected] = useState<string | null>(null);
  const [returnFocus, setReturnFocus] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  useScreenMotion(panel, selected ?? 'picker');
  useEffect(() => {
    if (numbers && selected !== null && !numbers.includes(selected)) setSelected(null);
  }, [numbers, selected]);

  if (selected !== null) return <div ref={panel} className="game-panel game-panel-compact glass-surface player-pin-panel">
    <h1>Персонаж № {selected}</h1>
    <PlayerPinPad key={selected} onReturn={() => {
      setReturnFocus(selected);
      setSelected(null);
      void reloadNumbers();
    }} login={async code => {
      await loginPlayer({ number: selected, code });
      await refresh();
    }} />
  </div>;

  return <div ref={panel} className="character-picker">
    <h1>Выберите своего персонажа</h1>
    {error ? <ConnectionMessage message={error} retry={reloadNumbers} />
      : !numbers ? <p role="status">Загружаем персонажей…</p>
      : numbers.length === 0 ? <>
        <p role="status">Пока нет персонажей для входа</p>
        <Button variant="secondary" onClick={reloadNumbers}>Обновить</Button>
      </> : <ul className="memory-grid" role="list">
        {numbers.map(number => <li key={number}>
          <button type="button" className="memory-tile character-choice glass-surface" autoFocus={number === returnFocus}
            onClick={() => setSelected(number)}>№ {number}</button>
        </li>)}
      </ul>}
  </div>;
}

export function PlayerWaitingPage() {
  return <h1>Партия ещё не началась</h1>;
}
