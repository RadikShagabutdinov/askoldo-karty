import { useId, useRef, useState } from 'react';
import { masterParties, masterRequest, type Draft } from '../../../entities/game';
import { Button } from '../../../shared/ui';

export function ResetParty({ party, refresh }: {
  party: Pick<Draft, 'id' | 'name' | 'run'>;
  refresh: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const details = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function reset() {
    setBusy(true);
    setError('');
    try {
      await masterRequest(masterParties + '/' + party.id + '/reset', { run: party.run });
      await refresh();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <section>
    <Button className="secondary" onClick={() => {
      setError('');
      dialog.current?.showModal();
    }}>Сброс после репетиции</Button>
    <dialog ref={dialog} className="reset-dialog" aria-labelledby={title} aria-describedby={details}
      onCancel={event => { if (busy) event.preventDefault(); }}>
      <h2 id={title}>Сбросить прогресс?</h2>
      <div id={details}>
        <p>Партия «{party.name}» вернётся в ожидание старта. Предметы, сцены и музыкальные ячейки закроются.</p>
        <p>Персонажи, ссылка, коды, вложения и исправленные тексты сохранятся.</p>
      </div>
      {error && <p className="message" role="alert">{error}</p>}
      <div className="reset-actions">
        <Button autoFocus className="secondary" disabled={busy} onClick={() => dialog.current?.close()}>Отмена</Button>
        <Button disabled={busy} onClick={reset}>{busy ? 'Сбрасываем…' : 'Сбросить и ждать старта'}</Button>
      </div>
    </dialog>
  </section>;
}
