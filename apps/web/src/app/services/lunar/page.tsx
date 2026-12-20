'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { api } from '../../../services/api';
import { MoonDisc } from '../../../components/live/MoonDisc';
import {
  illuminationOf,
  lunarRhythm,
  resolveZodiac,
  type DailyMoon,
} from '../../../components/dashboard/dailyOverviewModel';
import { MOON_PHASE_NAMES_EXTENDED } from '../../../constants/moon';
import { side } from '../../../../../../packages/mirastros-3d/scenes/lunar/phase';
import css from './lunar.module.css';

function Moon({ value, waxing }: { value: number; waxing: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true,
      dispose: (() => void) | undefined;
    const fail = () => {
      if (live) {
        setReady(false);
        live = false;
        dispose?.();
      }
    };
    if (window.WebGL2RenderingContext && window.ResizeObserver) {
      import('../../../../../../packages/mirastros-3d/scenes/lunar/moon')
        .then(({ mount }) => {
          if (live)
            dispose = mount(
              ref.current!,
              value,
              waxing,
              () => {
                if (live) setReady(true);
              },
              fail
            );
        })
        .catch(fail);
    }
    return () => {
      if (live) dispose?.();
      live = false;
    };
  }, [value, waxing]);
  return (
    <div className={css.orbit} aria-hidden="true">
      <div className={css.disc}>
        {!ready && <MoonDisc percent={value} waxing={waxing} />}
        <canvas ref={ref} style={{ opacity: ready ? 1 : 0 }} />
      </div>
    </div>
  );
}

function today() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
export default function LunarPage() {
  const [date, setDate] = useState('');
  const [data, setData] = useState<DailyMoon | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    setDate(today());
  }, []);
  useEffect(() => {
    if (!date) return;
    let live = true;
    const query = '?target_date=' + encodeURIComponent(date);
    setFailed(false);
    setData(null);
    api
      .request<DailyMoon>('/lunar/current' + query)
      .then((v) => {
        if (
          v.date !== date ||
          illuminationOf(v) === null ||
          !MOON_PHASE_NAMES_EXTENDED[v.phase]
        )
          throw Error();
        if (live) setData(v);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [date, attempt]);
  function move(delta: number) {
    const next = new Date(date + 'T12:00:00Z');
    next.setUTCDate(next.getUTCDate() + delta);
    setDate(next.toISOString().slice(0, 10));
  }
  const phase = data?.date === date ? data : null;
  return (
    <main className={css.page}>
      <header>
        <Link href="/dashboard">← Сводка дня</Link>
        <span>✧　МИРАСТРОС</span>
        <button onClick={() => setDate(today())}>Сегодня</button>
      </header>
      <section className={css.panel}>
        <div className={css.art}>
          {phase ? (
            <Moon
              key={date}
              value={phase.illumination!}
              waxing={side(phase.phase, phase.waxing)}
            />
          ) : (
            <span>☾</span>
          )}
        </div>
        <div className={css.reading}>
          <small>ЛУННЫЙ КАЛЕНДАРЬ</small>
          <nav>
            <button
              disabled={!date}
              aria-label="Предыдущий день"
              onClick={() => move(-1)}
            >
              ‹
            </button>
            <time dateTime={date}>
              {date &&
                new Date(date + 'T12:00:00Z').toLocaleDateString('ru-RU', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                  timeZone: 'UTC',
                })}
            </time>
            <button
              disabled={!date}
              aria-label="Следующий день"
              onClick={() => move(1)}
            >
              ›
            </button>
          </nav>
          <div aria-live="polite">
            {failed ? (
              <button onClick={() => retry((n) => n + 1)}>
                Нет данных · Повторить
              </button>
            ) : phase ? (
              <>
                <h1>{MOON_PHASE_NAMES_EXTENDED[phase.phase]}</h1>
                <p>
                  Освещено <b>{phase.illumination?.toLocaleString('ru-RU')}%</b>{' '}
                  ·{' '}
                  {resolveZodiac(phase.zodiac_sign)?.[1].name ||
                    phase.zodiac_sign}{' '}
                  · 12:00 UTC
                </p>
                <p className={css.note}>Символическая подсказка</p>
                <p>{lunarRhythm(phase)?.text}</p>
                <details>
                  <summary>Как рассчитана фаза?</summary>
                  <Link href="/methods/v1#moon">Пример расчёта и источник →</Link>
                  <p>
                    Для выбранной даты берём разность долгот Луны и Солнца по
                    Swiss Ephemeris в 12:00 UTC. Доля света приблизительно равна
                    половине разности единицы и косинуса этого угла. Растущая
                    Луна освещена справа. Поворот диска относительно местного
                    горизонта не учитывается.
                  </p>
                  <p>
                    Карты поверхности ·{' '}
                    <a href="https://svs.gsfc.nasa.gov/4720/">
                      NASA SVS, LRO, LROC и LOLA ↗
                    </a>
                  </p>
                </details>
                {phase.description && (
                  <details>
                    <summary>Совет на день</summary>
                    <p>{phase.description}</p>
                  </details>
                )}
              </>
            ) : (
              <p>Рассчитываем фазу…</p>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
