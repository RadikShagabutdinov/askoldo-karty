import { masterPartyApi, MemoryImage } from '../../../entities/game';
import { CheckField, Field } from '../../../shared/ui';

export function ImageField({ saved, name = 'image' }: { saved?: string | null; name?: string }) {
  return <>
    {saved && <MemoryImage src={masterPartyApi + '/images/' + saved} />}
    <Field label={saved ? 'Заменить изображение' : 'Изображение'} type="file" name={name}
      accept="image/jpeg,image/png,image/webp" />
    <small>JPEG, PNG или WebP, до 8 МиБ.</small>
    {saved && <CheckField name={'remove-' + name} label="Удалить изображение" />}
  </>;
}
