'use client';
import { useEffect, useState } from 'react';
import { ExperienceMap } from './ExperienceMap';
import { WeeklyReport } from './WeeklyReport';
import { MotifSources } from './MotifSources';
import Link from 'next/link';
import { api } from '../../services/api';
import { recurring, type Week } from './links';
import css from './Memory.module.css';

const titles: Record<string, string> = {
  dreams: 'Сны',
  iching: 'Ицзин',
  tarot: 'Таро',
  lenormand: 'Ленорман',
  numerology: 'Нумерология',
  synastry: 'Синастрия',
};
function dateLabel(s: string) {
  return s.split('-').reverse().join('.');
}
export function WeekReview({ period }: { period: 'month' | 'week' }) {
  const [week, setWeek] = useState<Week>();
  const [error, fail] = useState(false);
  useEffect(() => {
    let active = true;
    api
      .request<Week>('/history/' + period, { cache: 'no-store' })
      .then((data) => {
        if (active) setWeek(data);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [period]);
  if (error)
    return (
      <p role="alert">Сводка недоступна. Закройте сводку и откройте снова.</p>
    );
  if (!week) return <p role="status">Собираем записи…</p>;
  const groups = recurring(week.records);
  return (
    <div>
      <p>
        {dateLabel(week.start)} — {dateLabel(week.end)} · {week.timezone}
      </p>
      {!week.records.length ? (
        <p>За этот период записей пока нет.</p>
      ) : (
        <>
          {period === 'week' && <WeeklyReport week={week} titles={titles} />}
          <div className={css.pair}>
            {Object.entries(week.counts)
              .filter(([, n]) => n > 0)
              .map(([type, n]) => (
                <article key={type}>
                  <strong>
                    {titles[type]} · {n}
                  </strong>
                  <details>
                    <summary>Посмотреть записи</summary>
                    {week.records
                      .filter((r) => r.type === type)
                      .map((r) => (
                        <p key={r.id}>
                          <Link href={'/history/' + type + '/' + r.id}>
                            {dateLabel(r.day)} · {r.excerpt || titles[type]} ↗
                          </Link>
                        </p>
                      ))}
                  </details>
                </article>
              ))}
          </div>
          <ExperienceMap records={week.records} titles={titles} />
          <h3>Что повторялось в разных разделах</h3>
          {!groups.length && <p>Общих образов за этот период пока нет.</p>}
          {groups.map((g) => (
            <details key={g.label}>
              <summary>
                {g.label} · {g.entries.length} записей
              </summary>
              {g.entries.map((r) => (
                <p key={r.type + r.id}>
                  <Link href={'/history/' + r.type + '/' + r.id}>
                    {dateLabel(r.day)} · {titles[r.type]} ↗
                  </Link>{' '}
                  {r.excerpt}
                </p>
              ))}
              <p>
                В каком из этих эпизодов образ «{g.label}» значил для вас больше
                всего?
              </p>
              <MotifSources
                topics={[g.label]}
                sections={g.entries.map((e) => e.type)}
              />
            </details>
          ))}
          <p>
            В счётчиках учтены все записи шести разделов. Для просмотра берём до
            30 последних из каждого. Образы ищем в первых 500 знаках сна и
            вопросов Таро, Ицзина и Ленорман. Совпадения слов не меняют
            толкования.
          </p>
        </>
      )}
    </div>
  );
}
