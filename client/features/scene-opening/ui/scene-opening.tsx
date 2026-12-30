import { useState } from 'react';
import { masterPartyApi, masterRequest, type Scene } from '@/entities/game';
import { AlertDialog, AlertDialogTrigger, Button, ConfirmationContent, Message } from '@/shared/ui';

const actions = {
  open: {
    label: 'Открыть сцену',
    pending: 'Открываем…',
    description: 'Участники получат доступ к своим фрагментам, изображениям и ранее присвоенным качествам.'
  },
  close: {
    label: 'Отменить открытие',
    pending: 'Закрываем…',
    description: 'Фрагменты, изображения и качества этой сцены снова скроются у участников.'
  }
} as const;

export function SceneOpening({ scene, run, refresh, videoTask }: { scene: Scene; videoTask: boolean; run: number; refresh: () => Promise<void> }) {
  const action = scene.openedAt ? 'close' : 'open';
  const [confirmation, setConfirmation] = useState<{ action: keyof typeof actions; version: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const copy = actions[confirmation?.action ?? action];

  async function confirm() {
    if (busy || !confirmation) return;
    setBusy(true);
    setError('');
    try {
      await masterRequest(`${masterPartyApi}/scenes/${scene.id}/${confirmation.action}`, { run, version: confirmation.version });
      await refresh();
      setConfirmation(null);
    } catch (reason) {
      const failure = reason as Error & { status?: number };
      if (failure.status === 409) {
        await refresh();
        setConfirmation(null);
        setNotice(failure.message);
      } else {
        setError(failure.message);
      }
    } finally {
      setBusy(false);
    }
  }

  return <>
    <AlertDialog open={confirmation !== null} onOpenChange={open => {
      if (busy) return;
      setError('');
      if (open) setNotice('');
      setConfirmation(open ? { action, version: scene.version } : null);
    }}>
      <AlertDialogTrigger asChild><Button variant={action === 'close' ? 'secondary' : 'default'}>
        {actions[action].label}
      </Button></AlertDialogTrigger>
      <ConfirmationContent title={copy.label + '?'} busy={busy} error={error} onConfirm={confirm}
        confirmLabel={busy ? copy.pending : error ? 'Повторить' : copy.label}>
        <p><strong>«{scene.name}»</strong></p>
        <p>{copy.description}</p>
        {videoTask && <p>{confirmation?.action === 'open'
          ? 'Все игроки сразу увидят дополнительное воспоминание и смогут отправить видео.'
          : 'Дополнительное воспоминание скроется у всех игроков. Полученные видео останутся у мастеров.'}</p>}
      </ConfirmationContent>
    </AlertDialog>
    {notice && <Message>{notice}</Message>}
  </>;
}
