import { Availability, entryKey, entryTitle, type Card } from '../../../entities/game';
import { Item } from '../../../shared/ui';

export function PlayerCardPage({ card }: { card: Extract<Card, { status: 'started' }> }) {
  return <>
    <h1>Персонаж № {card.number}</h1>
    <p className="subtitle">{card.trait1} · {card.trait2}</p>
    <section aria-labelledby="memories-heading">
      <h2 id="memories-heading">Мои воспоминания</h2>
      {card.entries.length ? <ul className="memory-grid">{card.entries.map(item =>
        <li key={entryKey(item)}><Item className="memory-tile" asChild>
          <a href={'#entry/' + entryKey(item)}>
            <span>{entryTitle(item)}</span><small><Availability available={item.body !== undefined} /></small>
          </a>
        </Item></li>)}</ul> : <p>На карте пока нет воспоминаний.</p>}
    </section>
  </>;
}
