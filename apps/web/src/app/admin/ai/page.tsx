'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '../../../services/api';
import css from '../../../components/live/Memory.module.css';
import styles from './studio.module.css';

const names: Record<string, string> = {
  welcome_message: 'Приветствие',
  result_explanation: 'Толкование результата',
  dream_scene: 'Сцена сна',
  library_quote: 'Цитата библиотеки',
  general: 'Другие запросы',
  price: 'Тариф модели',
};
const blank = { currency: 'USD', input: '', hit: '', output: '' };
type Rate = typeof blank;
type Entry = Partial<Rate> & {
  version: number;
  created: string;
  editor: string;
  text?: string;
};
type History = { model: string; revisions: Entry[] };
type Expense = {
  model: string | null;
  purpose: string | null;
  currency: string | null;
  rate: string | null;
  prompt: string | null;
  calls: number;
  priced: number;
  measured: number;
  input: number | null;
  output: number | null;
  amount: string | null;
};
const labels = { input: 'Ввод без кэша', hit: 'Ввод из кэша', output: 'Ответ' };
function asRate(row?: Entry): Rate {
  return row
    ? {
        currency: row.currency!,
        input: row.input!,
        hit: row.hit!,
        output: row.output!,
      }
    : blank;
}
function Spending() {
  const [rows, set] = useState<Expense[]>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    let live = true;
    api
      .request<Expense[]>('/admin/ai/expenses')
      .then((v) => {
        if (live) set(v);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, []);
  if (!rows)
    return <p>{failed ? 'Сводка недоступна.' : 'Загружаем расходы…'}</p>;
  const totals: Record<string, number> = {};
  let calls = 0,
    priced = 0,
    measured = 0;
  for (const r of rows) {
    calls += r.calls;
    priced += r.priced;
    measured += r.measured;
    if (r.currency && r.amount !== null)
      totals[r.currency] = (totals[r.currency] || 0) + Number(r.amount);
  }
  return (
    <section>
      <h2>Расходы за 30 дней</h2>
      <div className={css.pair}>
        <article>
          Учтено ответов<h2>{calls}</h2>С данными о токенах · {measured}
        </article>
        <article>
          Оценка для {priced} из {calls}
          {Object.keys(totals).length ? (
            Object.entries(totals).map(([c, a]) => (
              <h2 key={c}>
                {a.toLocaleString('ru', { maximumFractionDigits: 12 })} {c}
              </h2>
            ))
          ) : (
            <p>Нет оценок</p>
          )}
        </article>
      </div>
      <p>
        Без оценки · {calls - priced}. Нужны тариф и статистика провайдера.
        Суммы рассчитаны по ценам на момент запроса. Сверяйте их со счётом
        провайдера.
      </p>
      {rows.map((r, i) => (
        <details key={i}>
          <summary>
            {names[r.purpose || ''] || 'Архив'} ·{' '}
            {r.amount !== null ? r.amount + ' ' + r.currency : 'Без оценки'} ·{' '}
            {r.calls} отв.
          </summary>
          <p>
            {r.model || 'Модель неизвестна'} · тариф {r.rate || '—'} · текст{' '}
            {r.prompt || '—'}
          </p>
          <p>
            Вход · {r.input ?? '—'} / выход · {r.output ?? '—'}
          </p>
        </details>
      ))}
    </section>
  );
}
export default function Studio() {
  const [scope, choose] = useState('welcome_message'),
    [data, set] = useState<History>(),
    [text, write] = useState(''),
    [rate, price] = useState(blank),
    [busy, lock] = useState(false),
    [msg, say] = useState(''),
    [more, next] = useState(false),
    [refresh, reload] = useState(0);
  const isRate = scope === 'price',
    current = data?.revisions[0],
    base = current?.version || 0;
  const changed = isRate
    ? JSON.stringify(rate) !== JSON.stringify(asRate(current))
    : text.trim() !== (current?.text || '');
  useEffect(() => {
    let live = true;
    api
      .request<History>('/admin/ai/history/' + scope)
      .then((h) => {
        if (!live) return;
        set(h);
        next(h.revisions.length === 20);
        write(h.revisions[0]?.text || '');
        price(scope === 'price' ? asRate(h.revisions[0]) : blank);
      })
      .catch(() => {
        if (live) say('Нет доступа или сервер недоступен. Обновите страницу.');
      });
    return () => {
      live = false;
    };
  }, [scope, refresh]);
  useEffect(() => {
    function clear(e: StorageEvent) {
      if (!e.key || ['accessToken', 'token'].includes(e.key))
        window.location.reload();
    }
    window.addEventListener('storage', clear);
    return () => window.removeEventListener('storage', clear);
  }, []);
  async function older() {
    if (!data) return;
    lock(true);
    try {
      const h = await api.request<History>(
        '/admin/ai/history/' + scope + '?offset=' + data.revisions.length
      );
      if (
        h.model !== data.model ||
        h.revisions[0]?.version !== base - data.revisions.length
      ) {
        say('История изменилась. Обновите страницу.');
        return;
      }
      set({ ...data, revisions: [...data.revisions, ...h.revisions] });
      next(h.revisions.length === 20 && h.revisions[19].version > 1);
    } catch {
      say('Не удалось загрузить версии.');
    } finally {
      lock(false);
    }
  }
  async function publish() {
    if (
      !data ||
      !changed ||
      busy ||
      !window.confirm(
        'Опубликовать «' + names[scope] + '» для всех новых запросов?'
      )
    )
      return;
    lock(true);
    say('');
    try {
      const saved = await api.request<{ version: number }>(
        '/admin/ai/history/' + scope,
        {
          method: 'POST',
          body: JSON.stringify(
            isRate ? { base, model: data.model, ...rate } : { base, text }
          ),
        }
      );
      set(undefined);
      say('Опубликована версия ' + saved.version);
      reload((n) => n + 1);
    } catch (e) {
      say(
        e instanceof Error && e.message.includes('изменилась')
          ? e.message
          : 'Не удалось подтвердить публикацию. Сохраните черновик и проверьте историю.'
      );
    } finally {
      lock(false);
    }
  }
  return (
    <main className={css.memory + ' ' + styles.studio}>
      <nav className={css.bar}>
        <Link href="/admin">← Управление</Link>
        <Link href="/admin/library">Библиотека →</Link>
      </nav>
      <h1>Голос Мирастрос</h1>
      <div className={css.editor}>
        <label>
          Настройка
          <select
            disabled={busy}
            value={scope}
            onChange={(e) => {
              if (
                changed &&
                !window.confirm('Отбросить несохранённые изменения?')
              )
                return;
              set(undefined);
              write('');
              price(blank);
              say('');
              choose(e.target.value);
            }}
          >
            {Object.entries(names).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <p role="status">{msg || (!data ? 'Загрузка…' : '')}</p>
        {data && (
          <>
            <strong>
              {data.model} · {base ? 'Версия ' + base : 'Базовые настройки'}
            </strong>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                publish();
              }}
            >
              <fieldset disabled={busy}>
                {isRate ? (
                  <>
                    <p>
                      Цены за миллион токенов. Укажите актуальные значения
                      провайдера. Тариф применяется только к этой модели.
                    </p>
                    <label>
                      Валюта
                      <select
                        value={rate.currency}
                        onChange={(e) =>
                          price({ ...rate, currency: e.target.value })
                        }
                      >
                        {['USD', 'RUB', 'CNY', 'EUR'].map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </label>
                    <div className={styles.prices}>
                      {(Object.keys(labels) as Array<keyof typeof labels>).map(
                        (k) => (
                          <label key={k}>
                            {labels[k]}
                            <input
                              inputMode="decimal"
                              required
                              pattern="(0|[1-9][0-9]{0,6})([.][0-9]{1,6})?"
                              title="Положительное число или ноль, до 6 знаков после точки"
                              value={rate[k]}
                              onChange={(e) =>
                                price({
                                  ...rate,
                                  [k]: e.target.value.replace(',', '.'),
                                })
                              }
                            />
                          </label>
                        )
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <p>
                      Уточните стиль и подачу. Обязательные правила и формат
                      ответа остаются в коде. Не вводите персональные данные и
                      ключи.
                    </p>
                    <label>
                      Инструкция для модели
                      <textarea
                        maxLength={1800}
                        rows={6}
                        value={text}
                        onChange={(e) => write(e.target.value)}
                        placeholder="Оставьте пустым для базового стиля"
                      />
                    </label>
                    <small>{text.length} / 1800</small>
                  </>
                )}
                <div className={css.bar}>
                  <button disabled={!changed}>Опубликовать</button>
                  {!isRate && (
                    <button type="button" onClick={() => write('')}>
                      Базовый стиль
                    </button>
                  )}
                </div>
              </fieldset>
            </form>
            <h2>История версий</h2>
            {!base && <p>Изменений пока нет.</p>}
            {data.revisions.map((r) => (
              <details key={r.version}>
                <summary>
                  № {r.version} · {new Date(r.created).toLocaleString('ru')}
                  {r.version === base ? ' · действует' : ''}
                </summary>
                <p>
                  {isRate
                    ? [r.input, r.hit, r.output].join(' / ') + ' ' + r.currency
                    : r.text || 'Базовый стиль'}
                </p>
                <small>Автор · {r.editor}</small>
                <div>
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (changed && !window.confirm('Заменить черновик?'))
                        return;
                      if (isRate) price(asRate(r));
                      else write(r.text || '');
                      say(
                        'Версия ' +
                          r.version +
                          ' в редакторе. Проверьте и опубликуйте.'
                      );
                      window.scrollTo(0, 0);
                    }}
                  >
                    В редактор
                  </button>
                </div>
              </details>
            ))}
            {more && base > data.revisions.length && (
              <button disabled={busy} onClick={older}>
                Ранее
              </button>
            )}
          </>
        )}
      </div>
      <Spending key={refresh} />
    </main>
  );
}
