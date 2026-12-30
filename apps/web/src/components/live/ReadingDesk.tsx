'use client';
import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { journeyModules } from '../journey/catalog';
import type { WelcomePlace } from '../../types';
import { api } from '../../services/api';
import css from './ReadingDesk.module.css';

export const routes = {
  'solar-return': '/solar-return/calculate',
  horary: '/horary/ask',
  karmic: '/karmic/analyze',
  chakra: '/chakra/analyze',
  mandala: '/mandala/generate',
} as const;
type Kind = keyof typeof routes;
type Angle = { sign: string; position: number };
type Reading = {
  chart_data?: {
    ascendant: Angle;
    moon: Angle;
    sun: Angle;
    local: string;
    timezone: string;
    residual_degrees?: number;
  };
  north_node?: Angle;
  south_node?: Angle;
  interpretation?: string;
  ai_note?: string;
  svg_data?: string;
  meditation_instructions?: string;
  mandala_description?: string;
  chakras?: { sanskrit_name: string; percentage: number }[];
};
export function City({
  label,
  value,
  choose,
}: {
  label: string;
  value: WelcomePlace | null;
  choose: (place: WelcomePlace | null) => void;
}) {
  const [query, edit] = useState(''),
    [options, set] = useState<WelcomePlace[]>([]),
    [message, notify] = useState('');
  const version = useRef(0);
  async function search() {
    const n = ++version.current;
    notify('Ищем город…');
    try {
      const items = await api.searchBirthplaces(query.trim());
      if (n === version.current) {
        set(items);
        notify(items.length ? 'Выберите город' : 'Уточните название города');
      }
    } catch {
      if (n === version.current) notify('Поиск недоступен. Повторите позже.');
    }
  }
  return (
    <div>
      <label>
        {label}
        <input
          required
          value={value?.label || query}
          onChange={(e) => {
            version.current++;
            edit(e.target.value);
            choose(null);
            set([]);
            notify('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !value) {
              e.preventDefault();
              if (query.trim().length >= 3) void search();
            }
          }}
        />
      </label>
      {!value && (
        <button
          type="button"
          disabled={query.trim().length < 3}
          onClick={search}
        >
          Найти город
        </button>
      )}
      <small role="status">{message}</small>
      {options.map((p, i) => (
        <button
          type="button"
          key={i}
          onClick={() => {
            choose(p);
            set([]);
            notify('');
          }}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}
function degree(v: Angle) {
  return v.sign + ' · ' + v.position.toFixed(3) + '°';
}
export function ReadingDesk({ kind }: { kind: Kind }) {
  const item = journeyModules.find((x) => x.id === kind)!;
  const solar = kind === 'solar-return',
    horary = kind === 'horary',
    timed = solar || kind === 'karmic';
  const [date, setDate] = useState(''),
    [time, setTime] = useState(''),
    [year, changeYear] = useState(new Date().getFullYear()),
    [place, setPlace] = useState<WelcomePlace | null>(null),
    [dest, setDest] = useState<WelcomePlace | null>(null),
    [text, edit] = useState(''),
    [house, houses] = useState('P'),
    [result, show] = useState<Reading>(),
    [error, fail] = useState(''),
    [busy, wait] = useState(false),
    [explain, allow] = useState(false),
    [ready, init] = useState(false);
  useEffect(() => {
    let active = true;
    if (horary) {
      init(true);
      return;
    }
    api
      .getCurrentUser()
      .then((u) => {
        if (!active) return;
        setDate(u.birthDate?.slice(0, 10) || '');
        setTime(u.birthTime?.slice(0, 5) || '');
        const p = u.birthLocation;
        if (
          p &&
          typeof p === 'object' &&
          p.city &&
          Number.isFinite(p.latitude) &&
          Number.isFinite(p.longitude)
        )
          setPlace({
            ...p,
            label: [p.city, p.country].filter(Boolean).join(', '),
          });
      })
      .catch(() => {})
      .finally(() => {
        if (active) init(true);
      });
    return () => {
      active = false;
    };
  }, [horary]);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (((timed || horary) && !place) || (solar && !dest)) {
      fail('Найдите и выберите каждый город из списка.');
      return;
    }
    if (
      (horary || kind === 'mandala') &&
      text.trim().length < (horary ? 10 : 1)
    ) {
      fail('Уточните текст и повторите.');
      return;
    }
    const data = {
      explain,
      ...(!horary && { birth_date: date }),
      ...(timed && { birth_time: time }),
      ...((timed || horary) && { place, houses: house }),
      ...(solar && { year, return_place: dest }),
      ...(horary && { question: text.trim() }),
      ...(kind === 'mandala' && { intention: text.trim() }),
    };
    wait(true);
    fail('');
    try {
      show(
        await api.request<Reading>(routes[kind], {
          method: 'POST',
          body: JSON.stringify(data),
        })
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      fail(
        /subscription|platinum/i.test(msg)
          ? 'Для расчёта нужен доступ Platinum.'
          : /^(Система домов|Год соляра|Из-за перевода|В выбранном|Для этих)/.test(
              msg
            )
          ? msg
          : 'Проверьте данные и соединение. Расчёт можно повторить.'
      );
    } finally {
      wait(false);
    }
  }
  const sky = result?.chart_data;
  return (
    <main className={css.desk}>
      <div className={css.wrap}>
        <header>
          <Link href="/dashboard">← Главная</Link>
          <span>✧ МИРАСТРОС</span>
          <Link href="/methods/v1#sky">Методика</Link>
        </header>
        <div className={css.body}>
          <section className={css.intro}>
            <div className={css.seal}>
              {result?.svg_data ? (
                <img
                  src={
                    'data:image/svg+xml;charset=utf-8,' +
                    encodeURIComponent(result.svg_data)
                  }
                  alt="Ваша мандала"
                />
              ) : (
                <img src={'/images/portals/' + kind + '.webp'} alt="" />
              )}
            </div>
            <div>
              <small>{item.subtitle}</small>
              <h1>{item.title}</h1>
              <p>
                {solar
                  ? 'Точный момент возвращения Солнца к долготе рождения.'
                  : horary
                  ? 'Выберите место, где задаёте вопрос. Время фиксируется при отправке.'
                  : kind === 'chakra'
                  ? 'Символическая практика внимания по дате рождения.'
                  : kind === 'karmic'
                  ? 'Исследуйте привычные опоры через ось лунных узлов.'
                  : 'Пусть ваше намерение задаст ритм созерцанию.'}
              </p>
            </div>
          </section>
          {result ? (
            <article className={css.card} aria-live="polite">
              <small>✦ ЛИЧНЫЙ РАЗБОР</small>
              {sky && (
                <>
                  <h2>
                    {sky.local.slice(0, 10).split('-').reverse().join('.')} ·{' '}
                    {sky.local.slice(11, 19)}
                  </h2>
                  <p>
                    {sky.timezone} · {sky.local.slice(-6)}
                  </p>
                  <p>
                    ☉ Солнце · {degree(sky.sun)}
                    <br />☽ Луна · {degree(sky.moon)}
                    <br />
                    ASC · {degree(sky.ascendant)}
                  </p>
                  {sky.residual_degrees !== undefined && (
                    <small>
                      Отклонение от натальной долготы{' '}
                      {sky.residual_degrees.toFixed(8)}°
                    </small>
                  )}
                </>
              )}
              {result.north_node && result.south_node && (
                <p>
                  ☊ {degree(result.north_node)}
                  <br />☋ {degree(result.south_node)}
                </p>
              )}
              {result.chakras?.map((c) => (
                <div key={c.sanskrit_name} className={css.row}>
                  {c.sanskrit_name}
                  <meter
                    min={0}
                    max={100}
                    value={c.percentage}
                    aria-label={c.sanskrit_name}
                  />
                </div>
              ))}
              <p>{result.interpretation || result.mandala_description}</p>
              {result.meditation_instructions && (
                <p>{result.meditation_instructions}</p>
              )}
              {result.ai_note ? (
                <p>✧ Размышление ИИ · {result.ai_note}</p>
              ) : (
                explain && (
                  <small>
                    Пояснение ИИ сейчас недоступно. Основной результат готов.
                  </small>
                )
              )}
              <div className={css.row}>
                <button onClick={() => show(undefined)}>Изменить</button>
                <a
                  download={kind + '.json'}
                  href={
                    'data:application/json;charset=utf-8,' +
                    encodeURIComponent(JSON.stringify(result, null, 2))
                  }
                >
                  Скачать JSON
                </a>
              </div>
            </article>
          ) : (
            <form className={css.card} onSubmit={send}>
              <fieldset disabled={!ready || busy}>
                {!horary && (
                  <div className={css.row}>
                    <label>
                      Дата рождения
                      <input
                        type="date"
                        required
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                      />
                    </label>
                    {timed && (
                      <label>
                        Время рождения
                        <input
                          required
                          type="time"
                          value={time}
                          onChange={(e) => setTime(e.target.value)}
                        />
                      </label>
                    )}
                  </div>
                )}
                {(timed || horary) && (
                  <City
                    label={horary ? 'Место вопроса' : 'Место рождения'}
                    value={place}
                    choose={setPlace}
                  />
                )}
                {solar && (
                  <City
                    label="Где встретите соляр"
                    value={dest}
                    choose={setDest}
                  />
                )}
                {(horary || solar) && (
                  <div className={css.row}>
                    {solar && (
                      <label>
                        Год
                        <input
                          type="number"
                          min="1801"
                          max="2200"
                          required
                          value={year || ''}
                          onChange={(e) => changeYear(+e.target.value)}
                        />
                      </label>
                    )}
                    <label>
                      Дома
                      <select
                        value={house}
                        onChange={(e) => houses(e.target.value)}
                      >
                        <option value="P">Плацидус</option>
                        <option value="E">Равные</option>
                        <option value="W">Целые знаки</option>
                      </select>
                    </label>
                  </div>
                )}
                {(horary || kind === 'mandala') && (
                  <label>
                    {horary ? 'Ваш вопрос · от 10 знаков' : 'Ваше намерение'}
                    <textarea
                      required
                      minLength={horary ? 10 : 1}
                      maxLength={horary ? 500 : 200}
                      value={text}
                      onChange={(e) => edit(e.target.value)}
                    />
                  </label>
                )}
                <label className={css.opt}>
                  <input
                    type="checkbox"
                    checked={explain}
                    onChange={(e) => allow(e.target.checked)}
                  />
                  Разрешить DeepSeek пояснить символы без текста вопроса и даты
                  рождения · раз в сутки
                </label>
                {error && <p role="alert">{error}</p>}
                <button type="submit">
                  {busy
                    ? 'Собираем результат…'
                    : kind === 'mandala'
                    ? 'Создать мандалу'
                    : solar || horary
                    ? 'Построить карту →'
                    : 'Открыть разбор →'}
                </button>
              </fieldset>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
