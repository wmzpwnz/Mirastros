'use client';
import { useState } from 'react';
import Link from 'next/link';
import { api } from '../../services/api';
import type { NatalChart } from '../../types';
import { normalizeCalculatedAspects } from './NatalChartWheel';
import styles from '../../app/services/natal/natal.module.css';

const angles = {
  conjunction: 0,
  opposition: 180,
  trine: 120,
  square: 90,
  sextile: 60,
};
type Saved = { id: string; date: string };
export function PlanetLinks({
  chart,
  planet,
  names,
  labels,
  onSelect,
}: {
  chart: NatalChart;
  planet: string;
  names: Record<string, { name: string }>;
  labels: Record<string, string>;
  onSelect: (key: string) => void;
}) {
  const [saved, setSaved] = useState<Saved[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const links = normalizeCalculatedAspects(chart.aspects).filter(
    (a) =>
      [a.planet1, a.planet2].includes(planet) &&
      chart.planets[a.planet1] &&
      chart.planets[a.planet2]
  );
  const title =
    planet === 'venus'
      ? 'Мы в отношениях'
      : planet === 'mercury'
      ? 'Важный разговор'
      : null;
  async function lookup() {
    setBusy(true);
    setError(false);
    try {
      setSaved(
        await api.request<Saved[]>('/tarot/rituals/natal-links', {
          method: 'POST',
          cache: 'no-store',
          body: JSON.stringify({
            planet,
            calculated_at: chart.calculatedAt,
            consent: true,
          }),
        })
      );
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={styles.planetLinks}>
      {!saved && (
        <>
          {chart.planets[planet]?.house > 0 && (
            <p>
              Дом {chart.planets[planet].house} · золотом отмечено начало дома,
              на сфере виден весь сектор.
            </p>
          )}
          {links.length ? (
            <>
              <p>
                Выберите вторую планету, чтобы увидеть её связи. Орбис
                показывает отклонение от точного угла.
              </p>
              {links.map((a) => {
                const other = a.planet1 === planet ? a.planet2 : a.planet1;
                return (
                  <button key={other + a.type} onClick={() => onSelect(other)}>
                    <strong>{names[other]?.name || other} →</strong>{' '}
                    {labels[a.type]} {angles[a.type]}° · орбис{' '}
                    {a.orb.toFixed(2)}°
                  </button>
                );
              })}
            </>
          ) : (
            <p>Для этой планеты в пределах допуска связей нет.</p>
          )}
        </>
      )}
      {title && (
        <section aria-label="Связь с Таро">
          <p>
            {saved
              ? names[planet].name + ' · Расклады с этой версией карты'
              : 'Можно найти ваши расклады «' +
                title +
                '», в которых вопрос для размышления связан с этой планетой.'}
          </p>
          {!saved ? (
            <button disabled={busy} onClick={lookup}>
              {busy ? 'Ищем…' : 'Сопоставить с моими раскладами'}
            </button>
          ) : (
            <>
              {saved.length ? (
                saved.map((s) => (
                  <Link
                    prefetch={false}
                    key={s.id}
                    href={'/services/tarot?reading=' + encodeURIComponent(s.id)}
                  >
                    {title} · {new Date(s.date).toLocaleDateString('ru-RU')} →
                  </Link>
                ))
              ) : (
                <p>Связанных раскладов пока нет.</p>
              )}
              <button onClick={() => setSaved(undefined)}>
                Скрыть расклады
              </button>
            </>
          )}
          {error && (
            <p role="alert">Не удалось загрузить связи. Попробуйте ещё раз.</p>
          )}
        </section>
      )}
    </div>
  );
}
