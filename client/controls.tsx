import { useId, type ComponentProps } from 'react';

type FieldProps = ComponentProps<'input'> & { label: string; error?: string };
export function Field({ label, error, ...input }: FieldProps) {
  const id = useId();
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    <input {...input} id={id} aria-invalid={error ? true : undefined}
      aria-describedby={error ? id + '-error' : undefined} />
    {error && <p className="message" id={id + '-error'} role="alert">{error}</p>}
  </div>;
}

export function Button({ type = 'button', ...props }: ComponentProps<'button'>) {
  return <button type={type} {...props} />;
}
