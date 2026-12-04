import { useState } from 'react';
import { playerPath } from '../../../shared/navigation';
import { Button, Disclosure, Field } from '../../../shared/ui';

export function PlayerLink() {
  const [copied, setCopied] = useState('');
  const link = new URL(playerPath, location.origin);
  return <Disclosure label="Ссылка для игроков">
    <Field label="Ссылка для входа" readOnly value={link.href} onFocus={e => e.target.select()} />
    <Button variant="secondary" onClick={async () => {
      try { await navigator.clipboard.writeText(link.href); setCopied('Ссылка скопирована.'); }
      catch { setCopied('Выделите и скопируйте ссылку из поля.'); }
    }}>Скопировать ссылку</Button>
    <div role="status" className="subtitle">{copied}</div>
  </Disclosure>;
}
