'use client';
import { useState } from 'react';
import Link from 'next/link';
import { api } from '../../services/api';
import styles from './MatrixAtlas.module.css';
type Result = { id: string; life_path: number };
export function MatrixContext({
  date,
  lifePath,
}: {
  date: string;
  lifePath?: number;
}) {
  const [result, set] = useState<Result | null>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState(false);
  async function compare() {
    wait(true);
    fail(false);
    try {
      set(
        await api.request<Result | null>('/destiny-matrix/atlas/numerology', {
          method: 'POST',
          cache: 'no-store',
          body: JSON.stringify({ birth_date: date, consent: true }),
        })
      );
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  return (
    <section className={styles.match}>
      <div className={styles.caption}>Нумерология · общая дата</div>
      <p>
        Проверить, есть ли в вашей истории расчёт на{' '}
        {date.split('-').reverse().join('.')}? Сравним только дату и число пути.
        Значения матрицы останутся прежними.
      </p>
      {result === undefined ? (
        <button disabled={busy} onClick={compare}>
          {busy ? 'Ищем…' : 'Сопоставить с нумерологией'}
        </button>
      ) : (
        <>
          {result ? (
            <>
              <p>
                В сохранённой записи число пути — {result.life_path}.{' '}
                {lifePath !== undefined && result.life_path !== lifePath
                  ? 'Значение отличается от текущего расчёта. Проверьте методику записи.'
                  : 'Вспомните, какая тема была важна для вас в тот момент. Что изменилось сейчас?'}
              </p>
              <Link
                prefetch={false}
                href={'/history/numerology/' + encodeURIComponent(result.id)}
              >
                Открыть расчёт →
              </Link>
            </>
          ) : (
            <p>
              Записи на эту дату нет.{' '}
              <Link href="/services/numerology">Открыть нумерологию →</Link>
            </p>
          )}
          <button onClick={() => set(undefined)}>Скрыть сравнение</button>
        </>
      )}
      {error && (
        <p role="alert">Не удалось открыть историю. Попробуйте ещё раз.</p>
      )}
    </section>
  );
}
