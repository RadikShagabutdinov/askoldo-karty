import { useId, useState } from 'react';
import { Button, Message } from '../../../shared/ui';
import { masterPartyApi, masterRequest, type Character } from '../../../entities/game';

export function PlayerCode({ person }: { person: Character }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const valueId = useId();

  async function toggleCode() {
    if (busy) return;
    if (code) {
      setCode('');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const data = await masterRequest<{ code: string }>(masterPartyApi + '/characters/' + person.id + '/code');
      setCode(data.code);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <section>
    <h2>Данные для входа</h2>
    {person.hasCode ? <>
      <div className="player-code-row">
        <Button variant="secondary" aria-expanded={Boolean(code)} aria-controls={valueId}
          aria-disabled={busy} onClick={toggleCode}>{code ? 'Скрыть код' : 'Показать код'}</Button>
        <div id={valueId} className="player-code-value">
          {code ? <>
            <span className="sr-only">Секретный код игрока</span>
            <code tabIndex={0} onFocus={event => window.getSelection()?.selectAllChildren(event.currentTarget)}>{code}</code>
          </> : <span className="player-code-mask" aria-hidden="true">••••</span>}
        </div>
      </div>
      {error && <Message>{error}</Message>}
    </> : <p>Секретный код ещё не задан.</p>}
  </section>;
}
