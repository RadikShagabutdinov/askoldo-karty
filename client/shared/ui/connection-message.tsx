import type { ReactNode } from 'react';
import { Button } from './button';
import { Message } from './message';

export function ConnectionMessage({ message, retry, children }: {
  message: string; retry: () => void; children?: ReactNode;
}) {
  return <div className="connection">
    <Message>{message}</Message>
    <Button variant="secondary" onClick={retry}>Повторить</Button>
    {children}
  </div>;
}
