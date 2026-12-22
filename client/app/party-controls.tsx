import { useEffect, useRef, useState, type RefObject } from 'react';
import { Ellipsis } from 'lucide-react';
import { Popover } from 'radix-ui';
import { CompletionMessageEditor } from '@/features/completion-notice';
import { ChangeMasterPassword } from '@/features/change-master-password';
import { ResetParty } from '@/features/reset-party';
import { useStartParty } from '@/features/start-party';
import { Button, Message } from '@/shared/ui';

export function PartyControls({ run, started, screen, completionMessage, refresh, trigger, onPasswordChanged }: {
  run: number;
  started: boolean;
  screen: string;
  completionMessage: string;
  refresh: () => Promise<void>;
  trigger: RefObject<HTMLButtonElement | null>;
  onPasswordChanged: (changed: boolean) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [dialog, setDialog] = useState<'reset' | 'password' | 'completion' | null>(null);
  const openingDialog = useRef(false);
  const { start, busy, retry, error, incomplete } = useStartParty(run, refresh);

  useEffect(() => { setMenuOpen(false); }, [started, screen]);

  function openDialog(next: 'reset' | 'password' | 'completion') {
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
          <Button variant="secondary" onClick={() => openDialog('completion')}>Сообщение о восстановлении памяти</Button>
          <Button variant="secondary" onClick={() => openDialog('password')}>Сменить пароль</Button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
    {started && <ResetParty run={run} refresh={refresh} open={dialog === 'reset'}
      onOpenChange={next => setDialog(next ? 'reset' : null)}
      restoreFocus={() => trigger.current?.focus()} />}
    {dialog === 'completion' && <CompletionMessageEditor run={run} message={completionMessage} refresh={refresh}
      close={() => setDialog(null)} restoreFocus={() => trigger.current?.focus()} />}
    <ChangeMasterPassword open={dialog === 'password'} onOpenChange={next => setDialog(next ? 'password' : null)}
      onChanged={() => onPasswordChanged(true)} restoreFocus={() => trigger.current?.focus()} />
  </>;
}
