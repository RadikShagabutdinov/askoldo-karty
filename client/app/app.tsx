import { useEffect } from 'react';
import { MasterApp } from './master-app';
import { PlayerApp } from './player-app';
import { useBrowserRoute } from './routes';

export function App() {
  const route = useBrowserRoute();
  const isMaster = route.partyId === null;
  useEffect(() => {
    document.title = isMaster ? 'Кабинет мастера' : 'Карта персонажа';
  }, [isMaster]);
  if (route.partyId === null) {
    return <MasterApp hash={route.hash} clearHash={route.clearHash} />;
  }
  return <PlayerApp key={route.partyId} partyId={route.partyId} hash={route.hash} clearHash={route.clearHash} />;
}
