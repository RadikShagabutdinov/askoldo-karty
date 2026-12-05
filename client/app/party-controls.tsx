import { useEffect, useRef, useState, type RefObject } from 'react';
import { Ellipsis } from 'lucide-react';
import { Popover } from 'radix-ui';
import { ResetParty } from '../features/reset-party';
import { useStartParty } from '../features/start-party';
import { Button, Message } from '../shared/ui';

export function PartyControls({ run, started, tab, refresh, trigger }: {
  run: number;
  started: boolean;
  tab: string;
  refresh: () => Promise<void>;
  trigger: RefObject<HTMLButtonElement | null>;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const openingReset = useRef(false);
  const { start, busy, retry, error, incomplete } = useStartParty(run, refresh);

  useEffect(() => { setMenuOpen(false); }, [started, tab]);

  function openReset() {
    openingReset.current = true;
    setMenuOpen(false);
    setResetOpen(true);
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
            if (!openingReset.current) return;
            // The confirmation dialog takes focus when it opens.
            event.preventDefault();
            openingReset.current = false;
          }}>
          {started ? <Button variant="secondary" onClick={openReset}>Сбросить прогресс</Button> : <>
            <Button aria-disabled={busy} onClick={start}>
              {busy ? 'Запускаем…' : retry ? 'Повторить' : 'Начать партию'}
            </Button>
            {error && <Message>{error}</Message>}
            {incomplete.length > 0 && <ul>{incomplete.map(person => <li key={person.number}>
              № {person.number} · {person.fields.join(', ')}
            </li>)}</ul>}
          </>}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
    {started && <ResetParty run={run} refresh={refresh} open={resetOpen} onOpenChange={setResetOpen}
      restoreFocus={() => trigger.current?.focus()} />}
  </>;
}
