import { useId, type ComponentProps, type ReactNode } from 'react';

type FieldLabelProps = { id: string; label: string; error?: string; children: ReactNode };

function FieldLabel({ id, label, error, children }: FieldLabelProps) {
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    {children}
    {error && <p className="message" id={id + '-error'} role="alert">{error}</p>}
  </div>;
}

export type FieldProps = ComponentProps<'input'> & { label: string; error?: string };

export function Field({ label, error, id: suppliedId, 'aria-describedby': describedBy, ...input }: FieldProps) {
  const generatedId = useId();
  const id = suppliedId ?? generatedId;
  const description = error ? [describedBy, id + '-error'].filter(Boolean).join(' ') : describedBy;
  return <FieldLabel id={id} label={label} error={error}>
    <input {...input} id={id} aria-invalid={error ? true : input['aria-invalid']} aria-describedby={description} />
  </FieldLabel>;
}

export function Area({ label, id: suppliedId, ...props }: ComponentProps<'textarea'> & { label: string }) {
  const generatedId = useId();
  const id = suppliedId ?? generatedId;
  return <FieldLabel id={id} label={label}>
    <textarea rows={3} maxLength={32000} {...props} id={id} />
  </FieldLabel>;
}
