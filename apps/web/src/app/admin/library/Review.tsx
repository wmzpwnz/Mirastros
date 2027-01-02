'use client';
import { useState } from 'react';
import { api } from '../../../services/api';
type Item = {
  id: string;
  title: string;
  author: string;
  url: string;
  first: number;
  last: number;
  topic: string;
  content: string;
};
type Results = {
  total: number; items: Item[]; archive: number; remaining: number;
  released_locators: number; target: number | null;
};
export function Review({
  category,
  reload,
}: {
  category: string;
  reload: () => Promise<void>;
}) {
  const [term, edit] = useState(''),
    [page, set] = useState<Results>(),
    [priority, prioritize] = useState(false),
    [offset, move] = useState(0),
    [message, tell] = useState(''),
    [busy, wait] = useState(false);
  async function find(n: number) {
    wait(true);
    tell('');
    try {
      set(
        await api.request<Results>(
          '/documents/review?category=' +
            category +
            '&q=' +
            encodeURIComponent(term) +
            '&priority=' + priority +
            '&offset=' +
            n,
          { cache: 'no-store' }
        )
      );
      move(n);
    } catch {
      tell('Не удалось получить материалы.');
    } finally {
      wait(false);
    }
  }
  return (
    <details>
      <summary>Архив для проверки · оригиналы на английском</summary>
      <p>
        Черновые выдержки, возможны ошибки распознавания. До выпуска проверьте
        скан, контекст, авторство и права. Поиск по русским переводам доступен
        после отдельной публикации.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void find(0);
        }}
      >
        <label>
          <input type="checkbox" checked={priority} disabled={busy}
            onChange={(event) => { prioritize(event.target.checked); set(undefined); }} />
          Только невыпущенные фрагменты из первой тысячи
        </label>
        <label>
          Слово, автор или код фрагмента
          <input
            value={term}
            maxLength={120}
            onChange={(e) => {
              edit(e.target.value);
              set(undefined);
            }}
            placeholder="water, Sun, Legge"
          />
        </label>
        <button disabled={busy}>Найти в архиве</button>
      </form>
      <p role="status">{message}</p>
      {page && (
        <>
          <p>
            В архиве {page.archive} · из них выпущено {page.released_locators}.
            В приоритетной очереди осталось {page.remaining}.
            {page.target && <> Цель раздела — {page.target} материалов из всех источников.</>}
          </p>
          <p>
            {page.total ? offset + 1 : 0}–{offset + page.items.length} из{' '}
            {page.total}
          </p>
          {page.items.map((v) => (
            <details key={v.id}>
              <summary>
                {v.id} · {v.topic || v.title} · строки {v.first}–{v.last}
              </summary>
              <a href={v.url} target="_blank" rel="noreferrer">
                {v.author} · открыть оригинал ↗
              </a>
              <blockquote lang="en">{v.content}</blockquote>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget,
                    data = new FormData(form);
                  Object.entries({
                    category,
                    locator: v.id,
                    author: v.author,
                    title: v.title + ' · ' + v.id,
                    source: v.url,
                    content: v.content,
                  }).forEach(([k, x]) => data.set(k, x));
                  wait(true);
                  tell('');
                  try {
                    const result = await api.request<{ id: number }>(
                      '/documents/editions',
                      { method: 'POST', body: data },
                      false,
                      120000
                    );
                    form.reset();
                    await find(priority && page.items.length === 1 ? Math.max(0, offset - 8) : offset);
                    tell('Выпущено издание №' + result.id);
                    await reload().catch(() => tell('Издание выпущено. Обновите список.'));
                  } catch {
                    tell('Проверьте реквизиты и список выпущенных изданий.');
                  } finally {
                    wait(false);
                  }
                }}
              >
                <fieldset>
                  <legend>Русское издание · по желанию</legend>
                  <p>
                    Заполните оба поля для поиска по переводу. Оригинал
                    сохранится для сверки. Оставьте оба поля пустыми для выпуска
                    на языке оригинала.
                  </p>
                  <label>
                    Текст перевода
                    <textarea name="translation" maxLength={5000} rows={5} />
                  </label>
                  <label>
                    Переводчик
                    <input name="translator" maxLength={120} />
                  </label>
                </fieldset>
                <label>
                  Издание, год и страница
                  <input name="edition" required maxLength={150} />
                </label>
                <label>
                  Школа и границы применения
                  <input name="school" required maxLength={150} />
                </label>
                <label>
                  Основание для использования
                  <input name="rights" required maxLength={250} />
                </label>
                <label>
                  <input
                    name="confirmed"
                    value="true"
                    type="checkbox"
                    required
                  />{' '}
                  Сверил со сканом, проверил права и уместность цитаты
                </label>
                <button disabled={busy}>Выпустить проверенное издание</button>
              </form>
            </details>
          ))}
          <button disabled={!offset || busy} onClick={() => find(offset - 8)}>
            Назад
          </button>
          <button
            disabled={offset + 8 >= page.total || busy}
            onClick={() => find(offset + 8)}
          >
            Дальше
          </button>
        </>
      )}
    </details>
  );
}
