import { Field, type FieldProps } from '../../../shared/ui';

type PlayerCodeFieldProps = Omit<FieldProps, 'name' | 'type' | 'inputMode' | 'pattern' | 'maxLength' |
  'onBeforeInput' | 'onInput' | 'onPaste'>;

export function PlayerCodeField(props: PlayerCodeFieldProps) {
  return <Field {...props} name="code" type="password" inputMode="numeric"
    pattern="[0-9]{4}" maxLength={4} title="Введите четыре цифры."
    onBeforeInput={event => {
      if (event.data && /[^0-9]/.test(event.data)) event.preventDefault();
    }}
    onInput={event => {
      const input = event.currentTarget;
      const digits = input.value.replace(/[^0-9]/g, '').slice(0, 4);
      if (input.value === digits) return;
      const caret = input.value.slice(0, input.selectionStart ?? input.value.length).replace(/[^0-9]/g, '').length;
      input.value = digits;
      input.setSelectionRange(caret, caret);
    }}
    onPaste={event => {
      const text = event.clipboardData.getData('text');
      const digits = text.replace(/[^0-9]/g, '');
      if (text === digits) return;
      event.preventDefault();
      if (!digits) return;
      const input = event.currentTarget;
      const start = input.selectionStart ?? input.value.length;
      const end = input.selectionEnd ?? start;
      const available = 4 - input.value.length + end - start;
      input.setRangeText(digits.slice(0, available), start, end, 'end');
    }} />;
}
