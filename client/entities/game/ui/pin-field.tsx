import { Field, type FieldProps } from '@/shared/ui';

type PinFieldProps = Omit<FieldProps, 'label' | 'name' | 'type' | 'inputMode' | 'pattern' | 'maxLength'>;

export function PinField(props: PinFieldProps) {
  return <Field {...props} label="PIN с наклейки" name="pin" type="text"
    inputMode="numeric" pattern="[0-9]+" maxLength={256} />;
}
