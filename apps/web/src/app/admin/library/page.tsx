'use client';
import { useEffect, useState } from 'react';
import { api } from '../../../services/api';
import css from '../../../components/live/Memory.module.css';

type Edition = {
  id: number;
  title: string;
  category: string;
  released: boolean;
};
type Result = { id: number; text: string; citation: string; semantic: boolean };
type Quote = { quote: string; citation: string };
const fields = [
  ['title', 'Название'],
  ['author', 'Автор'],
  ['edition', 'Издание и год'],
  ['school', 'Школа или традиция'],
  ['source', 'Источник или библиографическая ссылка'],
  ['rights', 'Основание для использования текста'],
];
export default function Library() {
  const [docs, save] = useState<Edition[]>();
  const [category, choose] = useState('runes');
  const [question, ask] = useState('');
  const [results, show] = useState<Result[]>();
  const [quote, setQuote] = useState<Quote | null>();
  const [busy, working] = useState(false);
  const [message, tell] = useState('');
  const load = () => api.request<Edition[]>('/documents/editions').then(save);
  useEffect(() => {
    load().catch(() =>
      tell('Нужен подтверждённый аккаунт редактора или доступ к серверу.')
    );
  }, []);
  function reset() {
    show(undefined);
    setQuote(undefined);
    tell('');
  }
  async function action(run: () => Promise<void>) {
    working(true);
    tell('');
    try {
      await run();
    } catch (e) {
      tell(e instanceof Error ? e.message : 'Запрос не выполнен');
    } finally {
      working(false);
    }
  }
  async function search(ai: boolean) {
    const options = {
      method: 'POST',
      body: JSON.stringify({ query: question, category }),
    };
    if (ai) {
      setQuote(undefined);
      setQuote(
        (
          await api.request<{ match: Quote | null }>(
            '/documents/quote',
            options,
            true,
            70000
          )
        ).match
      );
    } else {
      reset();
      show(
        (await api.request<{ results: Result[] }>('/documents/search', options))
          .results
      );
    }
  }
  return (
    <main className={css.memory} style={{ maxWidth: 850 }}>
      <h1>✧ Библиотека Mirastros</h1>
      <p role="status">{busy ? 'Запрос обрабатывается…' : message}</p>
      {docs && (
        <fieldset className={css.editor} disabled={busy}>
          <label>
            Раздел
            <select
              value={category}
              onChange={(e) => {
                choose(e.target.value);
                reset();
              }}
            >
              {Object.entries({
                runes: 'Руны',
                tarot: 'Таро',
                dreams: 'Сны',
                iching: 'Ицзин',
                lenormand: 'Ленорман',
                natal: 'Натальная карта',
                horoscope: 'Гороскоп',
                numerology: 'Нумерология',
                destiny_matrix: 'Матрица судьбы',
              }).map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void action(() => search(false));
            }}
          >
            <label>
              Поиск по выпущенным изданиям
              <input
                required
                minLength={2}
                maxLength={500}
                value={question}
                onChange={(e) => {
                  ask(e.target.value);
                  reset();
                }}
              />
            </label>
            <button>Найти фрагменты</button>
          </form>
          {results?.length === 0 && <p>Подходящих фрагментов нет.</p>}
          {results?.map((r) => (
            <article key={r.id}>
              <p>{r.text}</p>
              <strong>
                S{r.id} · {r.citation}
              </strong>
            </article>
          ))}
          {!!results?.length && (
            <details>
              <summary>Подбор цитаты · пилот</summary>
              <p>
                Вопрос и отобранные фрагменты будут отправлены DeepSeek.
                Проверьте права на передачу. Не вводите личные данные.
              </p>
              <button onClick={() => void action(() => search(true))}>
                Передать и выбрать цитату
              </button>
              {quote === null ? (
                <p>Подтверждённой цитаты нет.</p>
              ) : (
                quote && (
                  <p>
                    «{quote.quote}» · {quote.citation}
                  </p>
                )
              )}
            </details>
          )}
          <details>
            <summary>Добавить проверенное издание</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const data = new FormData(form);
                data.set('category', category);
                if (!(data.get('file') as File)?.size) data.delete('file');
                void action(async () => {
                  reset();
                  const result = await api.request<{ id: number }>(
                    '/documents/editions',
                    { method: 'POST', body: data },
                    false,
                    120000
                  );
                  form.reset();
                  tell('Издание №' + result.id + ' добавлено.');
                  await load();
                });
              }}
            >
              {fields.map(([id, label]) => (
                <label key={id}>
                  {label}
                  <input required name={id} maxLength={160} />
                </label>
              ))}
              <label>
                Текстовый PDF до 10 МБ
                <input type="file" accept=".pdf" name="file" />
              </label>
              <label>
                Или текст издания
                <textarea name="content" rows={6} />
              </label>
              <label>
                <input required type="checkbox" name="confirmed" value="true" />{' '}
                Я проверил источник и разрешение на использование в ответах.
                После выпуска текст нельзя отредактировать.
              </label>
              <button>Выпустить издание</button>
            </form>
          </details>
          <details>
            <summary>Последние 100 загрузок</summary>
            {docs.map((doc) => (
              <p key={doc.id}>
                №{doc.id} · {doc.title} · {doc.category} ·{' '}
                {doc.released ? 'В поиске' : 'Вне поиска'}
              </p>
            ))}
          </details>
        </fieldset>
      )}
    </main>
  );
}
