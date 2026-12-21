import { useId, type ComponentProps, type ReactNode } from 'react';
import { Field as ShadcnField, FieldError, FieldLabel } from './shadcn/field';
import { Input } from './shadcn/input';
import { NativeSelect } from './shadcn/native-select';
import { Textarea } from './shadcn/textarea';

function LabeledField({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return <ShadcnField className="field" data-invalid={error ? true : undefined}>
    <FieldLabel htmlFor={id}>{label}</FieldLabel>
    {children}
    {error && <FieldError className="message" id={id + '-error'}>{error}</FieldError>}
  </ShadcnField>;
}

export type FieldProps = ComponentProps<'input'> & { label: string; error?: string; inputAction?: ReactNode };

export function Field({ label, error, inputAction, id: suppliedId, 'aria-describedby': describedBy, ...input }: FieldProps) {
  const generatedId = useId();
  const id = suppliedId ?? generatedId;
  const description = error ? [describedBy, id + '-error'].filter(Boolean).join(' ') : describedBy;
  const control = <Input {...input} id={id} aria-invalid={error ? true : input['aria-invalid']} aria-describedby={description} />;
  return <LabeledField id={id} label={label} error={error}>
    {inputAction ? <div className="field-input-action">{control}{inputAction}</div> : control}
  </LabeledField>;
}

export function Area({ label, id: suppliedId, ...props }: ComponentProps<'textarea'> & { label: string }) {
  const generatedId = useId();
  const id = suppliedId ?? generatedId;
  return <LabeledField id={id} label={label}>
    <Textarea rows={3} maxLength={32000} {...props} id={id} />
  </LabeledField>;
}

export function SelectField({ label, id: suppliedId, ...props }: ComponentProps<typeof NativeSelect> & { label: string }) {
  const generatedId = useId();
  const id = suppliedId ?? generatedId;
  return <LabeledField id={id} label={label}>
    <NativeSelect {...props} id={id} />
  </LabeledField>;
}
