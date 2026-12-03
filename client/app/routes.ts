import { useEffect, useState } from 'react';

export function useBrowserRoute() {
  const [hash, setHash] = useState(location.hash);
  const partyId = new URLSearchParams(location.search).get('party');

  useEffect(() => {
    const update = () => {
      setHash(location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);

  function clearHash() {
    const search = partyId === null ? '' : location.search;
    history.replaceState(null, '', location.pathname + search);
    setHash('');
  }

  return { partyId, hash, clearHash };
}

export function masterRoute(hash: string) {
  const [group, partyId, ...segments] = hash.slice(1).split('/').filter(Boolean);
  return group === 'parties' && partyId ? { partyId, segments } : null;
}
