import { useEffect, useRef, useState, type RefObject } from 'react';
import { Ellipsis } from 'lucide-react';
import { Popover } from 'radix-ui';
import type { Character, VideoTask } from '@/entities/game';
import { VideoTaskEditor } from '@/features/video-reply';
import { GameMessagesEditor } from '@/features/completion-notice';
import { ChangeMasterPassword } from '@/features/change-master-password';
import { ResetParty } from '@/features/reset-party';
import { useStartParty } from '@/features/start-party';
import { Button, Message } from '@/shared/ui';

type Dialog = 'reset' | 'password' | 'messages' | 'video';

export function PartyControls({ run, people, videoTask, started, screen, completionMessage, openingWaitMessage, refresh, trigger, onPasswordChanged }: {
  run: number;
  videoTask: VideoTask;
  people: Character[];
  started: boolean;
  screen: string;
  completionMessage: string;
  openingWaitMessage: string;
  refresh: () => Promise<void>;
  trigger: RefObject<HTMLButtonElement | null>;
  onPasswordChanged: (changed: boolean) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const openingDialog = useRef(false);
  const { start, busy, retry, error, incomplete } = useStartParty(run, refresh);

  useEffect(() => { setMenuOpen(false); }, [started, screen]);

  function openDialog(next: Dialog) {
    openingDialog.current = true;
    setMenuOpen(false);
    setDialog(next);
    if (next === 'password') onPasswordChanged(false);
  }

  return <>
    <Popover.Root open={menuOpen} onOpenChange={setMenuOpen}>
      <Popover.Trigger asChild>
        <Button ref={trigger} className="cabinet-controls-trigger" variant="ghost" size="icon"
          aria-label="Управление партией">
          <Ellipsis aria-hidden="true" />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="cabinet-controls-menu" aria-label="Управление партией"
          align="end" sideOffset={8} collisionPadding={12} onCloseAutoFocus={event => {
            if (!openingDialog.current) return;
            // The confirmation dialog takes focus when it opens.
            event.preventDefault();
            openingDialog.current = false;
          }}>
          {started ? <Button variant="secondary" onClick={() => openDialog('reset')}>Сбросить прогресс</Button> : <>
            <Button aria-disabled={busy} onClick={start}>
              {busy ? 'Запускаем…' : retry ? 'Повторить' : 'Начать партию'}
            </Button>
            {error && <Message>{error}</Message>}
            {incomplete.length > 0 && <ul>{incomplete.map(person => <li key={person.number}>
              № {person.number} · {person.fields.join(', ')}
            </li>)}</ul>}
          </>}
          <Button variant="secondary" onClick={() => openDialog('messages')}>Игровые сообщения</Button>
          <Button variant="secondary" onClick={() => openDialog('video')}>Дополнительное воспоминание</Button>
          <Button variant="secondary" onClick={() => openDialog('password')}>Сменить пароль</Button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
    {started && <ResetParty run={run} refresh={refresh} open={dialog === 'reset'}
      onOpenChange={next => setDialog(next ? 'reset' : null)}
      restoreFocus={() => trigger.current?.focus()} />}
    {dialog === 'messages' && <GameMessagesEditor run={run} openingWaitMessage={openingWaitMessage} completionMessage={completionMessage} refresh={refresh}
      close={() => setDialog(null)} restoreFocus={() => trigger.current?.focus()} />}
    {dialog === 'video' && <VideoTaskEditor run={run} people={people} started={started} task={videoTask} refresh={refresh}
      close={() => setDialog(null)} restoreFocus={() => trigger.current?.focus()} />}
    <ChangeMasterPassword open={dialog === 'password'} onOpenChange={next => setDialog(next ? 'password' : null)}
      onChanged={() => onPasswordChanged(true)} restoreFocus={() => trigger.current?.focus()} />
  </>;
}
