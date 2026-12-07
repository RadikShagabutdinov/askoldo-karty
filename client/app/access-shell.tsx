import { Tabs } from 'radix-ui';
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { useTabSwipe } from '../shared/lib';
import { GameShell } from './game-shell';
import type { Role } from './routes';
import { roles, TabIndicator } from './tab-motion';

export function AccessShell({ role, onRoleChange, focusRole, panelRef, children }: {
  role: Role;
  onRoleChange: (role: Role) => void;
  focusRole: RefObject<Role | null>;
  panelRef: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}) {
  const activeTab = useRef<HTMLButtonElement>(null);
  const swipe = useTabSwipe(roles, role, onRoleChange);

  useLayoutEffect(() => {
    if (focusRole.current !== role) return;
    focusRole.current = null;
    activeTab.current?.focus();
  }, [focusRole, role]);

  return <GameShell map>
    <Tabs.Root value={role} activationMode="manual" {...swipe}
      onValueChange={value => onRoleChange(value === 'master' ? 'master' : 'player')}>
      <Tabs.List className="access-tabs glass-surface" aria-label="Вход в игру">
        <TabIndicator index={roles.indexOf(role)} />
        <Tabs.Trigger ref={role === 'player' ? activeTab : undefined} value="player">Для игроков</Tabs.Trigger>
        <Tabs.Trigger ref={role === 'master' ? activeTab : undefined} value="master">Для мастера</Tabs.Trigger>
      </Tabs.List>
      {roles.map(value => <Tabs.Content key={value} ref={role === value ? panelRef : undefined}
        className="access-panel" value={value}>{role === value && children}</Tabs.Content>)}
    </Tabs.Root>
  </GameShell>;
}
