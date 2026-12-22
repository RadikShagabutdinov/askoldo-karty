import type { ComponentProps, ReactNode } from 'react';
import { Button } from './button';
import { Message } from './message';
import { AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from './shadcn/alert-dialog';

export function ConfirmationContent({ title, children, busy, error, confirmLabel, onConfirm, onCloseAutoFocus, destructive = false }: {
  title: string; children: ReactNode; busy: boolean; error: string; confirmLabel: string; onConfirm: () => void;
  onCloseAutoFocus?: ComponentProps<typeof AlertDialogContent>['onCloseAutoFocus'];
  destructive?: boolean;
}) {
  return <AlertDialogContent className="confirmation-dialog" onCloseAutoFocus={onCloseAutoFocus}
    onEscapeKeyDown={event => { if (busy) event.preventDefault(); }}>
    <AlertDialogTitle>{title}</AlertDialogTitle>
    <AlertDialogDescription asChild><div className="confirmation-description">{children}</div></AlertDialogDescription>
    {error && <Message>{error}</Message>}
    <div className="confirmation-actions">
      <AlertDialogCancel className="game-button" variant="secondary" disabled={busy}>Отмена</AlertDialogCancel>
      <Button variant={destructive ? 'destructive' : 'default'} aria-disabled={busy} onClick={event => {
        if (busy) return;
        event.currentTarget.focus();
        onConfirm();
      }}>{confirmLabel}</Button>
    </div>
  </AlertDialogContent>;
}
