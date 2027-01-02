import React, { useState } from 'react';
import type { components } from '@mirastros-universal/shared-core/api.generated';
import { api } from '../../../services/api';
import css from './path.module.css';

type Review = components['schemas']['MonthReview'];
export default function Month({
  account,
  today,
}: {
  account: string;
  today: string;
}) {
  const [month, select] = useState(today?.slice(0, 7) ?? '');
  const [result, set] = useState<Review>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState(false);
  async function show() {
    wait(true);
    fail(false);
    set(undefined);
    try {
      const body: components['schemas']['MonthRequest'] = {
        account,
        consent: true,
        month,
      };
      set(
        await api.request<Review>('/history/path/month', {
          method: 'POST',
          cache: 'no-store',
          body: JSON.stringify(body),
        })
      );
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  return (
    <details className={css.sources}>
      <summary>Итоги месяца</summary>
      <p>
        Все личные записи по дате события или вопроса. Статус вопросов на
        сегодня.
      </p>
      <input
        aria-label="Месяц"
        type="month"
        value={month}
        disabled={busy}
        onChange={(e) => {
          select(e.target.value);
          set(undefined);
          fail(false);
        }}
      />
      <button disabled={busy || !month} onClick={show}>
        {busy ? 'Собираем…' : 'Показать итоги'}
      </button>
      {error && (
        <p role="alert">
          Не удалось загрузить итоги. Проверьте месяц и повторите попытку.
        </p>
      )}
      {result && (
        <div role="status">
          {result.events + result.questions === 0 ? (
            <p>Личных записей за этот месяц пока нет.</p>
          ) : (
            <>
              <p>
                События · {result.events}　Вопросы · {result.questions}
              </p>
              <p>
                Решено · {result.resolved}　Остаётся открытыми ·{' '}
                {result.questions - result.resolved}
              </p>
              <p>Записи со связями · {result.linked}</p>
              {!!result.topics.length && (
                <p>Повторяющиеся темы · {result.topics.join(', ')}</p>
              )}
            </>
          )}
        </div>
      )}
    </details>
  );
}
