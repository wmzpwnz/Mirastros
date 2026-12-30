'use client';
import {Pulse} from './Pulse';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '../../services/api';
import css from '../../components/live/Memory.module.css';

type Overview = {
  registrations: number;
  active: number;
  funnel?: { saved: number; ordered: number; paid: number };
  tiers: Record<string, number>;
  services: Record<string, number>;
  retention: Record<string, { eligible: number; returned: number }>;
  orders: { currency: string; amount: string; count: number }[];
  usage: { calls: number; input: number | null; output: number | null };
  model: string;
  vectors: boolean;
  llm: boolean;
  free_mb: number;
  server_errors: number;
};
type Account = {
  id: string;
  email: string;
  subscription_tier: string;
  subscription_expires?: string;
};
const names: Record<string, string> = {
  dreams: 'Сны',
  iching: 'Ицзин',
  tarot: 'Таро',
  lenormand: 'Ленорман',
  numerology: 'Нумерология',
  synastry: 'Синастрия',
};
export default function Control() {
  const [overview, set] = useState<Overview>();
  const [users, list] = useState<Account[]>([]);
  const [skip, page] = useState(0);
  const [message, tell] = useState('');
  const [busy, working] = useState(false);
  const [revision, reload] = useState(0);
  useEffect(() => {
    let live = true;
    api
      .request<Overview>('/admin/overview')
      .then((v) => {
        if (live) set(v);
      })
      .catch(() => {
        if (live) {
          set(undefined);
          list([]);
          tell('Нет доступа к панели или сервер недоступен.');
        }
      });
    function clear(e: StorageEvent) {
      if (!e.key || ['accessToken', 'token'].includes(e.key))
        window.location.reload();
    }
    window.addEventListener('storage', clear);
    return () => {
      live = false;
      window.removeEventListener('storage', clear);
    };
  }, [revision]);
  async function accounts(offset: number) {
    working(true);
    tell('');
    try {
      const rows = await api.request<Account[]>(
        '/admin/users?limit=10&skip=' + offset
      );
      list(rows);
      page(offset);
      if (!rows.length) tell('Больше пользователей нет.');
    } catch {
      list([]);
      tell('Список недоступен.');
    } finally {
      working(false);
    }
  }
  async function update(user: Account, tier: string) {
    if (
      tier === user.subscription_tier ||
      !window.confirm(
        'Изменить тариф ' +
          user.email +
          ' на ' +
          tier +
          '? Текущий срок действия сохранится.'
      )
    )
      return;
    working(true);
    tell('');
    try {
      const saved = await api.request<Account>('/admin/users/' + user.id, {
        method: 'PUT',
        body: JSON.stringify({ subscription_tier: tier }),
      });
      list((old) => old.map((u) => (u.id === saved.id ? saved : u)));
      reload((r) => r + 1);
      tell('Тариф обновлён.');
    } catch {
      tell('Не удалось подтвердить изменение. Обновите список.');
    } finally {
      working(false);
    }
  }
  return (
    <main className={css.memory} style={{ maxWidth: 960 }}>
      <div className={css.bar}>
        <Link href="/dashboard">← Мирастрос</Link>
        <Link href="/admin/library">Библиотека →</Link>
        <Link href="/admin/ai">Голос и расходы ИИ →</Link>
      </div>
      <h2>Панель управления</h2>
      <p role="status">{message || (!overview ? 'Загружаем сводку…' : '')}</p>
      {overview && (
        <>
          <p>За последние 30 дней · UTC</p>
          <Pulse data={overview}/>
          <div className={css.pair}>
            <article>
              Регистрации<h2>{overview.registrations}</h2>
            </article>
            <article>
              Сохранили результат<h2>{overview.active}</h2>
            </article>
            {Object.entries(overview.retention).map(([label, v]) => (
              <article key={label}>
                Возврат {label}
                <h2>
                  {v.eligible
                    ? Math.round((v.returned / v.eligible) * 100) + '%'
                    : '—'}
                </h2>
                {v.returned} из {v.eligible}
              </article>
            ))}
          </div>
          <details>
            <summary>Как считаем возвращаемость?</summary>Среди новых аккаунтов
            с полным днём наблюдения считаем тех, кто сохранил результат в одном
            из шести разделов ровно на первый, седьмой или тридцатый день после
            регистрации.
          </details>
          {overview.funnel && (
            <details>
              <summary>От регистрации до оплаты</summary>
              <ol>
                <li>Новые аккаунты · {overview.registrations}</li>
                <li>Сохранили результат · {overview.funnel.saved}</li>
                <li>Затем оформили заказ · {overview.funnel.ordered}</li>
                <li>Оплатили такой заказ · {overview.funnel.paid}</li>
              </ol>
              <p>
                Каждый аккаунт учитывается один раз на каждом этапе. Учитываем
                шесть разделов истории и текущий статус заказа.
              </p>
            </details>
          )}
          <h3>Сохранённые результаты</h3>
          <div className={css.pair}>
            {Object.entries(overview.services).map(([k, n]) => (
              <article key={k}>
                {names[k]} · <strong>{n}</strong>
              </article>
            ))}
          </div>
          <details>
            <summary>Заказы и использование ИИ</summary>
            <p>
              Заказы, созданные за период и сейчас имеющие статус оплаты или
              исполнения
            </p>
            {overview.orders.length
              ? overview.orders.map((o) => (
                  <p key={o.currency}>
                    {o.count} · {o.amount} {o.currency}
                  </p>
                ))
              : 'Оплаченных заказов нет'}
            <p>
              {overview.model} · зарегистрированных ответов {overview.usage.calls}.
              Известные токены · вход{' '}
              {overview.usage.input ?? '—'}, выход{' '}
              {overview.usage.output ?? '—'}.
            </p>
          </details>
          <details>
            <summary>Состояние сервера</summary>
            <p>
              Ошибки API 5xx с запуска этого процесса · {overview.server_errors}
            </p>
            <p>
              PostgreSQL отвечает · свободно{' '}
              {(overview.free_mb / 1024).toFixed(1)} ГиБ
            </p>
            <p>
              Ключ ИИ {overview.llm ? 'задан' : 'отсутствует'} · модель поиска{' '}
              {overview.vectors ? 'загружена' : 'отключена'}
            </p>
          </details>
          <h3>Все аккаунты по тарифам</h3>
          <p>
            {Object.entries(overview.tiers)
              .map(([k, n]) => k + ' · ' + n)
              .join(' / ')}
          </p>
          <div className={css.bar}>
            <button disabled={busy} onClick={() => accounts(0)}>
              Открыть список
            </button>
            {skip > 0 && (
              <button disabled={busy} onClick={() => accounts(skip - 10)}>
                Назад
              </button>
            )}
            {users.length === 10 && (
              <button disabled={busy} onClick={() => accounts(skip + 10)}>
                Далее
              </button>
            )}
          </div>
          {users.map((user) => (
            <div key={user.id} className={css.editor}>
              <label>
                {user.email} ·{' '}
                {user.subscription_expires?.slice(0, 10) || 'срок не указан'}
                <select
                  disabled={busy}
                  value={user.subscription_tier}
                  onChange={(e) => update(user, e.target.value)}
                >
                  {['freemium', 'premium', 'platinum'].map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ))}
        </>
      )}
    </main>
  );
}
