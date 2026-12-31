'use client';
import React, { useEffect, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import type { NatalChart } from '../../types';
import css from './NatalReport.module.css';

type Position = {
  sign: string;
  degree: number;
  house?: number;
  retrograde?: boolean;
};
type Labels = {
  chart: NatalChart;
  names: Record<string, { name: string }>;
  aspects: Record<string, string>;
  sign: (s?: string) => string;
  system?: string;
};

function number(value?: number) {
  return typeof value === 'number' && Number.isFinite(value)
    ? value.toFixed(5).replace('.', ',') + '°'
    : '—';
}

function Sheet({
  chart,
  names,
  sign,
  aspects,
  system,
  include,
}: { include: boolean } & Labels) {
  const meta = chart.calculationMetadata;
  const rows: [string, Position | undefined][] = [
    ...Object.entries(chart.planets).map(
      ([k, p]) => [names[k]?.name ?? k, p] as [string, Position]
    ),
    ...Object.entries(chart.lunarNodes ?? {}).map(
      ([k, p]) => [names[k]?.name ?? k, p] as [string, Position]
    ),
    ['ASC', chart.ascendant],
    ['MC', chart.midheaven],
  ];
  const header = (
    <header>
      <span>✧　МИРАСТРОС　 /　НЕБЕСНЫЙ АТЛАС</span>
      <span>{meta?.version || 'Редакция неизвестна'}</span>
    </header>
  );
  return (
    <div className={css.sheet} data-natal-report="">
      <section>
        {header}
        <h1>Натальная карта</h1>
        <p>
          {system ?? 'Система домов неизвестна'} ·{' '}
          {meta?.zodiac === 'Tropical'
            ? 'Тропический зодиак'
            : meta?.zodiac || 'Зодиак не указан'}{' '}
          ·{' '}
          {meta?.perspective === 'Apparent Geocentric'
            ? 'Видимые геоцентрические положения'
            : meta?.perspective || 'Перспектива не указана'}
        </p>
        {include ? (
          <p>
            Момент UTC　{meta?.birth_datetime_utc ?? '—'}　 ·　
            {meta?.birth_timezone ?? '—'}
            <br />
            Широта　{number(meta?.coordinates?.latitude)}　 ·　Долгота　
            {number(meta?.coordinates?.longitude)}
          </p>
        ) : (
          <p>Время рождения, часовой пояс и координаты скрыты.</p>
        )}
        <h2>Планеты, узлы и углы</h2>
        <table>
          <thead>
            <tr>
              <th>Точка</th>
              <th>Знак</th>
              <th>В знаке</th>
              <th>Дом</th>
              <th>Движение</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, p]) => (
              <tr key={name}>
                <th>{name}</th>
                <td>{sign(p?.sign)}</td>
                <td>{number(p?.degree)}</td>
                <td>{p?.house ?? '—'}</td>
                <td>
                  {typeof p?.retrograde === 'boolean'
                    ? p.retrograde
                      ? 'Ретроградное'
                      : 'Прямое'
                    : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <h2>Куспиды домов</h2>
        <div>
          {Array.from({ length: 12 }, (_, i) => {
            const h = chart.houses.find((item) => item.number === i + 1);
            return (
              <p key={i}>
                <b>{i + 1}</b>　{sign(h?.sign)}　{number(h?.degree)}
              </p>
            );
          })}
        </div>
        <p>
          Положения округлены до пяти знаков после запятой. Прочерк означает,
          что показатель не задан или не применяется.
        </p>
      </section>
      <section>
        {header}
        <h1>Аспекты карты</h1>
        <p>
          Орбис показывает отклонение от точного угла. Чем он меньше, тем ближе
          положение к точному аспекту.
        </p>
        {chart.aspects.length ? (
          <table>
            <thead>
              <tr>
                <th>Первая планета</th>
                <th>Аспект</th>
                <th>Вторая планета</th>
                <th>Орбис</th>
              </tr>
            </thead>
            <tbody>
              {chart.aspects.map((a, i) => (
                <tr key={i}>
                  <td>{names[a.planet1]?.name ?? a.planet1}</td>
                  <td>{aspects[a.type] ?? a.type}</td>
                  <td>{names[a.planet2]?.name ?? a.planet2}</td>
                  <td>{number(a.orb)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>В сохранённой карте нет аспектов.</p>
        )}
        <h2>Параметры расчёта</h2>
        <p>
          Движок　{meta?.engine ?? '—'} {meta?.engine_version}　 ·　Эфемериды　
          {meta?.ephemeris ?? '—'} {meta?.ephemeris_version}
          <br />
          База часовых поясов　{meta?.timezone_database_version ?? '—'}　
          ·　Лунный узел　{meta?.lunar_node ?? '—'}
        </p>
        <p>
          Методика и контрольные примеры　
          <a href="/services/natal/methodology">/services/natal/methodology</a>
        </p>
      </section>
    </div>
  );
}

export function NatalReport(props: Labels) {
  const [include, allow] = useState(false),
    [active, print] = useState(false);
  useEffect(() => {
    const clear = () => {
      print(false);
      allow(false);
    };
    window.addEventListener('afterprint', clear);
    window.addEventListener('pagehide', clear);
    return () => {
      window.removeEventListener('afterprint', clear);
      window.removeEventListener('pagehide', clear);
    };
  }, []);
  return (
    <div className={css.actions}>
      <label>
        <input
          type="checkbox"
          checked={include}
          onChange={(e) => allow(e.target.checked)}
        />{' '}
        Включить в печатный отчёт время рождения, часовой пояс и координаты
      </label>
      <button
        type="button"
        onClick={() => {
          flushSync(() => print(true));
          window.print();
        }}
      >
        Печать или сохранение в PDF
      </button>
      {active &&
        createPortal(<Sheet {...props} include={include} />, document.body)}
    </div>
  );
}
