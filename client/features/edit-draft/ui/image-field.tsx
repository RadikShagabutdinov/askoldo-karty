import { masterParties, MemoryImage } from '../../../entities/game';
import { Field } from '../../../shared/ui';

export function ImageField({ partyId, saved, name = 'image' }: { partyId: string; saved?: string | null; name?: string }) {
  return <>
    {saved && <MemoryImage src={masterParties + '/' + partyId + '/images/' + saved} />}
    <Field label={saved ? 'Заменить изображение' : 'Изображение'} type="file" name={name}
      accept="image/jpeg,image/png,image/webp" />
    <small>JPEG, PNG или WebP, до 8 МиБ.</small>
    {saved && <label className="file-remove"><input type="checkbox" name={'remove-' + name} /> Удалить изображение</label>}
  </>;
}
