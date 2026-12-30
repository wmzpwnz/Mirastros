'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { api } from '../../services/api';
import {
  observationThemes,
  type ObservationRow,
} from '../../../../../packages/shared-core/src/observationThemes';
import css from './Memory.module.css';

const titles: Record<string, string> = {
  tarot: 'Таро',
  dreams: 'Сны',
  iching: 'Ицзин',
  numerology: 'Нумерология',
  synastry: 'Синастрия',
  lenormand: 'Ленорман',
};
type Report = { rows: ObservationRow[]; truncated: boolean };

export function ThemeReview() {
  const [report, set] = useState<Report>(),
    [busy, wait] = useState(false),
    [error, tell] = useState('');
  const groups = observationThemes(report?.rows ?? []);
  async function review() {
    tell('');
    wait(true);
    try {
      set(
        await api.request<Report>('/observations/month', {
          method: 'POST',
          cache: 'no-store',
          body: JSON.stringify({ consent: true }),
        })
      );
    } catch {
      tell('Не удалось собрать наблюдения. Попробуйте ещё раз.');
    } finally {
      wait(false);
    }
  }
  async function cancel(id: string) {
    tell('');
    wait(true);
    try {
      await api.request('/observations/reminders/' + id, { method: 'DELETE' });
      set(
        (old) =>
          old && {
            ...old,
            rows: old.rows.map((r) =>
              r.id === id ? { ...r, remind: false } : r
            ),
          }
      );
    } catch {
      tell('Не удалось отключить напоминание.');
    } finally {
      wait(false);
    }
  }
  return (
    <section className={css.memory} aria-label="Темы месяца">
      <h2>Темы за 30 дней</h2>
      {!report ? (
        <>
          <p>
            Дайте одну тему наблюдениям в разных разделах, например «Переезд».
            По вашему запросу Мирастрос покажет их рядом за последние 30 дней.
            Сравнение действует до закрытия сводки. Тексты остаются внутри
            сервиса.
          </p>
          <button disabled={busy} onClick={review}>
            {busy ? 'Собираем записи…' : 'Сопоставить мои наблюдения'}
          </button>
        </>
      ) : (
        <>
          <div className={css.bar}>
            <strong>Записей · {report.rows.length}</strong>
            <strong>Общих тем · {groups.filter((g) => g.sections > 1).length}</strong>
            <button
              disabled={busy}
              onClick={() => {
                set(undefined);
                tell('');
              }}
            >
              Закрыть сводку
            </button>
          </div>
          {report.truncated && <p>Показаны 300 последних наблюдений.</p>}
          {!groups.length && (
            <p>
              Пока нет наблюдений за этот период. Откройте{' '}
              <Link href="/history">сохранённый результат</Link> и добавьте
              наблюдение с темой.
            </p>
          )}
          {groups.map((g) => (
            <details key={g.notes[0].id}>
              <summary>
                {g.title} · записей {g.notes.length}
              </summary>
              <div className={css.pair}>
                {g.notes.map((row) => (
                  <article key={row.id}>
                    <strong>
                      {titles[row.origin.split('/')[0]]} ·{' '}
                      {new Date(row.at).toLocaleDateString('ru-RU')}
                    </strong>
                    <p>{row.text}</p>
                    <div className={css.bar}>
                      <Link
                        prefetch={false}
                        href={'/history/' + row.origin + '#notes'}
                      >
                        Открыть запись →
                      </Link>
                      {row.remind && (
                        <button disabled={busy} onClick={() => cancel(row.id)}>
                          Отключить напоминание
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
              {g.notes.length > 1 && (
                <p>
                  Что изменилось между первой и последней записью? Какой шаг вы
                  сделали сами?
                </p>
              )}
            </details>
          ))}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
