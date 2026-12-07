import { useRef, useState } from 'react';
import { loadLoginNumbers, loginPlayer } from '../../../entities/game';
import { useRefresh, useScreenMotion } from '../../../shared/lib';
import { Button, ConnectionMessage, Field, SubmitForm } from '../../../shared/ui';

export function PlayerLoginPage({ refresh }: { refresh: () => Promise<void> }) {
  const { value: numbers, error, refresh: reloadNumbers } = useRefresh(loadLoginNumbers, false);
  const [selected, setSelected] = useState<string | null>(null);
  const [returnFocus, setReturnFocus] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  useScreenMotion(panel, selected ?? 'picker');

  if (selected !== null) return <div ref={panel} className="game-panel game-panel-compact glass-surface">
    <h1>Персонаж № {selected}</h1>
    <SubmitForm label="Войти" pendingLabel="Входим…" secondaryAction={{ label: 'Выбрать другого персонажа', onClick: () => {
      setReturnFocus(selected);
      setSelected(null);
      void reloadNumbers();
    } }} save={async data => {
      await loginPlayer({ number: selected, code: data.get('code') });
      await refresh();
    }}>
      <input type="hidden" name="number" value={selected} autoComplete="username" />
      <Field autoFocus label="Секретный код" name="code" type="password" maxLength={256} autoComplete="current-password" required />
    </SubmitForm>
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
