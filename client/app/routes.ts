import { useEffect, useState } from 'react';
import { playerPath } from '../shared/navigation';

export function useBrowserRoute() {
  const [hash, setHash] = useState(location.hash);
  const isPlayer = location.pathname === playerPath;

  useEffect(() => {
    const update = () => {
      setHash(location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);

  function clearHash() {
    history.replaceState(null, '', location.pathname);
    setHash('');
  }

  return { isPlayer, hash, clearHash };
}

export function masterRoute(hash: string) {
  const [group, ...segments] = hash.slice(1).split('/').filter(Boolean);
  if (group === 'parties' && segments.length) {
    const [legacyId, ...legacySegments] = segments;
    return { legacyId, segments: legacySegments };
  }
  return { segments: group === 'party' ? segments : [] };
}
