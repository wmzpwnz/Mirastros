'use client';
import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { motifs, type Ritual } from './links';
import index from '../../app/encyclopedia/v1/motifs.json';
import css from './Memory.module.css';

export type Passage = {
  id: number;
  category: 'tarot' | 'dreams';
  motif: string;
  quote: string;
  citation: string;
  source?: string;
};
function sourceUrl(source?: string) {
  if (!source) return null;
  try {
    const url = new URL(source);
    if (url.protocol === 'https:' && !url.username && !url.password) return url;
  } catch {
    // Print editions can have a bibliographic identifier instead of a URL.
  }
  return null;
}
export function MotifSources({
  topics,
  sections,
}: {
  topics: readonly string[];
  sections: readonly string[];
}) {
  const [rows, set] = useState<Passage[]>();
  const [busy, lock] = useState(false),
    [error, fail] = useState(false);
  if (!topics.length || !sections.some((s) => s === 'dreams' || s === 'tarot'))
    return null;
  const references = (rows || error) ? [...new Set(topics)].flatMap(topic =>
    Object.prototype.hasOwnProperty.call(index, topic)
      ? index[topic as keyof typeof index]
          .filter(([category]) => sections.includes(category))
          .map(([category, name, slug]) => ({
            slug, title: category === 'dreams' ? topic + ' · Миллер' : topic + ' · ' + name
          }))
      : []
  ) : [];
  const matches = rows?.filter(
    (r) => topics.includes(r.motif) && sections.includes(r.category)
  );
  return (
    <div className={css.editor}>
      <button
        type="button"
        disabled={busy}
        aria-expanded={!!rows || error}
        onClick={async () => {
          if (rows || error) {
            fail(false);
            set(undefined);
            return;
          }
          lock(true);
          fail(false);
          try {
            set(
              await api.request<Passage[]>('/documents/passages', {
                cache: 'no-store',
              })
            );
          } catch {
            fail(true);
          } finally {
            lock(false);
          }
        }}
      >
        {busy
          ? 'Открываем библиотеку…'
          : rows || error
          ? 'Скрыть источники'
          : 'Источники по образу'}
      </button>
      {references.length > 0 && (
        <article>
          <strong>Энциклопедия образов</strong>
          <p>Совпадение по названию образа. Откройте статью, чтобы сравнить контекст.</p>
          {references.map(({slug, title}) => (
            <div key={slug}>
              <a href={'/encyclopedia/v1/' + slug} target="_blank" rel="noopener noreferrer">{title}</a>
            </div>
          ))}
        </article>
      )}
      {error && <p role="alert">Не удалось загрузить дополнительные цитаты.</p>}
      {matches &&
        (!matches.length ? (
          !references.length && <p>Для этих образов пока нет опубликованных цитат.</p>
        ) : (
          <>
            <p>
              Редактор связал цитаты с образом. У разных традиций могут быть
              свои прочтения.
            </p>
            {matches.map((r) => {
              const url = sourceUrl(r.source);
              return (
                <article key={r.id + r.motif}>
                  <strong>
                    {r.motif} · {r.category === 'dreams' ? 'Сны' : 'Таро'}
                  </strong>
                  <blockquote>«{r.quote}»</blockquote>
                  <small>{r.citation}</small>
                  {url && (
                    <div>
                      <a
                        href={url.href}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Открыть источник · {url.hostname} ↗
                      </a>
                    </div>
                  )}
                </article>
              );
            })}
          </>
        ))}
    </div>
  );
}

export function DreamMemory({
  dream,
  readings,
  selected,
  choose,
}: {
  dream: string;
  readings: Ritual[];
  selected: string;
  choose: (id: string) => void;
}) {
  const [open, toggle] = useState(false);
  useEffect(() => {
    if (!dream.trim()) toggle(false);
  }, [dream]);
  if (!readings.length || !dream.trim()) return null;
  const matches = (open ? readings : [])
    .map((r) => ({
      r,
      words: motifs
        .filter(
          ([, test]) =>
            test.test(dream) &&
            (test.test(r.question || '') || test.test(r.reflection || ''))
        )
        .map(([label]) => label),
    }))
    .filter((m) => m.words.length)
    .sort((a, b) => b.words.length - a.words.length);
  return (
    <div className={css.memory}>
      <button type="button" aria-expanded={open} onClick={() => toggle(!open)}>
        {open ? 'Скрыть совпадения' : 'Найти знакомые образы в Таро'}
      </button>
      {open && (
        <>
          <p>
            Сравнение идёт на устройстве по вашим вопросам и заметкам. Только
            выбранный расклад сохранится вместе со сном.
          </p>
          {!matches.length && (
            <p>Общих образов пока нет. Можно выбрать расклад вручную.</p>
          )}
          {matches.map(({ r, words }) => (
            <details key={r.reading_id}>
              <summary>
                {words.join(' · ')} ·{' '}
                {new Date(r.timestamp).toLocaleDateString('ru-RU')}
                {selected === r.reading_id ? ' · выбран' : ''}
              </summary>
              <p>{r.question}</p>
              {r.reflection && <p>Ваша заметка · {r.reflection}</p>}
              <button
                type="button"
                onClick={() =>
                  choose(selected === r.reading_id ? '' : r.reading_id)
                }
              >
                {selected === r.reading_id
                  ? 'Убрать связь'
                  : 'Сравнить с этим раскладом'}
              </button>
            </details>
          ))}
        </>
      )}
    </div>
  );
}
