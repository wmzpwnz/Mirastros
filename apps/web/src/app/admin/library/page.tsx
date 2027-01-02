'use client';
import {Review} from './Review';
import { useEffect, useState } from 'react';
import { api } from '../../../services/api';
import { motifs } from '../../../components/live/links';
import type { Passage } from '../../../components/live/MotifSources';
import css from '../../../components/live/Memory.module.css';

type Coverage = { category:string; materials:number; target:number; schools:number };
const labels:Record<string,string> = {
  runes:'Руны',tarot:'Таро',dreams:'Сны',iching:'Ицзин',lenormand:'Ленорман',
  natal:'Натальная карта',horoscope:'Гороскоп',numerology:'Нумерология',destiny_matrix:'Матрица судьбы',
};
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
  const [passages, list] = useState<Passage[]>();
  const loadQuotes = () =>
    api
      .request<Passage[]>('/documents/passages', { cache: 'no-store' })
      .then(list);
  const [coverage, setCoverage] = useState<Coverage[]>([]);
  const total = coverage.reduce((sum,row) => sum + row.materials,0);
  const [school, chooseSchool] = useState('');
  const [schools, listSchools] = useState<string[]>([]);
  const [category, choose] = useState('runes');
  const [question, ask] = useState('');
  const [results, show] = useState<Result[]>();
  const [quote, setQuote] = useState<Quote | null>();
  const [busy, working] = useState(false);
  const [message, tell] = useState('');
  useEffect(() => {
    let current = true;
    listSchools([]);
    chooseSchool('');
    api.request<string[]>('/documents/schools?category=' + encodeURIComponent(category), {cache:'no-store'})
      .then(items => { if (current) listSchools(items); })
      .catch(() => { if (current) tell('Не удалось загрузить список школ.'); });
    return () => { current = false; };
  }, [category, coverage]);
  const load = async () => {
    const [editions, stats] = await Promise.all([
      api.request<Edition[]>('/documents/editions'),
      api.request<Coverage[]>('/documents/coverage', {cache:'no-store'}),
    ]);
    save(editions);
    setCoverage(stats);
  };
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
      body: JSON.stringify({ query: question, category, school: school || undefined }),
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
      {coverage.length>0 && <section>
        <h2>Допущено к поиску · {total} из {coverage.reduce((n,r)=>n+r.target,0)}</h2>
        <p>Первый рубеж · 1 000 материалов. Переводы одного архивного отрывка считаются один раз.</p>
        <progress value={Math.min(1000,total)} max={1000} aria-label="Первая тысяча" style={{width:'100%'}}/>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,165px),1fr))',gap:8}}>
          {coverage.map(row => <button key={row.category} disabled={busy}
            onClick={()=>{choose(row.category);reset()}} aria-pressed={category===row.category}>
            {labels[row.category]}<br/>{row.materials} / {row.target}<br/>Школ · {row.schools}
          </button>)}
        </div>
      </section>}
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
              {Object.entries(labels).map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label>
            Школа или традиция
            <select value={school} onChange={event => {chooseSchool(event.target.value);reset();}}>
              <option value="">Все издания раздела</option>
              {schools.map(value => <option key={value} value={value}>{value}</option>)}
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
              {(category === 'dreams' || category === 'tarot') && (
                <details>
                  <summary>Выбрать цитату для читателей</summary>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const form = e.currentTarget;
                      const f = new FormData(form);
                      void action(async () => {
                        await api.request('/documents/passages/' + r.id, {
                          method: 'POST',
                          body: JSON.stringify({
                            motif: f.get('motif'),
                            quote: f.get('quote'),
                            confirmed: f.has('confirmed'),
                          }),
                        });
                        form.reset();
                        tell('Цитата опубликована.');
                        await loadQuotes();
                      });
                    }}
                  >
                    <label>
                      Образ
                      <select name="motif">
                        {motifs.map(([label]) => (
                          <option key={label}>{label}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Точная цитата из фрагмента S{r.id}
                      <textarea
                        name="quote"
                        required
                        minLength={12}
                        maxLength={350}
                      />
                    </label>
                    <label>
                      <input type="checkbox" name="confirmed" required /> Сверил
                      смысл, реквизиты и право показать этот отрывок всем
                      зарегистрированным читателям.
                    </label>
                    <button>Опубликовать цитату</button>
                  </form>
                </details>
              )}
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
            <summary>Редактура и новые источники</summary>
            <Review key={category} category={category} reload={load}/>
          </details>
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
            <summary>Цитаты для читателей</summary>
            <button type="button" onClick={() => void action(loadQuotes)}>
              Загрузить цитаты
            </button>
            {passages?.length === 0 && <p>Пока нет опубликованных цитат.</p>}
            {passages?.map((r) => (
              <article key={r.id + r.motif}>
                <strong>
                  {r.motif} · {r.category === 'dreams' ? 'Сны' : 'Таро'}
                </strong>
                <p>{r.quote}</p>
                <p>{r.citation}</p>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('Убрать цитату из личных разборов?'))
                      void action(async () => {
                        await api.request(
                          '/documents/passages/' +
                            r.id +
                            '/' +
                            encodeURIComponent(r.motif),
                          { method: 'DELETE' }
                        );
                        await loadQuotes();
                        tell('Цитата отозвана.');
                      });
                  }}
                >
                  Отозвать
                </button>
              </article>
            ))}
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
