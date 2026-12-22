import { BookText, Box, Check, Clapperboard, Lock, Music2 } from 'lucide-react';
import type { CSSProperties } from 'react';
import { entryKey, entryTitle, type Card } from '@/entities/game';
import { Item } from '@/shared/ui';

const memoryTypes = {
  free: { label: 'Память', Icon: BookText },
  item: { label: 'Предмет', Icon: Box },
  music: { label: 'Музыка', Icon: Music2 },
  scene: { label: 'Сцена', Icon: Clapperboard },
};

export function PlayerCardPage({ card }: { card: Exclude<Card, { status: 'waiting' }> }) {
  const counts = { free: 0, music: 0, scene: 0 };
  return <>
    <div className="character-identity">
      <h1 id="character-title" tabIndex={-1}>
        <span className="sr-only">Персонаж № </span>
        <span className="character-number" style={{ '--number-length': card.number.length } as CSSProperties}>
          {card.number}
        </span>
      </h1>
      <p className="character-traits">{card.qualities.map(quality => quality.name).join(' · ') || 'Черты пока не указаны'}</p>
    </div>
    <section className="player-memories" aria-labelledby="memories-heading">
      <h2 id="memories-heading">Мои воспоминания</h2>
      {card.status === 'intro' && <p role="status">Остальные воспоминания можно будет открывать через 10 минут после начала партии.</p>}
      {card.entries.length ? <ul className="memory-grid" role="list">{card.entries.map(item => {
        const key = entryKey(item);
        const available = item.body !== undefined;
        const viewed = available && Boolean(item.viewedAt);
        const { label, Icon } = memoryTypes[item.kind];
        const shortTitle = item.kind === 'item' ? '№ ' + item.itemNumber : label + ' ' + ++counts[item.kind];
        return <li key={key}>
          <Item className="memory-tile glass-surface" data-locked={!available} asChild>
            <a id={'memory-' + key} href={'#entry/' + key}>
              <Icon className="memory-type-icon" aria-hidden="true" />
              <span>{shortTitle}</span>
              {!available && <Lock className="memory-lock" aria-hidden="true" />}
              {viewed && <Check className="memory-viewed" aria-hidden="true" />}
              <span className="sr-only">. {entryTitle(item)}. {!available ? 'Закрыто' : viewed ? 'Прочитано' : 'Доступно, не прочитано'}</span>
            </a>
          </Item>
        </li>;
      })}</ul> : <p>На карте пока нет воспоминаний.</p>}
    </section>
  </>;
}
