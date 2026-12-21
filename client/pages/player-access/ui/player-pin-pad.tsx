import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Delete } from 'lucide-react';
import { Button, Message } from '../../../shared/ui';

const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export function PlayerPinPad({ login, onReturn }: { login: (code: string) => Promise<void>; onReturn: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const code = useRef('');
  const [entered, setEntered] = useState(0);
  const [error, setError] = useState('');
  const busy = entered === 4;

  useEffect(() => { panel.current?.focus({ preventScroll: true }); }, []);

  async function submit(value: string) {
    try {
      await login(value);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      code.current = '';
      setEntered(0);
      panel.current?.focus({ preventScroll: true });
    }
  }

  function enter(value: string) {
    if (code.current.length === 4 || !value) return;
    code.current = (code.current + value).slice(0, 4);
    setEntered(code.current.length);
    setError('');
    if (code.current.length === 4) void submit(code.current);
  }

  function removeDigit() {
    if (code.current.length === 4) return;
    code.current = code.current.slice(0, -1);
    setEntered(code.current.length);
  }

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (/^[0-9]$/.test(event.key)) {
      event.preventDefault();
      if (!event.repeat) enter(event.key);
    } else if (event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault();
      removeDigit();
    }
  }

  return <div ref={panel} className="player-pin" role="group" aria-labelledby="player-pin-label"
    aria-busy={busy} tabIndex={-1} onKeyDown={handleKey} onPaste={event => {
      event.preventDefault();
      enter(event.clipboardData.getData('text').replace(/[^0-9]/g, ''));
    }}>
    <p className="player-pin-label" id="player-pin-label">Секретный код (4 цифры)</p>
    <div className="player-pin-dots" aria-hidden="true">
      {Array.from({ length: 4 }, (_, index) => <span key={index} data-filled={index < entered} />)}
    </div>
    <span className="sr-only" role="status">Введено {entered} из 4 цифр</span>
    <div className="player-pin-keypad">
      {digits.map(digit => <Button key={digit} variant="secondary" disabled={busy} onClick={() => enter(digit)}>{digit}</Button>)}
      <Button className="player-pin-zero" variant="secondary" disabled={busy} onClick={() => enter('0')}>0</Button>
      <Button className="player-pin-delete" variant="ghost" disabled={busy || !entered} onClick={removeDigit}
        aria-label="Удалить последнюю цифру"><Delete aria-hidden="true" /></Button>
    </div>
    {busy && <Message role="status">Входим…</Message>}
    {error && <Message>{error}</Message>}
    <Button variant="ghost" disabled={busy} onClick={onReturn}>Выбрать другого персонажа</Button>
  </div>;
}
