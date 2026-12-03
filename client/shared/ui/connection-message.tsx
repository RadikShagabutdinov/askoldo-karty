import type { ReactNode } from 'react';
import { Button } from './button';

export function ConnectionMessage({ message, retry, children }: {
  message: string; retry: () => void; children?: ReactNode;
}) {
  return <div className="connection">
    <p className="message" role="alert">{message}</p>
    <Button className="secondary" onClick={retry}>Повторить</Button>
    {children}
  </div>;
}
