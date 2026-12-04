import type { ComponentProps } from 'react';
import { Button as ShadcnButton } from './shadcn/button';
import { cn } from './shadcn/utils';

export function Button({ type, variant = 'default', asChild, className, ...props }: ComponentProps<typeof ShadcnButton>) {
  return <ShadcnButton {...props} asChild={asChild} variant={variant}
    type={type ?? (asChild ? undefined : 'button')} className={cn('game-button', className)} />;
}
