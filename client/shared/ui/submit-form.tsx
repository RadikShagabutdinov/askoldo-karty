import { useState, type FormEvent, type ReactNode } from 'react';
import { Button } from './button';
import { Message } from './message';

export function SubmitForm({ children, label, pendingLabel, save, secondaryAction, additionalActions }: {
  children: ReactNode; label: string; pendingLabel: string; save: (data: FormData) => Promise<void>;
  secondaryAction?: { label: string; onClick: () => void }
  additionalActions?: (busy: boolean) => ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try { await save(data); }
    catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit}>
    <fieldset className="form-fields" disabled={busy}>{children}</fieldset>
    {error && <Message>{error}</Message>}
    <Button type="submit" disabled={busy}>{busy ? pendingLabel : label}</Button>
    {secondaryAction && <Button variant="ghost" disabled={busy} onClick={secondaryAction.onClick}>{secondaryAction.label}</Button>}
    {additionalActions?.(busy)}
  </form>;
}
