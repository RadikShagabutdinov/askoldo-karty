import { BookText, Box, Check, Clapperboard, Lock, LockOpen, MessageCircleQuestion, Music2 } from 'lucide-react';
import type { CSSProperties } from 'react';
import { entryKey, entryTitle, type Card } from '@/entities/game';
import { Item } from '@/shared/ui';

const memoryIcons = {
  free: BookText,
  item: Box,
  music: Music2,
  scene: Clapperboard,
  confirmation: MessageCircleQuestion,
};

export function PlayerCardPage({ card, openingLocked, onWait }: {
  card: Exclude<Card, { status: 'waiting' }>; openingLocked: boolean; onWait: (key: string) => void;
}) {
  let musicCount = 0;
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
      {card.entries.length ? <ul className="memory-grid" role="list">{card.entries.map(item => {
        const key = entryKey(item);
        const available = item.body !== undefined;
        const ready = !available && item.openable && !openingLocked;
        const viewed = available && Boolean(item.viewedAt);
        const StatusIcon = !available ? Lock : viewed ? Check : LockOpen;
        const Icon = memoryIcons[item.kind];
        const title = entryTitle(item);
        if (item.kind === 'music') musicCount++;
        const itemNumber = item.kind === 'item' ? '№ ' + item.itemNumber : '';
        const label = item.kind === 'music' ? item.hint.trim() || 'Музыка ' + musicCount
          : item.kind === 'item' ? item.name : title;
        const status = ready ? 'Можно открыть' : !available ? 'Закрыто' : viewed ? 'Прочитано' : 'Доступно, не прочитано';
        const accessibleName = item.kind === 'music' && available && label !== title
          ? label + '. ' + title : [itemNumber, label].filter(Boolean).join('. ');
        return <li key={key}>
          <Item className="memory-tile glass-surface" data-locked={!available} data-ready={ready} asChild>
            <a id={'memory-' + key} href={'#entry/' + key} aria-label={accessibleName + '. ' + status} onClick={event => {
              if (available || item.queued || !openingLocked) return;
              event.preventDefault();
              onWait(key);
            }}>
              <span className="memory-tile-icons" aria-hidden="true">
                <Icon className="memory-type-icon" />
                <StatusIcon className="memory-tile-status" />
              </span>
              <span>
                {itemNumber}
                {label && <span className="memory-tile-label">{label}</span>}
              </span>
            </a>
          </Item>
        </li>;
      })}</ul> : <p>На карте пока нет воспоминаний.</p>}
    </section>
  </>;
}
