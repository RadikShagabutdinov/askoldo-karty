import { Tabs } from 'radix-ui';
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { useTabSwipe } from '../shared/lib';
import { GameShell } from './game-shell';
import type { Role } from './routes';

const roles = ['player', 'master'] as const;

export function AccessShell({ role, onRoleChange, focusRole, children }: {
  role: Role;
  onRoleChange: (role: Role) => void;
  focusRole: RefObject<Role | null>;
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
        <Tabs.Trigger ref={role === 'player' ? activeTab : undefined} value="player">Для игроков</Tabs.Trigger>
        <Tabs.Trigger ref={role === 'master' ? activeTab : undefined} value="master">Для мастера</Tabs.Trigger>
      </Tabs.List>
      <Tabs.Content className="access-panel" value="player">{role === 'player' && children}</Tabs.Content>
      <Tabs.Content className="access-panel" value="master">{role === 'master' && children}</Tabs.Content>
    </Tabs.Root>
  </GameShell>;
}
