import { useState } from 'react';
import { Button, Disclosure, Field } from '../../../shared/ui';

export function PlayerLink({ partyId }: { partyId: string }) {
  const [copied, setCopied] = useState('');
  const link = new URL('/', location.origin);
  link.searchParams.set('party', partyId);
  return <Disclosure label="Ссылка для игроков">
    <Field label="Общая ссылка партии" readOnly value={link.href} onFocus={e => e.target.select()} />
    <Button variant="secondary" onClick={async () => {
      try { await navigator.clipboard.writeText(link.href); setCopied('Ссылка скопирована.'); }
      catch { setCopied('Выделите и скопируйте ссылку из поля.'); }
    }}>Скопировать ссылку</Button><span role="status">{copied}</span>
  </Disclosure>;
}
