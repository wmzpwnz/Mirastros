'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { api } from '../../services/api';
import styles from './Live.module.css';
import css from './Dream.module.css';
import { evidence, motifs, reflectionFor } from './links';
import { DreamCinema } from './DreamCinema';

type Dream = { id: string; dream_description: string; created_at: string };
function date(d: Dream) {
  const iso = d.created_at;
  return new Date(
    /Z$|[+-]\d\d:\d\d$/.test(iso) ? iso : iso + 'Z'
  ).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
function Pairs({
  index,
  select,
  label,
  dreams,
  open,
}: {
  index: number;
  select: (v: number) => void;
  label: string;
  dreams: Dream[];
  open: (id: string) => void;
}) {
  const start = Math.min(
    Math.max(0, index - 2),
    Math.max(0, dreams.length - 6)
  );
  const slice = dreams.slice(start, start + 6);
  const points = slice.map((d, i) => ({
    x: 16 + (i * 268) / (slice.length - 1),
    y: 46 + Math.sin((start + i) * 2 + 1) * 23,
  }));
  return (
    <>
      <svg viewBox="0 0 300 92" className={css.sky} aria-label="Связи снов">
        {points.slice(1).map((b, j) => {
          const a = points[j],
            active = j + start === index;
          return (
            <g
              key={j}
              role="button"
              aria-pressed={active}
              tabIndex={0}
              aria-label={'Сравнить пару ' + (start + j + 1)}
              onClick={() => select(start + j)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  select(start + j);
                }
              }}
            >
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={active ? '#ffe2a6' : '#ab9dd1'}
                strokeWidth={active ? 2 : 1}
              />
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="transparent"
                strokeWidth="40"
              />
            </g>
          );
        })}
        {points.map(({ x, y }, i) => (
          <g
            key={i}
            pointerEvents="none"
            transform={'translate(' + x + ' ' + y + ')'}
            opacity={index === start + i || index + 1 === start + i ? 1 : 0.5}
          >
            <circle r="14" fill="#b9a2ff33" />
            <circle r="9" stroke="#fdd79c88" fill="#281e47" />
            <path
              d="M0 -12 Q1 -1 9 0 Q1 1 0 12 Q-1 1 -9 0 Q-1 -1 0 -12Z"
              fill="#ffeac1"
            />
          </g>
        ))}
      </svg>
      <div className={css.pager}>
        <button disabled={!index} onClick={() => select(index - 1)}>
          ← Новее
        </button>
        <span>
          {index + 1} из {dreams.length - 1}
        </span>
        <button
          disabled={index >= dreams.length - 2}
          onClick={() => select(index + 1)}
        >
          Старше →
        </button>
      </div>
      <div className={css.pair} aria-live="polite">
        {dreams.slice(index, index + 2).map((d) => {
          const parts = evidence(d.dream_description, label);
          const first = parts.findIndex((p) => p.hit);
          return (
            <article key={d.id}>
              <strong>{date(d)}</strong>
              <p>
                {first > 0 && parts[first - 1].text.length > 62 ? '…' : ''}
                {parts[first - 1]?.text.slice(-62)}
                <mark>{parts[first]?.text}</mark>
                {parts[first + 1]?.text.slice(0, 82)}
                {parts[first + 1]?.text.length > 82 || parts.length > first + 2
                  ? '…'
                  : ''}
              </p>
              <button onClick={() => open(d.id)}>Кино сна</button>
              <Link href={'/history/dreams/' + encodeURIComponent(d.id)}>
                Вся запись →
              </Link>
            </article>
          );
        })}
      </div>
      <p>{reflectionFor(label)} Совпадение слов может быть случайным.</p>
    </>
  );
}
export function DreamJournal() {
  const [dreams, set] = useState<Dream[]>();
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const [selected, select] = useState('');
  const [index, setIndex] = useState(0);
  const [film, open] = useState('');
  useEffect(() => {
    let live = true;
    api
      .request<{ dreams: Dream[] }>('/dreams/history?limit=30', {
        cache: 'no-store',
      })
      .then((data) => {
        if (live) set(data.dreams);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [attempt]);
  if (failed)
    return (
      <div role="alert" className={css.journal}>
        Не удалось открыть дневник.{' '}
        <button
          onClick={() => {
            fail(false);
            retry(attempt + 1);
          }}
        >
          Повторить
        </button>
      </div>
    );
  if (!dreams) return <p role="status">Открываем дневник…</p>;
  const groups = motifs
    .map(([label, pattern]) => ({
      label,
      matches: dreams.filter((d) => pattern.test(d.dream_description)),
    }))
    .filter((g) => g.matches.length > 1)
    .sort((a, b) => b.matches.length - a.matches.length);
  const group = groups.find((g) => g.label === selected) || groups[0];
  const current = dreams.find((d) => d.id === film);
  if (current)
    return (
      <div className={css.journal}>
        <button onClick={() => open('')}>← К дневнику</button>
        <DreamCinema id={current.id} text={current.dream_description} />
        <Link href={'/history/dreams/' + encodeURIComponent(current.id)}>
          Открыть запись · {date(current)} →
        </Link>
      </div>
    );
  return (
    <section className={css.journal}>
      <header>
        <h2>Созвездие снов</h2>
        <small>ЗАПИСЕЙ · {dreams.length}</small>
      </header>
      {!dreams.length ? (
        <p>
          После первого толкования здесь появится сон. Его можно будет
          посмотреть как короткую сцену.
        </p>
      ) : (
        <>
          {group ? (
            <>
              <p>
                Образы в последних 30 снах. Слева — более свежий сон. Нажмите на
                линию между звёздами, чтобы сравнить записи.
              </p>
              <div className={css.choices}>
                {groups.map((g) => (
                  <button
                    key={g.label}
                    aria-pressed={group === g}
                    onClick={() => {
                      select(g.label);
                      setIndex(0);
                    }}
                  >
                    {g.label} · {g.matches.length}
                  </button>
                ))}
              </div>
              <Pairs
                index={index}
                select={setIndex}
                key={group.label}
                dreams={group.matches}
                label={group.label}
                open={open}
              />
            </>
          ) : (
            <p>
              Пока нет повторяющихся образов из словаря. Каждый сон уже можно
              посмотреть отдельно.
            </p>
          )}
          <h3>Последние сны</h3>
          {dreams.map((d) => (
            <div key={d.id} className={css.entry}>
              <Link href={'/history/dreams/' + encodeURIComponent(d.id)}>
                <small>{date(d)}</small>
                <span>{d.dream_description}</span>
              </Link>
              <button onClick={() => open(d.id)}>Кино сна</button>
            </div>
          ))}
          <Link href="/history">Вся история →</Link>
        </>
      )}
    </section>
  );
}
type Voice = {
  lang: string;
  start(): void;
  abort(): void;
  onresult: (event: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>;
  }) => void;
  onend: () => void;
  onerror: () => void;
};
export function Dictate({ append }: { append: (value: string) => void }) {
  const [status, setStatus] = useState('');
  const [supported, setSupported] = useState(false);
  const voice = useRef<Voice>();
  useEffect(() => {
    const browser = window as Window & {
      SpeechRecognition?: new () => Voice;
      webkitSpeechRecognition?: new () => Voice;
    };
    const Speech = browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if (!Speech) return;
    voice.current = new Speech();
    setSupported(true);
    return () => voice.current?.abort();
  }, []);
  if (!supported) return null;
  return (
    <>
      {' '}
      <small>
        При диктовке браузер может передать голос службе распознавания речи.
      </small>
      <button
        type="button"
        className={styles.action}
        onClick={() => {
          const recorder = voice.current;
          if (!recorder) return;
          if (status === 'Слушаю…') {
            recorder.abort();
            return;
          }
          recorder.lang = 'ru-RU';
          recorder.onresult = (e) => append(e.results[0][0].transcript);
          recorder.onerror = () => setStatus('Диктовка прервана');
          recorder.onend = () =>
            setStatus((old) => (old === 'Слушаю…' ? '' : old));
          try {
            recorder.start();
            setStatus('Слушаю…');
          } catch {
            setStatus('Диктовка недоступна');
          }
        }}
      >
        {status || 'Рассказать голосом'}
      </button>
    </>
  );
}
