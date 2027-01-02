import React, { useState } from 'react';
import Link from 'next/link';
import type { components } from '@mirastros-universal/shared-core/api.generated';
import { api } from '../../../services/api';
import css from './path.module.css';

export type Source = components['schemas']['SourcePreview'];
type Kind = Source['kind'];
const labels: Record<Kind, string> = {
  tarot: 'Таро',
  dream: 'Сон',
  horoscope: 'Гороскоп',
};
const periods: Record<string, string> = {
  daily: 'день',
  weekly: 'неделя',
  monthly: 'месяц',
};
function caption(s: Source) {
  return [
    labels[s.kind],
    s.period && periods[s.period],
    s.day.split('-').reverse().join('.'),
  ]
    .filter(Boolean)
    .join(' · ');
}

export function LinkedSources({ items }: { items: Source[] }) {
  if (!items.length) return null;
  return (
    <section className={css.sources} aria-label="Связанные записи">
      {items.map((s) => (
        <details key={s.key}>
          <summary>{caption(s)}</summary>
          <p>{s.excerpt}</p>
          {s.kind !== 'horoscope' && (
            <Link
              prefetch={false}
              href={
                '/history/' +
                (s.kind === 'dream' ? 'dreams' : 'tarot') +
                '/' +
                s.key
              }
            >
              Открыть запись ›
            </Link>
          )}
        </details>
      ))}
    </section>
  );
}

export function SourcePicker({
  account,
  items,
  change,
}: {
  account: string;
  items: Source[];
  change: (next: Source[]) => void;
}) {
  const [kind, pick] = useState<Kind>();
  const [page, set] = useState<components['schemas']['SourcePage']>();
  const [offset, move] = useState(0);
  const [busy, wait] = useState(false);
  const [failed, fail] = useState(false);
  async function load(next: Kind, start = 0) {
    wait(true);
    pick(next);
    set(undefined);
    fail(false);
    move(start);
    try {
      const body: components['schemas']['SourceRequest'] = {
        account,
        consent: true,
        kind: next,
        offset: start,
      };
      set(
        await api.request<components['schemas']['SourcePage']>(
          '/history/path/sources',
          { method: 'POST', cache: 'no-store', body: JSON.stringify(body) }
        )
      );
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  return (
    <div className={css.sources}>
      <p>Связать с моими записями</p>
      {items.map((item) => (
        <div key={item.kind}>
          <em>{caption(item)}</em>
          <p>{item.excerpt}</p>
          <button
            type="button"
            aria-label={'Убрать связь · ' + labels[item.kind]}
            onClick={() => change(items.filter((s) => s.kind !== item.kind))}
          >
            Убрать связь
          </button>
        </div>
      ))}
      {(Object.keys(labels) as Kind[])
        .filter((k) => !items.some((s) => s.kind === k))
        .map((k) => (
          <button
            type="button"
            key={k}
            disabled={busy}
            aria-pressed={kind === k}
            onClick={() => (kind === k ? pick(undefined) : load(k))}
          >
            ＋ {labels[k]}
          </button>
        ))}
      {kind && (
        <div>
          {busy && <p role="status">Загружаем записи…</p>}
          {failed && (
            <button type="button" onClick={() => load(kind, offset)}>
              Попробовать снова
            </button>
          )}
          {page && (
            <>
              {!page.items.length && (
                <p>
                  {kind === 'horoscope'
                    ? 'Сохранённых личных прогнозов пока нет.'
                    : 'Здесь пока нет записей.'}
                </p>
              )}
              <div className={css.choices}>
                {page.items.map((s) => (
                  <button
                    type="button"
                    key={s.key}
                    onClick={() => {
                      change([...items, s]);
                      pick(undefined);
                      set(undefined);
                    }}
                  >
                    {caption(s)}
                    <br />
                    {s.excerpt}
                  </button>
                ))}
              </div>
              {offset > 0 && (
                <button type="button" onClick={() => load(kind, offset - 20)}>
                  Новее
                </button>
              )}
              {page.more && (
                <button type="button" onClick={() => load(kind, offset + 20)}>
                  Раньше
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
