import type { ReactNode } from 'react';
import { Alert } from './shadcn/alert';
import { cn } from './shadcn/utils';

export function Message({ children, className, role = 'alert' }: {
  children: ReactNode; className?: string; role?: 'alert' | 'status';
}) {
  return <Alert className={cn('message', className)} role={role}>{children}</Alert>;
}
