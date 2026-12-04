import { useEffect } from 'react';
import { MasterApp } from './master-app';
import { PlayerApp } from './player-app';
import { useBrowserRoute } from './routes';

export function App() {
  const route = useBrowserRoute();
  useEffect(() => {
    document.title = route.isPlayer ? 'Карта персонажа' : 'Кабинет мастера';
  }, [route.isPlayer]);
  return route.isPlayer ? <PlayerApp hash={route.hash} clearHash={route.clearHash} />
    : <MasterApp hash={route.hash} clearHash={route.clearHash} />;
}
