'use client';
import { useState } from 'react';
import Link from 'next/link';
import { recurring, type Entry } from './links';
import css from './ExperienceMap.module.css';

type Thread = { saved?: boolean; title: string; why: string; entries: Entry[] };
export function threads(records: Entry[]): Thread[] {
  const cards = new Map(
    records.filter((r) => r.type === 'tarot').map((r) => [r.id, r])
  );
  const result: Thread[] = [];
  const linked = new Set<string>();
  for (const dream of records) {
    if (dream.type !== 'dreams' || !dream.reading) continue;
    const card = cards.get(dream.reading);
    if (!card) continue;
    linked.add(card.id);
    result.push({
      saved: true,
      title: 'Сон и расклад',
      why: 'При записи сна вы выбрали этот расклад.',
      entries: [dream, card],
    });
  }
  for (const card of cards.values()) {
    if (!linked.has(card.id) && card.natal)
      result.push({
        saved: true,
        title: 'Расклад и карта рождения',
        why: 'При раскладе вы подключили натальную карту.',
        entries: [card],
      });
  }
  for (const g of recurring(records)) {
    result.push({
      title: g.label,
      why: 'Этот образ встречается в ваших текстах из разных разделов. Сходство слов может быть случайным.',
      entries: g.entries,
    });
  }
  return result;
}
export function ExperienceMap({
  records,
  titles,
}: {
  records: Entry[];
  titles: Record<string, string>;
}) {
  const groups = threads(records);
  const [active, choose] = useState(0);
  const [selected, select] = useState(0);
  if (!groups.length) return null;
  const g = groups[active] || groups[0];
  const parts = [...new Set(g.entries.map((e) => e.type))];
  const natal = g.entries.find((e) => e.type === 'tarot' && e.natal)?.natal;
  if (natal && g.saved) parts.push('natal');
  const x = (i: number) =>
    parts.length === 3 && i === 2 ? 50 : i % 2 ? 78 : 22;
  const kind = parts[selected] || parts[0];
  return (
    <section className={css.sky}>
      <h3>Карта связей</h3>
      <label>
        Основание связи
        <select
          value={active}
          onChange={(e) => {
            choose(Number(e.target.value));
            select(0);
          }}
        >
          {groups.map((item, i) => (
            <option key={i} value={i}>
              {i + 1}. {item.title} ·{' '}
              {item.entries[0].day.split('-').reverse().join('.')}
            </option>
          ))}
        </select>
      </label>
      <div className={css.orbit}>
        <svg
          viewBox="0 0 300 180"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <ellipse cx="150" cy="90" rx="105" ry="56" strokeDasharray="2 5" />
          <ellipse cx="150" cy="90" rx="84" ry="43" />
          {parts.map((v, i) => (
            <line
              key={v}
              x1="150"
              y1="90"
              x2={x(i) * 3}
              y2={parts.length === 2 ? 90 : i < 2 ? 36 : 144}
              stroke={kind === v ? '#ffe5af' : '#9e8bbb'}
            />
          ))}
        </svg>
        <span aria-hidden="true">✧</span>
        {parts.map((v, i) => (
          <button
            type="button"
            key={v}
            aria-pressed={kind === v}
            onClick={() => select(i)}
            style={{
              left: x(i) + '%',
              top: parts.length === 2 ? '50%' : i < 2 ? '20%' : '80%',
            }}
          >
            {v === 'natal' ? 'Натальная карта' : titles[v]}
          </button>
        ))}
      </div>
      <p>{g.why}</p>
      <div aria-live="polite">
        {kind === 'natal' && natal ? (
          <p>
            В момент расклада · {natal.planet} · {natal.sign}.{' '}
            <Link href="/services/natal">Текущая карта →</Link>
          </p>
        ) : (
          g.entries
            .filter((r) => r.type === kind)
            .map((r) => (
              <article key={r.id}>
                <Link href={'/history/' + kind + '/' + r.id}>
                  Открыть · {titles[kind]} ·{' '}
                  {r.day.split('-').reverse().join('.')} →
                </Link>
                <p>{r.excerpt}</p>
              </article>
            ))
        )}
      </div>
    </section>
  );
}
