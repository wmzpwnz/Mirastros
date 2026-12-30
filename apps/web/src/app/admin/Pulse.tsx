'use client';
import { useEffect, useState } from 'react';
import { api } from '../../services/api';
type Expense = {
  amount: string | null;
  currency: string | null;
  priced: number;
  calls: number;
};
type Props = {
  active: number;
  registrations: number;
  funnel?: { saved: number; paid: number };
  services: Record<string, number>;
  orders: { amount: string; currency: string }[];
  performance?: { requests: number; errors: number; ms: number };
  pulse?: {
    today: number;
    new_today: number;
    onboarded: number;
    repeats: number;
    changes: number;
  };
};
export function Pulse({ data: d }: { data: Props }) {
  const [rows, set] = useState<Expense[]>();
  useEffect(() => {
    let active = true;
    api
      .request<Expense[]>('/admin/ai/expenses')
      .then((v) => {
        if (active) set(v);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const p = d.pulse,
    t = d.performance;
  if (!p) return null;
  const top = Object.entries(d.services)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const costs = new Map<string, number>();
  const complete =
    rows?.length &&
    rows.every((r) => r.priced === r.calls && r.amount !== null && r.currency);
  if (complete)
    for (const r of rows!)
      costs.set(r.currency!, Number(r.amount) + (costs.get(r.currency!) || 0));
  const total = d.orders
    .filter((o) => costs.has(o.currency))
    .map(
      (o) =>
        (Number(o.amount) - costs.get(o.currency)!).toFixed(2) +
        ' ' +
        o.currency
    );
  const items = [
    ['Активны сегодня', p.today],
    ['Регистрации сегодня', p.new_today],
    ['Завершили знакомство', p.onboarded + ' / ' + d.registrations],
    ['Повторные расклады', p.repeats],
    ['Смены раздела', p.changes],
    ['Лидеры', top.map(([k, n]) => k + ' ' + n).join(' · ') || '—'],
    [
      'ИИ на активного',
      d.active && complete
        ? [...costs]
            .map(([k, n]) => (n / d.active).toFixed(4) + ' ' + k)
            .join(' · ')
        : '—',
    ],
    ['Ошибки API', t?.requests ? t.errors + ' / ' + t.requests : '—'],
    ['Ответ API', t?.requests ? Math.round(t.ms / t.requests) + ' мс' : '—'],
    [
      'Оплатили после результата',
      d.funnel?.saved
        ? ((100 * d.funnel.paid) / d.funnel.saved).toFixed(1) + '%'
        : '—',
    ],
    ['Заказы за вычетом ИИ', total.join(' · ') || '—'],
  ];
  return (
    <>
      <section
        aria-label="Обзор платформы"
        style={{
          display: 'grid',
          gap: 8,
          gridTemplateColumns: 'repeat(auto-fit,minmax(min(140px,100%),1fr))',
        }}
      >
        {items.map(([label, value]) => (
          <article
            key={label}
            style={{
              padding: 10,
              border: '1px solid #dcb98755',
              borderRadius: 12,
              background: '#191827',
            }}
          >
            <small>{label}</small>
            <strong style={{ display: 'block', color: '#f3d9aa' }}>
              {value}
            </strong>
          </article>
        ))}
      </section>
      <details>
        <summary>Как читать показатели</summary>Активность по шести разделам с
        сохранёнными результатами. Смена — два разных раздела за 30 минут.
        Повтор — каждый расклад после первого за период. Время и ошибки запросов
        разделов считаются с запуска процесса. Стоимость ИИ оценочная, только
        при полной тарификации. Из суммы заказов вычтен только ИИ в той же
        валюте. Для чистой прибыли нужны все расходы и возвраты.
      </details>
    </>
  );
}
