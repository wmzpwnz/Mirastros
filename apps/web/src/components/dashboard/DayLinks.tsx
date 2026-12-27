'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { api } from '../../services/api';
import { resolveZodiac, type DailyForecast } from './dailyOverviewModel';
import { reflectionFor } from '../live/links';
import { MotifSources } from '../live/MotifSources';
import s from './DayLinks.module.css';

type Result = {
  version: string;
  date: string;
  timezone: string;
  natal_moon: number | null;
  pair: null | {
    dream: string;
    reading: string;
    dream_day: string;
    reading_day: string;
    selected: boolean;
    daily: boolean;
    labels: string[];
    natal: null | { planet: string; sign: string };
  };
};
type Props = {
  account: string;
  today: string;
  forecast: DailyForecast | null;
  href: string;
  card?: string;
};
const signs = [
  'aries',
  'taurus',
  'gemini',
  'cancer',
  'leo',
  'virgo',
  'libra',
  'scorpio',
  'sagittarius',
  'capricorn',
  'aquarius',
  'pisces',
];
const dateLabel = (value: string) => value.split('-').reverse().join('.');
function Rings({ birth, now }: { birth: number; now: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, show] = useState(false);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !window.WebGL2RenderingContext || !window.matchMedia) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduced.matches) return;
    let live = true,
      dispose: (() => void) | undefined;
    const stop = () => {
      live = false;
      dispose?.();
      dispose = undefined;
      show(false);
    };
    canvas.addEventListener('webglcontextlost', stop);
    reduced.addEventListener?.('change', stop);
    import('../../../../../packages/mirastros-3d/scenes/day/rings')
      .then(({ mount }) => {
        if (live) {
          dispose = mount(canvas, birth, now);
          show(true);
        }
      })
      .catch(stop);
    return () => {
      canvas.removeEventListener('webglcontextlost', stop);
      reduced.removeEventListener?.('change', stop);
      stop();
    };
  }, [birth, now]);
  return (
    <div className={s.rings} aria-hidden="true">
      <canvas ref={ref} hidden={!ready} />
      {!ready && (
        <svg viewBox="-122 -122 244 244">
          {[
            [72, birth],
            [100, now],
          ].map(([r, index]) => (
            <g key={r} fill={r === 72 ? '#ffc879' : '#c3dcff'}>
              <circle
                r={r}
                fill="none"
                stroke={r === 72 ? '#ffc879' : '#c3dcff'}
                opacity=".65"
              />
              {signs.map((key, i) => (
                <circle
                  key={key}
                  cy={-r}
                  r={i === index ? 9 : 2.5}
                  transform={'rotate(' + 30 * i + ')'}
                />
              ))}
            </g>
          ))}
          <circle r="23" fill="#9481ed" />
        </svg>
      )}
    </div>
  );
}
function Reading({ data, forecast, href, card }: Props & { data: Result }) {
  const transit = forecast?.transit_data;
  const basis =
    transit?.method_version === 'mirastros-solar-daily-1'
      ? transit.interpretation_basis
      : undefined;
  const moon = resolveZodiac(basis?.trigger_sign);
  const birth = data.natal_moon;
  const natal = birth === null ? undefined : resolveZodiac(signs[birth]);
  const pair = data.pair;
  return (
    <>
      {card && basis?.theme && (
        <p>
          Как карта дня «{card}» помогает взглянуть на тему «{basis.theme}»?
        </p>
      )}
      <div className={s.panels}>
        <div className={s.sky}>
          {moon && natal && birth !== null && (
            <Rings birth={birth} now={signs.indexOf(moon[0])} />
          )}
          <div>
            <h3>
              {moon && natal
                ? moon[0] === natal[0]
                  ? 'Луна в том же знаке'
                  : 'Луна сегодня и при рождении'
                : 'Небо дня'}
            </h3>
            {moon && (
              <p className={s.blue}>Сегодня · {moon[1].name} · 12:00 UTC</p>
            )}
            {natal && <p className={s.gold}>При рождении · {natal[1].name}</p>}
            {moon && natal && (
              <p>
                {moon[0] === natal[0]
                  ? 'Знаки совпали. Для точного возвращения Луны нужно сравнить градусы.'
                  : 'Что сегодня кажется привычным, а что вы ощущаете иначе?'}
              </p>
            )}
            {!card && basis?.theme && <p>Тема гороскопа · {basis.theme}</p>}
            <div className={s.links}>
              <Link href={href}>{moon ? 'Гороскоп' : 'Открыть гороскоп'}</Link>
              <Link href="/services/natal">
                {natal ? 'Натальная карта' : 'Рассчитать карту'}
              </Link>
            </div>
          </div>
        </div>
        <div className={s.story}>
          <h3>
            {pair
              ? pair.daily
                ? 'Сон и карта дня'
                : 'Сон и расклад'
              : 'Дневник недели'}
          </h3>
          {pair ? (
            <>
              <p>
                {pair.selected
                  ? 'При записи сна вы выбрали этот расклад.'
                  : 'В тексте сна и вопросе или заметке к раскладу есть общий образ. Совпадение может быть случайным.'}
              </p>
              {pair.labels.length > 0 && (
                <>
                  <p className={s.gold}>{pair.labels.join(' · ')}</p>
                  <p>{reflectionFor(pair.labels[0])}</p>
                </>
              )}
              {pair.natal && (
                <p>
                  Из натальной карты в момент расклада · {pair.natal.planet},{' '}
                  {pair.natal.sign}.
                </p>
              )}
              <div className={s.links}>
                <Link
                  href={'/history/dreams/' + encodeURIComponent(pair.dream)}
                >
                  Сон · {dateLabel(pair.dream_day)}
                </Link>
                <Link
                  href={
                    '/services/tarot?reading=' +
                    encodeURIComponent(pair.reading)
                  }
                >
                  Таро · {dateLabel(pair.reading_day)}
                </Link>
              </div>
              <MotifSources
                topics={pair.labels}
                sections={['dreams', 'tarot']}
              />
            </>
          ) : (
            <>
              <p>
                За последние семь дней пары «сон и расклад» пока нет. При записи
                сна можно выбрать расклад для сравнения.
              </p>
              <div className={s.links}>
                <Link href="/services/dream">Записать сон</Link>
                <Link href="/services/tarot">
                  {card ? 'Таро' : 'Выбрать карту'}
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
      <details>
        <summary>Почему такой результат?</summary>
        {moon && natal && (
          <p>
            Внешнее серебристое кольцо показывает знак Луны из дневного
            гороскопа, внутреннее золотое — из сохранённой карты. Овен вверху,
            далее по часовой стрелке. Сравниваем только знаки, без расчёта
            аспектов.
          </p>
        )}
        <p>
          Среди последних 30 снов и 30 раскладов за семь календарных дней
          приоритет у вашего выбора, затем у карты дня и более свежих записей.
          Слова сравниваются по словарю. Положения Луны не меняют выпавшие карты
          и содержание записей.
        </p>
        <div className={s.links}>
          <Link href="/history">Все связи</Link>
          <Link href="/methods/v1#day-links">Методика</Link>
        </div>
      </details>
    </>
  );
}

export function DayLinks(props: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [phase, set] = useState<'ask' | 'wait' | 'error' | 'date' | Result>(
    'ask'
  );
  const request = useRef(0);
  function reset() {
    request.current++;
    set('ask');
  }
  useEffect(() => {
    const clear = () => {
      ref.current?.close();
      reset();
    };
    const changed = (e: StorageEvent) => {
      if (!e.key || ['accessToken', 'token'].includes(e.key)) clear();
    };
    window.addEventListener('storage', changed);
    window.addEventListener('pagehide', clear);
    return () => {
      request.current++;
      window.removeEventListener('storage', changed);
      window.removeEventListener('pagehide', clear);
    };
  }, []);
  async function load() {
    const key = ++request.current;
    set('wait');
    try {
      const data = await api.request<Result>('/history/day-links', {
        method: 'POST',
        cache: 'no-store',
        body: JSON.stringify({ account: props.account, consent: true }),
      });
      if (key !== request.current) return;
      if (data?.version !== 'day-links-1') throw Error();
      set(data.date === props.today ? data : 'date');
    } catch {
      if (key === request.current) set('error');
    }
  }
  return (
    <>
      <button
        className={s.trigger}
        type="button"
        aria-haspopup="dialog"
        onClick={() => ref.current?.showModal()}
      >
        Связи дня
      </button>
      <dialog
        data-lenis-prevent
        ref={ref}
        className={s.dialog}
        aria-labelledby="day-links-title"
        onClose={reset}
      >
        <header>
          <div>
            <small>МИРАСТРОС · {dateLabel(props.today)}</small>
            <h2 id="day-links-title">Связи дня</h2>
          </div>
          <button
            type="button"
            aria-label="Закрыть связи дня"
            onClick={() => ref.current?.close()}
          >
            ×
          </button>
        </header>
        {typeof phase === 'object' ? (
          <Reading {...props} data={phase} />
        ) : phase === 'wait' ? (
          <p role="status">Сопоставляем записи…</p>
        ) : (
          <>
            {phase === 'ask' && (
              <p>
                Мирастрос сравнит знак Луны сегодня и при рождении, а также
                поищет связь между снами и Таро за семь дней. Только для этого
                просмотра, без отправки в ИИ.
              </p>
            )}
            {phase === 'error' && (
              <p role="alert">
                Сводка временно недоступна. Ваши записи сохранены.
              </p>
            )}
            {phase === 'date' && (
              <p role="alert">
                Дата профиля изменилась. Обновите страницу для нового дня.
              </p>
            )}
            {phase !== 'date' && (
              <button className={s.action} type="button" onClick={load}>
                {phase === 'ask'
                  ? 'Сопоставить мои записи'
                  : 'Попробовать снова'}
              </button>
            )}
          </>
        )}
      </dialog>
    </>
  );
}
