import { useState } from 'react';
import { masterPartyApi, masterRequest } from '@/entities/game';
import { AlertDialog, ConfirmationContent } from '@/shared/ui';

export function ResetParty({ run, refresh, open, onOpenChange, restoreFocus }: {
  run: number;
  refresh: () => Promise<void>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restoreFocus: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function reset() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await masterRequest(masterPartyApi + '/reset', { run });
      await refresh();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <AlertDialog open={open} onOpenChange={next => {
    if (busy) return;
    if (!next) setError('');
    onOpenChange(next);
  }}>
    <ConfirmationContent title="Сбросить прогресс?" busy={busy} error={error}
      confirmLabel={busy ? 'Сбрасываем…' : 'Сбросить и ждать старта'} onConfirm={reset}
      onCloseAutoFocus={event => {
        event.preventDefault();
        restoreFocus();
      }}>
      <p>Партия вернётся в ожидание старта. Игрокам снова будет доступно только базовое воспоминание. Пауза между воспоминаниями вернётся к 5 минутам. Полученные за сцены качества удалятся.</p>
      <p>Ссылки игроков на песни удалятся. Видеоответы станут недоступны. Через сутки начнётся удаление файлов с сервера.</p>
      <p>Персонажи, ссылка, коды, материалы мастера и настройки дополнительного воспоминания сохранятся.</p>
    </ConfirmationContent>
  </AlertDialog>;
}
