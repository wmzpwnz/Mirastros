'use client';
import { useEffect, useState } from 'react';
import { WeekReview } from './WeekReview';
import { MotifSources } from './MotifSources';
import Link from 'next/link';
import { api } from '../../services/api';
import { findLinks, type DreamEntry, type Ritual } from './links';
import css from './Memory.module.css';
function shortDate(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.valueOf())
    ? 'Дата неизвестна'
    : date.toLocaleDateString('ru-RU', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
}
function Comparison() {
  const [pairs, setPairs] = useState<ReturnType<typeof findLinks>>();
  const [index, select] = useState(0);
  const [failed, fail] = useState(false);
  useEffect(() => {
    let live = true;
    Promise.all([
      api.request<{ dreams: DreamEntry[] }>('/dreams/history?limit=30'),
      api.request<{ readings: Ritual[] }>('/tarot/rituals/history'),
    ])
      .then(([a, b]) => {
        if (live) setPairs(findLinks(a.dreams, b.readings));
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, []);
  if (failed)
    return (
      <p role="alert">
        Не удалось загрузить обе истории. Закройте сравнение и попробуйте ещё
        раз.
      </p>
    );
  if (!pairs) return <p role="status">Ищем общие образы…</p>;
  if (!pairs.length)
    return (
      <p role="status">
        В последних записях совпадений пока нет. При записи сна можно выбрать
        конкретный расклад.
      </p>
    );
  const { dream, reading, topics, selected } = pairs[index];
  return (
    <div aria-live="polite">
      <div className={css.bar}>
        <button
          aria-label="Предыдущая связь"
          disabled={!index}
          onClick={() => select(index - 1)}
        >
          ←
        </button>
        <strong>
          {index + 1} из {pairs.length}
        </strong>
        <button
          aria-label="Следующая связь"
          disabled={index === pairs.length - 1}
          onClick={() => select(index + 1)}
        >
          →
        </button>
      </div>
      {selected && <p>Вы выбрали этот расклад при записи сна.</p>}
      {topics.length > 0 && (
        <p>
          Общий образ · {topics.join(' · ')}. Он встречается во сне и в вашем
          вопросе или заметке к раскладу.
        </p>
      )}
      <div className={css.pair}>
        <article>
          <strong>Сон · {shortDate(dream.created_at)}</strong>
          <p>{dream.dream_description}</p>
        </article>
        <article>
          <strong>Таро · {shortDate(reading.timestamp)}</strong>
          <p>{reading.question}</p>
          <p>
            {reading.cards
              .map((card) => card.name + (card.reversed ? ' ↓' : ''))
              .join(' · ')}
          </p>
          {reading.reflection && <p>Ваша заметка — {reading.reflection}</p>}
          {reading.natal_context && (
            <details>
              <summary>Из натальной карты</summary>
              <p>
                {reading.natal_context.planet} · {reading.natal_context.sign}.{' '}
                {reading.natal_context.prompt}
              </p>
            </details>
          )}
          <Link
            href={
              '/services/tarot?reading=' +
              encodeURIComponent(reading.reading_id)
            }
          >
            Открыть расклад →
          </Link>
        </article>
      </div>
      <MotifSources
        key={dream.id + reading.reading_id}
        topics={topics}
        sections={['dreams', 'tarot']}
      />
      <p>Что для вас изменилось между этими записями?</p>
    </div>
  );
}
export function Memory() {
  const [view, change] = useState<'month' | 'week' | 'compare' | null>(null);
  const open = view === 'compare';
  useEffect(() => {
    function clear(event: Event) {
      if (
        event instanceof StorageEvent &&
        event.key &&
        !['accessToken', 'token'].includes(event.key)
      )
        return;
      change(null);
    }
    window.addEventListener('storage', clear);
    window.addEventListener('pagehide', clear);
    return () => {
      window.removeEventListener('storage', clear);
      window.removeEventListener('pagehide', clear);
    };
  }, []);
  return (
    <section className={css.memory}>
      <h2>✧ Созвездие опыта</h2>
      <p>
        Сравните до 30 последних снов и 30 раскладов. Поиск идёт в браузере, без
        отправки в ИИ. Совпадение слов не предсказывает события.
      </p>
      <div className={css.bar}>
        <button
          aria-expanded={open}
          onClick={() => change(open ? null : 'compare')}
        >
          {open ? 'Закрыть сравнение' : 'Сопоставить сны и Таро'}
        </button>
        <button
          aria-expanded={view === 'week'}
          onClick={() => change(view === 'week' ? null : 'week')}
        >
          {view === 'week' ? 'Закрыть сводку' : 'Моя неделя'}
        </button>
        <button
          aria-expanded={view === 'month'}
          onClick={() => change(view === 'month' ? null : 'month')}
        >
          {view === 'month' ? 'Закрыть сводку' : 'Мои 30 дней'}
        </button>
        <Link href="/methods/v1#memory">Как это работает?</Link>
      </div>
      {open && <Comparison />}
      {(view === 'week' || view === 'month') && (
        <WeekReview key={view} period={view} />
      )}
    </section>
  );
}
