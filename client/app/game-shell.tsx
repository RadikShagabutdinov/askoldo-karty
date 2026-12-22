import { LogOut } from 'lucide-react';
import type { ReactNode, RefObject } from 'react';
import { Button } from '@/shared/ui';

export function GameExit({ logout, leaving }: { logout: () => void; leaving?: boolean }) {
  return <Button className="game-exit" variant="ghost" disabled={leaving} onClick={logout}>
    <LogOut aria-hidden="true" />{leaving ? 'Выходим…' : 'Выйти'}
  </Button>;
}

export function GameShell({ children, logout, leaving, back, notification, panelRef, map = false, compact = false }: {
  children: ReactNode;
  logout?: () => void;
  leaving?: boolean;
  back?: ReactNode;
  notification?: ReactNode;
  panelRef?: RefObject<HTMLElement | null>;
  map?: boolean;
  compact?: boolean;
}) {
  return <div className="game-shell">
    {logout && <header className="game-toolbar">
      {back}
      {notification}
      <GameExit logout={logout} leaving={leaving} />
    </header>}
    <main ref={panelRef} className={map ? 'game-map' : compact ? 'glass-surface game-panel game-panel-compact' : 'glass-surface game-panel'}>
      {children}
    </main>
  </div>;
}
