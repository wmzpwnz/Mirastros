'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '../../services/api';
import css from './ReadingDesk.module.css';
type Note = {
  id: string;
  theme: string;
  text: string;
  at: string;
  remind: boolean;
};
export function Revisit() {
  const [due, set] = useState<{ id?: string }>({});
  useEffect(() => {
    let active = true;
    api
      .request<{ id?: string }>('/observations/due', { cache: 'no-store' })
      .then((v) => {
        if (active && v?.id) set(v);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return due.id ? (
    <Link href={'/history/tarot/' + encodeURIComponent(due.id) + '#notes'}>
      ✧ Что изменилось за три недели? →
    </Link>
  ) : null;
}
export function Observations({ kind, id }: { kind: string; id: string }) {
  const path =
    '/observations/' + encodeURIComponent(kind) + '/' + encodeURIComponent(id);
  const [notes, set] = useState<Note[]>([]),
    [text, edit] = useState(''),
    [theme, choose] = useState(''),
    [remind, mark] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [attempt, reload] = useState(0);
  useEffect(() => {
    let live = true;
    api
      .request<Note[]>(path, { cache: 'no-store' })
      .then((v) => {
        if (live) set(v);
      })
      .catch(() => {
        if (live) fail('Не удалось открыть заметки.');
      });
    return () => {
      live = false;
    };
  }, [path, attempt]);
  async function change(target?: string) {
    if (target && !window.confirm('Удалить это наблюдение из дневника?'))
      return;
    wait(true);
    fail('');
    try {
      await api.request(
        target ? path + '/' + target : path,
        target
          ? { method: 'DELETE' }
          : { method: 'POST', body: JSON.stringify({ text, theme, remind }) }
      );
      if (!target) {
        edit('');
        mark(false);
      }
      reload((v) => v + 1);
    } catch {
      fail('Изменения не сохранены. Попробуйте ещё раз.');
    } finally {
      wait(false);
    }
  }
  return (
    <section id="notes" data-actions className={css.card}>
      <h2>Что изменилось?</h2>
      {notes.map((n) => (
        <article key={n.id}>
          <small>
            {new Date(n.at).toLocaleDateString('ru-RU')} · {n.theme}
          </small>
          <p style={{ overflowWrap: 'anywhere' }}>{n.text}</p>
          {n.remind && <small>Напоминание на главной через 21 день</small>}
          <button disabled={busy} onClick={() => change(n.id)}>
            Удалить наблюдение
          </button>
        </article>
      ))}
      <label>
        Тема
        <input
          maxLength={60}
          value={theme}
          onChange={(e) => choose(e.target.value)}
          placeholder="Например, работа"
        />
      </label>
      <label>
        Запись в личный дневник
        <textarea
          maxLength={2000}
          value={text}
          onChange={(e) => edit(e.target.value)}
        />
      </label>
      {kind === 'tarot' && (
        <label className={css.opt}>
          <input
            type="checkbox"
            checked={remind}
            onChange={(e) => mark(e.target.checked)}
          />
          Напомнить об этом раскладе на главной через 21 день
        </label>
      )}
      <small>
        Новая запись заменит предыдущее напоминание. При удалении результата его
        наблюдения тоже удалятся.
      </small>
      <button disabled={busy || !text.trim()} onClick={() => change()}>
        Сохранить наблюдение
      </button>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
