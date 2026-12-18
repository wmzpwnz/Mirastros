'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from '../../services/api';
import styles from './Live.module.css';

type Dream = { id: string; dream_description: string; created_at: string };
const motifs = [
  [
    'Вода',
    /(?:^|[^а-яё])(?:вод(?:а|ы|у|е|ой|ою)|мор(?:е|я|ю|ем)|рек(?:а|и|у|е|ой)|океан[а-я]*)(?![а-яё])/iu,
  ],
  ['Дом', /(?:^|[^а-яё])дом(?:а|е|у|ом|ов|ах)?(?![а-яё])/iu],
  ['Дорога', /(?:^|[^а-яё])дорог(?:а|и|у|е|ой|ам|ах)?(?![а-яё])/iu],
] as const;

function DreamLine({
  matches,
  index: current,
}: {
  matches: Dream[];
  index: number;
}) {
  const points = matches.map((dream, index) => ({
    id: dream.id,
    x: 10 + (280 * index) / (matches.length - 1),
    y:
      12 +
      (Array.from(dream.id).reduce((sum, c) => sum + c.charCodeAt(0), 0) % 46),
  }));
  return (
    <svg
      viewBox="0 0 300 70"
      width="100%"
      aria-hidden="true"
      style={{ maxWidth: 420, display: 'block', margin: 'auto' }}
    >
      <line
        x1={points[current].x}
        y1={points[current].y}
        x2={points[current + 1].x}
        y2={points[current + 1].y}
        stroke="#ffc878"
        strokeWidth="2.6"
      />
      <polyline
        fill="none"
        stroke="#af98d8"
        points={points.map((p) => p.x + ',' + p.y).join(' ')}
      />
      {points.map(({ id, x, y }, i) => (
        <g
          opacity={i === current || i === current + 1 ? 1 : 0.4}
          key={id}
          transform={'translate(' + x + ' ' + y + ')'}
        >
          <circle r="9" fill="#c599fb" opacity=".16" />
          <path
            d="M0 -8 Q1 -1 6 0 Q1 1 0 8 Q-1 1 -6 0 Q-1 -1 0 -8Z"
            fill="#ffdfa3"
          />
        </g>
      ))}
    </svg>
  );
}

function DreamPair({ label, matches }: { label: string; matches: Dream[] }) {
  const [index, setIndex] = useState(0);
  return (
    <details className={styles.constellation}>
      <summary>
        {label} · {matches.length}
        <DreamLine matches={matches} index={index} />
      </summary>
      <div className={styles.row}>
        <button
          className={styles.action}
          disabled={!index}
          onClick={() => setIndex(index - 1)}
        >
          ← Новее
        </button>
        <span>
          {index + 1} из {matches.length - 1}
        </span>
        <button
          className={styles.action}
          disabled={index >= matches.length - 2}
          onClick={() => setIndex(index + 1)}
        >
          Старше →
        </button>
      </div>
      <p>
        В обеих записях встречается образ «{label}». Что изменилось между ними?
      </p>
      <div aria-live="polite" className={styles.pair}>
        {matches.slice(index, index + 2).map((d) => (
          <article key={d.id}>
            <strong>
              {new Date(d.created_at).toLocaleDateString('ru-RU')}
            </strong>
            <p>{d.dream_description}</p>
          </article>
        ))}
      </div>
    </details>
  );
}

export function DreamJournal() {
  const [dreams, setDreams] = useState<Dream[]>([]);
  useEffect(() => {
    let active = true;
    api
      .request<{ dreams: Dream[] }>('/dreams/history?limit=30')
      .then((data) => {
        if (active) setDreams(data.dreams);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const groups = motifs
    .map(([label, pattern]) => ({
      label,
      matches: dreams.filter((d) => pattern.test(d.dream_description)),
    }))
    .filter((group) => group.matches.length > 1);
  if (!groups.length) return null;
  return (
    <section className={styles.stage}>
      <h2>Созвездие снов</h2>
      <p>
        Повторяющиеся образы в последних 30 записях. Каждая звезда — запись,
        слева самая свежая. Нажмите на линию, чтобы сравнить сны.
      </p>
      {groups.map(({ label, matches }) => (
        <DreamPair key={label} label={label} matches={matches} />
      ))}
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
  );
}

type Film = { state: 'processing' | 'ready' | 'failed'; url?: string };
export function DreamFilm({ id }: { id: string }) {
  const [enabled, setEnabled] = useState(false);
  const [film, setFilm] = useState<Film>();
  useEffect(() => {
    api
      .request<{ enabled: boolean }>('/dreams/film-status')
      .then((v) => setEnabled(v.enabled))
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (film?.state !== 'processing') return;
    let active = true;
    let timer: number;
    async function poll(attempt: number) {
      try {
        const job = await api.request<Film>(
          '/dreams/' + encodeURIComponent(id) + '/film',
          { method: 'POST' },
          true,
          65000
        );
        if (!active) return;
        if (job.state === 'processing' && attempt < 60)
          timer = window.setTimeout(() => poll(attempt + 1), 5000);
        else setFilm(job.state === 'processing' ? { state: 'failed' } : job);
      } catch {
        if (active) setFilm({ state: 'failed' });
      }
    }
    void poll(0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [id, film?.state]);
  if (!enabled) return null;
  return (
    <section className={styles.stage}>
      <h2>Кино сна</h2>
      {!film && (
        <>
          <p>
            DeepSeek получит текст сна, Replicate — описание сцены. Один клип за
            сутки. Видео доступно временно.
          </p>
          <button
            className={styles.action}
            onClick={() => setFilm({ state: 'processing' })}
          >
            Разрешить передачу и создать клип
          </button>
        </>
      )}
      {film?.state === 'processing' && (
        <p role="status">Давай вернёмся в твой сон. Я собираю его образы…</p>
      )}
      {film?.state === 'ready' && (
        <video controls playsInline src={film.url} style={{ width: '100%' }} />
      )}
      {film?.state === 'failed' && (
        <p role="status">Клип пока недоступен. Запись сна сохранена.</p>
      )}
    </section>
  );
}
