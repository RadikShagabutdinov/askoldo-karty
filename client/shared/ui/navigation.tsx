import { ArrowLeft, ChevronRight } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { Button } from './button';
import { Item } from './shadcn/item';
import { cn } from './shadcn/utils';

export function ActionLink(props: ComponentProps<'a'>) {
  return <Button asChild variant="link"><a {...props} /></Button>;
}

export function Back({ path, children, className }: { path: string; children: ReactNode; className?: string }) {
  return <ActionLink className={cn('back', className)} href={'#' + path}>
    <ArrowLeft aria-hidden="true" />{children}
  </ActionLink>;
}

export function ListItem({ className, ...props }: ComponentProps<typeof Item>) {
  return <Item {...props} className={cn('list-row', className)} />;
}

export function Row({ path, title, detail }: { path: string; title: string; detail?: ReactNode }) {
  return <ListItem asChild>
    <a href={'#' + path}>
      <span>{title}{detail && <small>{detail}</small>}</span><ChevronRight size={18} aria-hidden="true" />
    </a>
  </ListItem>;
}
