import { useId, type ComponentProps } from 'react';
import { Checkbox } from './shadcn/checkbox';
import { Label } from './shadcn/label';

export function CheckField({ label, ...props }: Omit<ComponentProps<typeof Checkbox>, 'id'> & { label: string }) {
  const id = useId();
  return <div className="check-field">
    <Checkbox {...props} id={id} />
    <Label htmlFor={id}>{label}</Label>
  </div>;
}
