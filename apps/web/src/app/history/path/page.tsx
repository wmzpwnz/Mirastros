'use client';
import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { api } from '../../../services/api';
import {
  groupByDay,
  names,
  repeatedImages,
  type Entry,
  type Page,
} from '../../../../../../packages/react-features/src/path';
import type { components } from '@mirastros-universal/shared-core/api.generated';
import { LinkedSources } from './Sources';
import Month from './Month';
import NoteEditor from './NoteEditor';
import css from './path.module.css';

function href(entry: Entry) {
  if (entry.kind === 'natal') return '/services/natal';
  if (entry.kind === 'tarot') return '/history/tarot/' + entry.key + '#notes';
  return '/history/' + entry.kind + '/' + entry.key;
}
const format = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'long',
  timeZone: 'UTC',
});
export default function MyPath() {
  const [page, set] = useState<Page>();
  const [busy, wait] = useState(false);
  const [failure, fail] = useState(false);
  const [kind, select] = useState('');
  const [query, search] = useState('');
  const [compare, toggle] = useState(false);
  const [topic, choose] = useState('');
  const [editor, edit] = useState<Entry | 'new'>();
  const [openOnly, filterOpen] = useState(false);
  const [notice, notify] = useState('');
  const account = useRef('');
  const version = useRef(0);
  function close() {
    version.current++;
    account.current = '';
    edit(undefined);
    filterOpen(false);
    notify('');
    set(undefined);
    wait(false);
    fail(false);
    select('');
    search('');
    toggle(false);
    choose('');
  }
  useEffect(() => {
    function clear(e: StorageEvent) {
      if (!e.key || ['accessToken', 'token'].includes(e.key)) close();
    }
    window.addEventListener('storage', clear);
    window.addEventListener('pagehide', close);
    return () => {
      version.current++;
      window.removeEventListener('storage', clear);
      window.removeEventListener('pagehide', close);
    };
  }, []);
  async function load(reset = false, questions = openOnly) {
    if (busy) return;
    if (reset) {
      select('');
      search('');
      toggle(false);
      choose('');
    }
    const id = ++version.current;
    wait(true);
    fail(false);
    try {
      const current = await api.getCurrentUser();
      if (id !== version.current) return;
      if (!current.id || (account.current && current.id !== account.current))
        throw Error();
      const request: components['schemas']['PathRequest'] = {
        account: current.id,
        consent: true,
        before: reset ? undefined : page?.before,
        open_only: questions || undefined,
      };
      const next = await api.request<Page>('/history/path', {
        method: 'POST',
        cache: 'no-store',
        body: JSON.stringify(request),
      });
      if (id !== version.current) return;
      if (page && page.zone !== next.zone) throw Error();
      account.current = current.id;
      filterOpen(questions);
      set(
        reset
          ? next
          : { ...next, entries: [...(page?.entries ?? []), ...next.entries] }
      );
    } catch {
      if (id === version.current) {
        close();
        fail(true);
      }
    } finally {
      if (id === version.current) wait(false);
    }
  }
  const all = page?.entries ?? [];
  const needle = query.toLocaleLowerCase('ru').trim();
  const filtered = all.filter(
    (e) =>
      (!kind || e.kind === kind) &&
      [e.excerpt, e.observation, e.personal?.topic, names[e.kind]].some((s) =>
        s?.toLocaleLowerCase('ru').includes(needle)
      )
  );
  const groups = compare ? repeatedImages(filtered) : [];
  const visible = topic
    ? groups.find(([label]) => label === topic)?.[1] ?? []
    : filtered;
  const days = groupByDay(visible);
  return (
    <main className={css.path}>
      <nav>
        <Link href="/history">‹ История</Link>
        {(page || busy) && (
          <button onClick={close}>{page ? 'Скрыть записи' : 'Отменить'}</button>
        )}
      </nav>
      <header>
        <small>✦　MIRASTROS　✦</small>
        <h1>Мой путь</h1>
        {page ? (
          <p>
            Показано {visible.length} из {all.length} · {page.zone}
          </p>
        ) : (
          <p>
            Вернитесь к своим вопросам и посмотрите, что изменилось со временем.
          </p>
        )}
      </header>
      {!page ? (
        <section className={css.panel}>
          <h2>Личная хронология</h2>
          <p>
            Показать личные записи, сны, расклады, наблюдения и расчёты из семи
            разделов? Загрузим до 40 последних записей. Чтобы увидеть более
            ранние, нажмите «Показать ещё».
          </p>
          <p>
            Без отправки в ИИ. Сравнение образов включается отдельно. При
            закрытии ленты сохранённые записи остаются в истории.
          </p>
          <button disabled={busy} onClick={() => load()}>
            {busy ? 'Открываем…' : 'Показать мои записи'}
          </button>
          {failure && (
            <p role="alert">
              Не удалось открыть хронологию. Проверьте вход в аккаунт и
              попробуйте снова.{' '}
              <Link href="/auth/login?redirect=/history/path">Войти</Link>
            </p>
          )}
        </section>
      ) : (
        <>
          <section className={css.panel}>
            <div className={css.actions}>
              <button disabled={busy} onClick={() => edit('new')}>
                ＋ Запись
              </button>
              <button
                disabled={busy}
                aria-pressed={openOnly}
                onClick={() => {
                  notify('');
                  void load(true, !openOnly);
                }}
              >
                {openOnly ? 'Вся хронология' : 'Открытые вопросы'}
              </button>
            </div>
            <Month
              key={version.current}
              today={page.today}
              account={account.current}
            />
            {notice && <p role="status">{notice}</p>}
            {editor && (
              <NoteEditor
                account={account.current}
                today={page.today}
                entry={editor === 'new' ? undefined : editor}
                cancel={() => edit(undefined)}
                saved={(msg) => {
                  edit(undefined);
                  notify(msg);
                  void load(true, openOnly && editor !== 'new');
                }}
              />
            )}
            <div className={css.tools}>
              <input
                type="search"
                value={query}
                aria-label="Поиск по отрывкам"
                placeholder="Поиск по отрывкам"
                onChange={(e) => {
                  search(e.target.value);
                  choose('');
                }}
              />
              {!openOnly && (
                <select
                  aria-label="Раздел"
                  value={kind}
                  onChange={(e) => {
                    select(e.target.value);
                    choose('');
                  }}
                >
                  <option value="">Все разделы</option>
                  {Object.entries(names).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <p>
              Поиск по темам и текстам загруженных записей.{' '}
              {openOnly
                ? 'Здесь только нерешённые личные вопросы.'
                : 'Для консультаций доступны отрывки до 240 символов.'}
            </p>
            {!openOnly && (
              <button
                aria-expanded={compare}
                onClick={() => {
                  toggle(!compare);
                  choose('');
                }}
              >
                {compare
                  ? 'Скрыть совпадения'
                  : 'Найти общие образы в снах и Таро'}
              </button>
            )}
            {compare && (
              <div>
                <p>
                  Слова из ваших записей сравниваются на устройстве. Совпадения
                  не меняют результаты.
                </p>
                {!groups.length && (
                  <p>Повторяющихся образов в выборке пока нет.</p>
                )}
                {groups.map(([label, items]) => (
                  <button
                    key={label}
                    aria-pressed={topic === label}
                    onClick={() => choose(topic === label ? '' : label)}
                  >
                    {label} · {items.length}
                  </button>
                ))}
              </div>
            )}
          </section>
          {!days.length && (
            <p role="status">
              {all.length
                ? 'Нет совпадений в загруженных записях.'
                : openOnly
                ? 'Открытых вопросов пока нет.'
                : 'Здесь появятся первые сохранённые записи.'}
            </p>
          )}
          {days.map(([day, entries]) => (
            <section className={css.day} key={day}>
              <h2>{format.format(new Date(day + 'T12:00Z'))}</h2>
              {entries.map((e) =>
                e.personal ? (
                  <article className={css.event} key={e.kind + e.key}>
                    <div>
                      <strong>{e.personal.topic}</strong>
                      <p>
                        <em>
                          {e.kind === 'question'
                            ? e.personal.resolved
                              ? 'Вопрос решён'
                              : 'Открытый вопрос'
                            : 'Событие'}
                        </em>
                      </p>
                      <p>{e.excerpt}</p>
                      {e.observation && (
                        <p>
                          <em>Что изменилось</em> · {e.observation}
                        </p>
                      )}
                      <LinkedSources items={e.personal.links ?? []} />
                      <button disabled={busy} onClick={() => edit(e)}>
                        {e.kind === 'question' && !e.personal.resolved
                          ? 'Вернуться к вопросу'
                          : 'Изменить'}
                      </button>
                    </div>
                  </article>
                ) : (
                  <Link
                    className={css.event}
                    key={e.kind + e.key}
                    href={href(e)}
                    prefetch={false}
                  >
                    <time dateTime={e.time}>{e.time.slice(11, 16)}</time>
                    <div>
                      <strong>{names[e.kind]}</strong>
                      {e.excerpt && <p>{e.excerpt}</p>}
                      {e.observation && (
                        <p>
                          <em>Моё наблюдение</em> · {e.observation}
                        </p>
                      )}
                    </div>
                    <span>›</span>
                  </Link>
                )
              )}
            </section>
          ))}
          {page.before && (
            <button disabled={busy} onClick={() => load()}>
              {busy ? 'Загружаем…' : 'Показать ещё'}
            </button>
          )}
        </>
      )}
    </main>
  );
}
