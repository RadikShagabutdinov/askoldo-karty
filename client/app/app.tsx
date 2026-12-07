import { useEffect, useRef, type ReactNode } from 'react';
import { useScreenMotion } from '../shared/lib';
import { AccessShell } from './access-shell';
import { MasterApp } from './master-app';
import { PlayerApp } from './player-app';
import { useBrowserRoute, type Role } from './routes';
import { roles } from './tab-motion';

export function App() {
  const route = useBrowserRoute();
  const focusRole = useRef<Role | null>(null);
  const accessPanel = useRef<HTMLDivElement>(null);
  useScreenMotion(accessPanel, route.role, 'fade', roles.indexOf(route.role));
  useEffect(() => {
    document.title = route.role === 'player' ? 'Карта персонажа' : 'Кабинет мастера';
  }, [route.role]);

  function renderAccess(content: ReactNode) {
    return <AccessShell role={route.role} focusRole={focusRole} panelRef={accessPanel} onRoleChange={role => {
      focusRole.current = role;
      route.selectRole(role);
    }}>{content}</AccessShell>;
  }

  return route.role === 'player'
    ? <PlayerApp hash={route.hash} resetRoute={route.resetRoute} renderAccess={renderAccess} />
    : <MasterApp hash={route.hash} resetRoute={route.resetRoute} renderAccess={renderAccess} />;
}
