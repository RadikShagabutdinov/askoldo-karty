import { useState, type ReactNode } from 'react';
import { masterRequest } from '@/entities/game';
import { go } from '@/shared/navigation';
import { AlertDialog, AlertDialogTrigger, Button, ConfirmationContent } from '@/shared/ui';

export function DeleteRecord({ url, run, version, path, label, title, children, refresh, disabled }: {
  url: string; run: number; version: number; path: string; label: string; title: string;
  children: ReactNode; refresh: () => Promise<void>; disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await masterRequest(url, { run, version });
      await refresh();
      go(path);
      setOpen(false);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <AlertDialog open={open} onOpenChange={next => {
    if (busy) return;
    if (!next) {
      if (error) void refresh();
      setError('');
    }
    setOpen(next);
  }}>
    <AlertDialogTrigger asChild><Button variant="destructive" disabled={disabled}>{label}</Button></AlertDialogTrigger>
    <ConfirmationContent title={title} busy={busy} error={error} destructive
      confirmLabel={busy ? 'Удаляем…' : label} onConfirm={remove}>
      {children}
    </ConfirmationContent>
  </AlertDialog>;
}
