import { useEffect, useState } from 'react';
import { partyPath } from '../shared/navigation';

export type Role = 'player' | 'master';

function roleForHash(hash: string): Role {
  const [group] = hash.slice(1).split('/').filter(Boolean);
  return group === 'party' || group === 'parties' ? 'master' : 'player';
}

export function useBrowserRoute() {
  const [hash, setHash] = useState(location.hash);
  const role = roleForHash(hash);

  useEffect(() => {
    const update = () => {
      setHash(location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', update);
    window.addEventListener('popstate', update);
    return () => {
      window.removeEventListener('hashchange', update);
      window.removeEventListener('popstate', update);
    };
  }, []);

  function selectRole(next: Role) {
    const nextHash = next === 'master' ? '#' + partyPath : '';
    history.pushState(null, '', '/' + nextHash);
    setHash(nextHash);
    window.scrollTo(0, 0);
  }

  function resetRoute() {
    if (roleForHash(location.hash) !== role) return;
    const baseHash = role === 'master' ? '#' + partyPath : '';
    history.replaceState(null, '', '/' + baseHash);
    setHash(baseHash);
    window.scrollTo(0, 0);
  }

  return { role, hash, selectRole, resetRoute };
}

export function masterRoute(hash: string) {
  const [group, ...segments] = hash.slice(1).split('/').filter(Boolean);
  if (group === 'parties' && segments.length) {
    const [legacyId, ...legacySegments] = segments;
    return { legacyId, segments: legacySegments };
  }
  return { segments: group === 'party' ? segments : [] };
}
