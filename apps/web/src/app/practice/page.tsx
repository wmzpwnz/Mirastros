'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '../../services/api';
import { getReading } from '../../components/destiny/matrixReading';
import s from './practice.module.css';

type Row = {
  id: string;
  birth_date: string;
  created: string;
  expires: string | null;
  version: string;
};
type Report = Row & {
  verified: boolean | null;
  atlas: {
    source: string;
    positions: {
      key: string;
      label: string;
      value: number;
      formula: string;
      x: number | null;
      y: number | null;
    }[];
  };
};
const dateLabel = (v: string) => v.split('-').reverse().join('.');
function Atlas({ report }: { report: Report }) {
  const nodes = report.atlas.positions.filter(
    (p) => p.x !== null && p.y !== null
  );
  return (
    <article className={s.report}>
      <small>МИРАСТРОС · ОТЧЁТ {report.id.slice(0, 8)}</small>
      <h1>Матрица судьбы</h1>
      <p>
        Дата рождения · {dateLabel(report.birth_date)}
        <br />
        Создан {new Date(report.created).toLocaleString('ru-RU')} ·{' '}
        {report.version}
      </p>
      <div className={s.hero}>
        <svg
          viewBox="0 0 100 100"
          role="img"
          aria-label="Два квадрата матрицы. Все значения приведены ниже."
        >
          <g stroke="currentColor" fill="none" strokeWidth=".38">
            <circle cx="50" cy="50" r="44" />
            <circle cx="50" cy="50" r="35" strokeDasharray="1 2" />
            {[
              [0, 1, 2, 3],
              [5, 6, 7, 8],
            ].map((ids) => (
              <polygon
                key={ids[0]}
                points={ids
                  .map((i) =>
                    nodes[i] ? [nodes[i].x, nodes[i].y].join(',') : ''
                  )
                  .join(' ')}
              />
            ))}
            {nodes.map((n) => (
              <line key={n.key} x1={50} y1={50} x2={n.x!} y2={n.y!} />
            ))}
          </g>
          {nodes.map((n) => (
            <g key={n.key}>
              <circle
                cx={n.x!}
                cy={n.y!}
                r="6.8"
                stroke="currentColor"
                strokeWidth=".4"
              />
              <text x={n.x!} y={n.y! + 2} textAnchor="middle" fontSize="6">
                {n.value}
              </text>
            </g>
          ))}
        </svg>
        <div>
          <h2>
            {report.verified
              ? 'Сверено 19 позиций'
              : report.verified === null
              ? 'Версия недоступна'
              : 'Обнаружено расхождение'}
          </h2>
          <p>
            {report.verified
              ? 'Сервер заново выполнил расчёт по дате и сверил каждое значение и формулу с сохранённой копией.'
              : 'Для проверки используйте сохранённые формулы и источник.'}
          </p>
          <p>
            Числа больше 22 сокращаем сложением цифр. Символические пояснения
            Mirastros служат для размышления. Независимой рецензии пока нет.
          </p>
          <Link href="/methods/v1#matrix">Методика и контрольный пример ↗</Link>
        </div>
      </div>
      {report.atlas.positions.map((p, i) => {
        const r = report.verified ? getReading(p.key, p.value) : null;
        return (
          <section key={p.key}>
            <h3>
              {i + 1}. {p.label} · {p.value}
            </h3>
            <div className={s.formula}>{p.formula}</div>
            {r && (
              <details>
                <summary>
                  {r.title} · {r.name}
                </summary>
                <div>
                  <p>
                    {r.meaning} {r.opportunity}
                  </p>
                  <p>{r.challenge}</p>
                  <strong>{r.question}</strong>
                  <p>{r.practice}</p>
                </div>
              </details>
            )}
          </section>
        );
      })}
      <p>
        Источник схемы ·{' '}
        <a href={report.atlas.source} rel="noreferrer" target="_blank">
          {report.atlas.source}
        </a>
      </p>
      <p>
        Формулы сохранены при создании отчёта. Пояснения показаны в текущей
        редакции.
      </p>
    </article>
  );
}
export default function Practice() {
  const [list, setList] = useState<Row[]>([]),
    [report, set] = useState<Report>(),
    [date, change] = useState(''),
    [busy, lock] = useState(true),
    [message, say] = useState(''),
    [shared, guest] = useState<boolean>(),
    [url, link] = useState(''),
    [days, term] = useState('7');
  useEffect(() => {
    let live = true;
    const token = location.hash.slice(1);
    // Print headers and PDF metadata can contain the current URL.
    const beforePrint = () => {
      if (token && location.hash.slice(1) === token)
        history.replaceState(history.state, '', location.pathname);
    };
    const afterPrint = () => {
      if (token && !location.hash)
        history.replaceState(history.state, '', '#' + token);
    };
    window.addEventListener('beforeprint', beforePrint);
    window.addEventListener('afterprint', afterPrint);
    const clear = () => {
      set(undefined);
      link('');
      setList([]);
      change('');
      lock(true);
    };
    const restart = () => {
      clear();
      window.location.reload();
    };
    const account = (e: StorageEvent) => {
      if (!e.key || ['accessToken', 'token'].includes(e.key)) restart();
    };
    const restored = (e: PageTransitionEvent) => {
      if (e.persisted) restart();
    };
    window.addEventListener('storage', account);
    window.addEventListener('hashchange', restart);
    window.addEventListener('pageshow', restored);
    guest(!!token);
    async function load() {
      try {
        if (token) {
          const res = await fetch('/api/practice/open', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token }),
            cache: 'no-store',
            credentials: 'omit',
          });
          if (!res.ok) throw Error();
          const data = await res.json();
          if (live) set(data);
        } else {
          const rows = await api.request<Row[]>('/practice', {
            cache: 'no-store',
          });
          if (live) setList(rows);
          const own = await api
            .request<{ birth_date: string } | null>('/destiny-matrix/atlas')
            .catch(() => null);
          if (live && own) change(own.birth_date);
        }
      } catch {
        if (live)
          say(
            token
              ? 'Отчёт недоступен. Проверьте ссылку и срок доступа.'
              : 'Войдите в аккаунт или повторите попытку позже.'
          );
      } finally {
        if (live) lock(false);
      }
    }
    void load();
    return () => {
      live = false;
      window.removeEventListener('beforeprint', beforePrint);
      window.removeEventListener('afterprint', afterPrint);
      window.removeEventListener('storage', account);
      window.removeEventListener('hashchange', restart);
      window.removeEventListener('pageshow', restored);
    };
  }, []);
  async function act(run: () => Promise<void>) {
    if (busy) return;
    lock(true);
    say('');
    try {
      await run();
    } catch {
      say(
        'Не удалось подтвердить действие. Проверьте данные и обновите страницу.'
      );
    } finally {
      lock(false);
    }
  }
  function display(r: Report) {
    set(r);
    link('');
    setList((old) => [r, ...old.filter((i) => i.id !== r.id)]);
    window.scrollTo(0, 0);
  }
  function expires(value: string | null) {
    set((r) => (r ? { ...r, expires: value } : r));
    setList((rows) =>
      rows.map((i) => (i.id === report?.id ? { ...i, expires: value } : i))
    );
  }
  const path = '/practice/' + report?.id;
  return (
    <main className={s.page}>
      <nav>
        <Link href="/destiny-matrix">✧ Мирастрос</Link>
        {report && !shared && (
          <button
            disabled={busy}
            onClick={() => {
              set(undefined);
              link('');
              say('');
            }}
          >
            Все отчёты
          </button>
        )}
      </nav>
      <p role="status">{busy ? 'Проверяем данные…' : message}</p>
      {shared === false && !report && (
        <>
          <small>МИРАСТРОС · МАТРИЦА СУДЬБЫ</small>
          <h1>Кабинет практика</h1>
          <p>
            Каждый отчёт сохраняется отдельно. Личная матрица остаётся прежней.
          </p>
          {message && <Link href="/auth/login">Войти →</Link>}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void act(async () =>
                display(
                  await api.request<Report>('/practice', {
                    method: 'POST',
                    body: JSON.stringify({ birth_date: date, consent: true }),
                  })
                )
              );
            }}
          >
            <label>
              Дата рождения
              <input
                type="date"
                required
                value={date}
                onChange={(e) => change(e.target.value)}
              />
            </label>
            <label>
              <input type="checkbox" required key={date} /> Это моя дата или я
              получил согласие на её сохранение и расчёт.
            </label>
            <button disabled={busy || list.length >= 100}>
              Создать закрытый отчёт →
            </button>
          </form>
          <h2>Мои отчёты · {list.length} из 100</h2>
          {!busy && !message && !list.length && (
            <p>Здесь появятся сохранённые расчёты.</p>
          )}
          {list.map((r) => (
            <button
              className={s.row}
              key={r.id}
              disabled={busy}
              onClick={() =>
                void act(async () =>
                  display(
                    await api.request<Report>('/practice/' + r.id, {
                      cache: 'no-store',
                    })
                  )
                )
              }
            >
              {dateLabel(r.birth_date)} · {r.id.slice(0, 8)}
              <br />
              {r.expires
                ? 'Ссылка до ' + new Date(r.expires).toLocaleString('ru-RU')
                : 'Закрыт'}{' '}
              ↗
            </button>
          ))}
        </>
      )}
      {report && (
        <>
          <div className={s.actions}>
            <button onClick={() => window.print()}>Печать / PDF</button>
            <button
              onClick={() => {
                const a = document.createElement('a');
                a.href = URL.createObjectURL(
                  new Blob([JSON.stringify(report, null, 2)], {
                    type: 'application/json',
                  })
                );
                a.download = 'matrix-' + report.id + '.json';
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 1000);
              }}
            >
              Скачать JSON
            </button>
          </div>
          {!shared && (
            <details className={s.manage}>
              <summary>
                Управление доступом ·{' '}
                {report.expires ? 'есть ссылка' : 'закрыт'}
              </summary>
              <p>
                Каждый со ссылкой увидит дату рождения и все формулы. Новая
                ссылка заменит прежнюю. Уже скачанные копии останутся у
                получателей.
              </p>
              <label>
                Срок
                <select value={days} onChange={(e) => term(e.target.value)}>
                  <option value="1">24 часа</option>
                  <option value="7">7 дней</option>
                  <option value="30">30 дней</option>
                </select>
              </label>
              <button
                disabled={busy}
                onClick={() => {
                  if (
                    window.confirm(
                      'Разрешить доступ по ссылке к дате рождения и расчёту?'
                    )
                  )
                    void act(async () => {
                      const v = await api.request<{
                        token: string;
                        expires: string;
                      }>(path + '/grant', {
                        method: 'POST',
                        body: JSON.stringify({
                          days: Number(days),
                          disclose_date: true,
                        }),
                      });
                      expires(v.expires);
                      link(location.origin + '/practice#' + v.token);
                    });
                }}
              >
                Создать ссылку
              </button>
              {url && (
                <>
                  <label>
                    Сохраните ссылку сейчас
                    <input
                      readOnly
                      value={url}
                      onFocus={(e) => e.target.select()}
                    />
                  </label>
                  <button
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(url);
                        say('Ссылка скопирована.');
                      } catch {
                        say('Выделите ссылку и скопируйте вручную.');
                      }
                    }}
                  >
                    Скопировать
                  </button>
                </>
              )}
              {report.expires && (
                <>
                  <p>
                    Доступ до {new Date(report.expires).toLocaleString('ru-RU')}
                  </p>
                  <button
                    disabled={busy}
                    onClick={() =>
                      void act(async () => {
                        await api.request(path + '/grant', {
                          method: 'DELETE',
                        });
                        link('');
                        expires(null);
                        say('Ссылка отозвана.');
                      })
                    }
                  >
                    Отозвать ссылку
                  </button>
                </>
              )}
              <button
                disabled={busy}
                onClick={() => {
                  if (
                    window.confirm(
                      'Удалить отчёт безвозвратно и закрыть доступ?'
                    )
                  )
                    void act(async () => {
                      await api.request(path, { method: 'DELETE' });
                      setList((old) => old.filter((i) => i.id !== report.id));
                      set(undefined);
                      link('');
                    });
                }}
              >
                Удалить отчёт
              </button>
            </details>
          )}
          <Atlas report={report} />
        </>
      )}
    </main>
  );
}
