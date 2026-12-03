import { masterRequest } from '../../../entities/game';

export function saveMedia(url: string, record: object, data: FormData) {
  const upload = new FormData();
  for (const [name, value] of data) {
    if (value instanceof File && value.name) upload.append(name, value);
  }
  if (!Array.from(upload.keys()).length) return masterRequest(url, record);
  upload.append('record', JSON.stringify(record));
  return masterRequest(url, upload);
}
