'use client';
import { useEffect, useRef, useMemo, useState } from 'react';
import {
  NatalChartWheel,
  PLANET_GLYPHS,
  toAbsoluteLongitude,
  normalizeCalculatedAspects,
} from './NatalChartWheel';
import type { NatalChart } from '../../types';
import type { mount } from '../../../../../packages/mirastros-3d/scenes/natal/sphere';
import styles from '../../app/services/natal/natal.module.css';

export function NatalSky({
  chart,
  selected,
  onSelect,
  names,
}: {
  chart: NatalChart;
  selected?: string;
  onSelect: (key: string) => void;
  names: Record<string, { name: string }>;
}) {
  const [active, setActive] = useState(false);
  const [error, setError] = useState(false);
  const [ready, setReady] = useState(false);
  const ref = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof mount>>();
  const callbacks = useRef({ selected, onSelect });
  const data = useMemo(
    () => ({
      asc: toAbsoluteLongitude(
        chart.ascendant ?? chart.houses.find((h) => h.number === 1) ?? chart.houses[0] ?? {}
      ),
      planets: Object.entries(chart.planets)
        .filter(([, p]) => p?.sign && Number.isFinite(p.degree))
        .map(([key, p]) => ({
          key: key.toLowerCase(),
          longitude: toAbsoluteLongitude(p),
          house: p.house,
          glyph: PLANET_GLYPHS[key.toLowerCase()] || '✧',
        })),
      houses: Array.from({ length: 12 }, (_, i) => {
        const cusp = chart.houses.find((h) => h.number === i + 1);
        return cusp?.sign && Number.isFinite(cusp.degree)
          ? toAbsoluteLongitude(cusp)
          : NaN;
      }),
      aspects: normalizeCalculatedAspects(chart.aspects),
    }),
    [chart]
  );
  useEffect(() => {
    callbacks.current = { selected, onSelect };
    scene.current?.focus(selected);
  }, [selected, onSelect]);
  useEffect(() => {
    if (!active) return;
    let live = true;
    const fail = () => {
      if (live) {
        setError(true);
        setActive(false);
        setReady(false);
      }
    };
    if (
      !window.WebGL2RenderingContext ||
      !window.ResizeObserver ||
      !window.IntersectionObserver
    ) {
      fail();
      return;
    }
    import('../../../../../packages/mirastros-3d/scenes/natal/sphere')
      .then(({ mount }) => {
        if (!live || !ref.current) return;
        scene.current = mount(
          ref.current,
          data,
          (k) => callbacks.current.onSelect(k),
          fail
        );
        scene.current.focus(callbacks.current.selected);
        setReady(true);
      })
      .catch(fail);
    return () => {
      live = false;
      scene.current?.dispose();
      scene.current = undefined;
    };
  }, [active, data]);
  return (
    <>
      <div className={styles.panelHead}>
        <span>{active ? 'НЕБЕСНАЯ СФЕРА' : 'КОЛЕСО РОЖДЕНИЯ'}</span>
        <div className={styles.mode}>
          <button
            aria-pressed={!active}
            onClick={() => {
              setActive(false);
              setReady(false);
            }}
          >
            2D · Градусы
          </button>
          <button
            aria-pressed={active}
            onClick={() => {
              setError(false);
              setActive(true);
            }}
          >
            3D · Сфера
          </button>
        </div>
      </div>
      <div className={styles.wheelWrap}>
        <div className={styles.wheelGlow} />
        {!ready && (
          <NatalChartWheel
            chart={chart}
            variant="full"
            className={styles.wheel}
            selectedPlanet={selected}
            onSelectPlanet={onSelect}
          />
        )}
        {active && (
          <canvas
            className={styles.sky}
            ref={ref}
            aria-label="Схема долгот. Вращайте пальцем или используйте кнопки под сферой."
          />
        )}
      </div>
      {ready ? (
        <div className={styles.controls}>
          <select
            aria-label="Выбрать планету"
            value={selected || ''}
            onChange={(e) => onSelect(e.target.value || selected!)}
          >
            <option value="">Все связи</option>
            {data.planets.map((p) => (
              <option value={p.key} key={p.key}>
                {names[p.key]?.name || p.key}
              </option>
            ))}
          </select>
          {(
            [
              ['left', '↶', 'Повернуть влево'],
              ['right', '↷', 'Повернуть вправо'],
              ['tilt', '◓', 'Изменить наклон'],
              ['zoom', '±', 'Изменить масштаб'],
              ['reset', '⌖', 'Вернуть исходный вид'],
            ] as const
          ).map(([id, glyph, label]) => (
            <button
              key={id}
              title={label}
              aria-label={label}
              onClick={() => scene.current?.control(id)}
            >
              {glyph}
            </button>
          ))}
        </div>
      ) : (
        <div className={styles.wheelLegend} role="status">
          {error ? (
            '3D недоступно. Карта открыта в 2D.'
          ) : active ? (
            'Подготавливаем сферу…'
          ) : (
            <>
              <span>
                <i className={styles.legendBlue} /> Планеты
              </span>
              <span>
                <i className={styles.legendGold} /> Дома и знаки
              </span>
              <span>
                <i className={styles.legendRose} /> Аспекты
              </span>
            </>
          )}
        </div>
      )}
      {ready && (
        <p className={styles.skyNote}>
          Глубина условна. Точные положения — в 2D.
        </p>
      )}
    </>
  );
}
