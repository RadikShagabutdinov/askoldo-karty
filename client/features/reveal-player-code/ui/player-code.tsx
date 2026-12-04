import { useState } from 'react';
import { Button, Field, Message } from '../../../shared/ui';
import { masterParties, masterRequest, type Character } from '../../../entities/game';

export function PlayerCode({ partyId, person }: { partyId: string; person: Character }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return <section><h2>Данные для входа</h2>
      {person.hasCode ? <>
        <Button variant="secondary" disabled={busy} onClick={async () => {
          if (code) { setCode(''); return; }
          setBusy(true); setError('');
          try { const data = await masterRequest<{ code: string }>(masterParties + '/' + partyId + '/characters/' + person.id + '/code'); setCode(data.code); }
          catch (reason) { setError((reason as Error).message); }
          finally { setBusy(false); }
        }}>{code ? 'Скрыть код' : 'Показать код'}</Button>
        {code && <Field label="Секретный код игрока" readOnly value={code} onFocus={e => e.target.select()} />}
        {error && <Message>{error}</Message>}
      </> : <p>Секретный код ещё не задан.</p>}
    </section>;
}
