import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from './button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './shadcn/collapsible';

export function Disclosure({ label, children }: { label: string; children: ReactNode }) {
  return <Collapsible className="share">
    <CollapsibleTrigger asChild>
      <Button variant="ghost" className="disclosure-trigger"><ChevronRight aria-hidden="true" />{label}</Button>
    </CollapsibleTrigger>
    <CollapsibleContent>{children}</CollapsibleContent>
  </Collapsible>;
}
