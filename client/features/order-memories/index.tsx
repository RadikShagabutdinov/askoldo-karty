import { characterEntries, masterPartyApi, masterRequest, memoryProgress, type Character, type Draft, type EditableEntry } from '@/entities/game';
import { go, partyPath } from '@/shared/navigation';
import { ActionLink, OrderEditor, Row } from '@/shared/ui';

function entryType(entry: EditableEntry) {
  switch (entry.kind) {
    case 'free': return 'Свободное';
    case 'item': return 'Предмет № ' + entry.itemNumber + ' · ' + (entry.pin ? 'PIN ' + entry.pin : 'PIN недоступен');
    case 'music': return 'Музыкальное';
    case 'confirmation': return 'По подтверждению игрока';
    case 'scene': return 'Сценическое';
  }
}

export function MemoryOrderEditor({ draft, person, refresh }: { draft: Draft; person: Character; refresh: () => Promise<void> }) {
  const path = partyPath + '/characters/' + person.id;
  const items = characterEntries(draft, person.id).map(entry => ({
    id: entry.source + '/' + entry.id, name: entry.name, detail: entryType(entry)
  }));
  return <OrderEditor items={items} title={'Порядок воспоминаний · № ' + person.number} noun="воспоминание"
    instructions={person.baseFixed
      ? 'Первое свободное воспоминание станет стартовым после сброса. Перетаскивайте строки за ручку или используйте стрелки.'
      : 'Первое свободное воспоминание станет стартовым. Перетаскивайте строки за ручку или используйте стрелки.'}
    saveOrder={(previousKeys, entryKeys) => masterRequest(masterPartyApi + '/characters/' + person.id + '/memories/order',
      { run: draft.run, previousKeys, entryKeys })}
    refresh={refresh} close={() => go(path)} />;
}

export function CharacterMemories({ draft, person }: { draft: Draft; person: Character }) {
  const path = partyPath + '/characters/' + person.id;
  const entries = characterEntries(draft, person.id);
  return <section>
    <div className="section-head"><h2>Воспоминания</h2>
      <ActionLink href={'#' + path + '/memories/new'}>Добавить воспоминание</ActionLink>
      {entries.length > 1 && <ActionLink href={'#' + path + '/order'}>Изменить порядок</ActionLink>}
    </div>
    {!draft.startedAt && !person.nextBaseId && <p>Добавьте свободное воспоминание, чтобы оно было доступно игроку сразу после входа.</p>}
    {draft.startedAt && !entries.length && <p>На карте пока нет воспоминаний.</p>}
    <div className="rows memory-progress-list">{entries.map(entry => {
      const id = entry.source + '/' + entry.id;
      const start = entry.kind === 'free' && entry.id === person.baseId;
      const next = entry.kind === 'free' && entry.id === person.nextBaseId && !start;
      const detail = entryType(entry) + (start ? ' · Стартовое' : next ? ' · Стартовое после сброса' : '');
      const progress = memoryProgress(entry.available, entry.viewedAt);
      const target = draft.startedAt ? path + '/entries/' + id
        : entry.source === 'scene' ? partyPath + '/scenes/' + entry.id : path + '/memories/' + entry.id;
      return <Row key={id} title={entry.name} path={target} className={draft.startedAt ? progress.className : undefined}
        detail={draft.startedAt ? detail + ' · ' + (entry.openable ? 'Можно открыть' : progress.label) : detail} />;
    })}</div>
  </section>;
}
