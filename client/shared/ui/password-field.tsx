import { useId, useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Button } from './button';
import { Field, type FieldProps } from './field';
import { cn } from './shadcn/utils';

export function PasswordField({ visibilityLabel, id: suppliedId, className, ...props }: Omit<FieldProps, 'type' | 'inputAction' | 'ref'> & {
  visibilityLabel: string;
}) {
  const generatedId = useId();
  const id = suppliedId ?? generatedId;
  const input = useRef<HTMLInputElement>(null);
  const [visible, setVisible] = useState(false);
  // macOS can disable non-Roman input sources for native password fields.
  const textMask = navigator.platform.startsWith('Mac') && CSS.supports('-webkit-text-security', 'disc');
  const Icon = visible ? EyeOff : Eye;
  const label = (visible ? 'Скрыть ' : 'Показать ') + visibilityLabel;
  return <Field inputMode="text" autoCapitalize="none" autoCorrect="off" spellCheck={false} {...props}
    ref={input} id={id} type={textMask || visible ? 'text' : 'password'}
    className={cn(className, textMask && !visible && 'password-masked')} inputAction={
    <Button className="password-visibility" type="button" variant="ghost" size="icon"
      aria-label={label} aria-controls={id} aria-pressed={visible} onClick={event => {
        setVisible(!visible);
        if (event.detail > 0) input.current?.focus();
      }}>
      <Icon aria-hidden="true" />
    </Button>
  } />;
}
