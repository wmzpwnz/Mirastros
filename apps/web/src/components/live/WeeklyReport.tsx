'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { evidence, motifs, reflectionFor, type Week } from './links';
import { points } from '../../../../../packages/mirastros-3d/scenes/week/geometry';
import type { mount } from '../../../../../packages/mirastros-3d/scenes/week/sky';
import s from './WeeklyReport.module.css';

export function weeklyTheme(records: Week['records']) {
  const candidates = motifs
    .map(([label, pattern]) => {
      const entries = records.filter((e) => pattern.test(e.excerpt));
      const days = [...new Set(entries.map((e) => e.day))].sort();
      return { label, entries, days };
    })
    .filter((t) => t.days.length >= 2);
  // Stable sort leaves the editorial vocabulary order as the final tie-break.
  return candidates.sort(
    (a, b) =>
      b.days.length - a.days.length || b.entries.length - a.entries.length
  )[0];
}
function Sky({ counts, active }: { counts: number[]; active: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof mount>>();
  const current = useRef(active);
  const [ready, set] = useState(false);
  const key = counts.join(',');
  useEffect(() => {
    current.current = active;
    scene.current?.select(active);
  }, [active]);
  useEffect(() => {
    const el = ref.current;
    if (
      !el ||
      !window.WebGL2RenderingContext ||
      !window.ResizeObserver ||
      !window.matchMedia
    )
      return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (media.matches) return;
    let live = true;
    const stop = () => {
      live = false;
      scene.current?.dispose();
      scene.current = undefined;
      set(false);
    };
    el.addEventListener('webglcontextlost', stop);
    media.addEventListener?.('change', stop);
    import('../../../../../packages/mirastros-3d/scenes/week/sky')
      .then(({ mount }) => {
        if (live) {
          scene.current = mount(
            el,
            key.split(',').map(Number),
            current.current
          );
          set(true);
        }
      })
      .catch(stop);
    return () => {
      el.removeEventListener('webglcontextlost', stop);
      media.removeEventListener?.('change', stop);
      stop();
    };
  }, [key]);
  const nodes = points(counts);
  return (
    <div aria-hidden="true" className={s.sky}>
      <svg width="100%" height="100">
        {nodes.slice(1).map((point, i) => (
          <line
            key={i}
            x1={nodes[i].x * 100 + '%'}
            x2={point.x * 100 + '%'}
            y1={nodes[i].y}
            y2={point.y}
            stroke="#b09bcb"
            strokeOpacity=".6"
            strokeDasharray={point.filled && nodes[i].filled ? '' : '3 4'}
          />
        ))}
        {!ready &&
          nodes.map((p, i) => (
            <g key={i}>
              {i === active && (
                <circle
                  cx={p.x * 100 + '%'}
                  cy={p.y}
                  r={p.radius + 4}
                  fill="none"
                  stroke="#ffda91"
                />
              )}
              <circle
                cx={p.x * 100 + '%'}
                cy={p.y}
                r={p.radius}
                fill={
                  i === active ? '#ffda91' : p.filled ? '#c2aaff' : '#756489'
                }
              />
            </g>
          ))}
      </svg>
      <canvas ref={ref} style={{ opacity: ready ? 1 : 0 }} />
    </div>
  );
}
const dateLabel = (iso: string) =>
  iso.split('-').reverse().slice(0, 2).join('.');
const weekday = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'short',
  timeZone: 'UTC',
});
export function WeeklyReport({
  week,
  titles,
}: {
  week: Week;
  titles: Record<string, string>;
}) {
  const days = Object.entries(week.calendar || {}).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  const theme = weeklyTheme(week.records);
  const [selected, select] = useState<string>();
  if (days.length !== 7) return null;
  const counts = days.map(([, n]) => n);
  const activeDays = counts.filter(Boolean).length;
  const active = Math.max(
    0,
    days.findIndex(
      ([day]) =>
        day ===
        (selected || theme?.days[theme.days.length - 1] || week.records[0]?.day)
    )
  );
  const [date, total] = days[active];
  const entries = week.records.filter((e) => e.day === date);
  return (
    <section className={s.report} aria-label="Личный отчёт за неделю">
      <small>МИРАСТРОС · СЕМЬ ДНЕЙ</small>
      <h3>{theme ? <>Образ недели · {theme.label}</> : 'Ритм вашей недели'}</h3>
      <p>
        Дней с записями · {activeDays} из 7　Записей ·{' '}
        {counts.reduce((a, b) => a + b, 0)}
      </p>
      {theme ? (
        <>
          <p>
            Этот образ встречается в записях за{' '}
            {theme.days.map(dateLabel).join(', ')}.
          </p>
          <p className={s.prompt}>{reflectionFor(theme.label)}</p>
        </>
      ) : (
        <p>
          В доступных текстах пока нет образа, который повторился в разные дни.
        </p>
      )}
      <div className={s.plot}>
        <Sky counts={counts} active={active} />
        <div role="group" aria-label="Выберите день недели" className={s.days}>
          {days.map(([day, n], i) => (
            <button
              type="button"
              key={day}
              aria-label={dateLabel(day) + ', записей ' + n}
              aria-pressed={i === active}
              onClick={() => select(day)}
            >
              <span>{weekday.format(new Date(day + 'T12:00:00Z'))}</span>
              <b>{day.slice(-2)}</b>
              <span>{n}</span>
            </button>
          ))}
        </div>
      </div>
      <div aria-live="polite" className={s.list}>
        <strong>
          {dateLabel(date)} · {total ? 'Записей ' + total : 'Нет записей'}
        </strong>
        {entries.map((e) => (
          <Link
            key={e.type + e.id}
            href={'/history/' + e.type + '/' + encodeURIComponent(e.id)}
          >
            <b>{titles[e.type]}</b>
            <span>
              {evidence(e.excerpt, theme?.label).map((p, i) =>
                p.hit ? <mark key={i}>{p.text}</mark> : p.text
              )}
            </span>
          </Link>
        ))}
        {total > entries.length && (
          <p>Часть записей за этот день доступна в полной истории ниже.</p>
        )}
      </div>
      <details>
        <summary>Как составлен отчёт?</summary>
        <p>
          Размер и высота точки зависят от числа записей за день. Цифры под
          датами учитывают все записи шести разделов. Это активность в дневнике,
          а не оценка вашего состояния.
        </p>
        <p>
          В первых 500 знаках доступных снов и вопросов ищем образ,
          встречавшийся в наибольшем числе разных дней. При равенстве сравниваем
          число записей, затем порядок словаря. Просматриваем до 30 последних
          записей каждого раздела. Совпадение может быть случайным.
        </p>
        <Link href="/methods/v1#weekly">Методика и пример</Link>
      </details>
    </section>
  );
}
