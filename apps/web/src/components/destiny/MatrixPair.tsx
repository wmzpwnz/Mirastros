import { useEffect, useRef, useState } from 'react';
import { pairReport } from '../../../../../packages/shared-core/src/matrixPair';
import {
  anchors,
  plotted,
  type Node,
} from '../../../../../packages/mirastros-3d/scenes/matrix/geometry';
import { energies } from './matrixReading';
import css from './MatrixPair.module.css';

type Point = Node & { label: string; value: number; formula: string };
const prompts: Record<string, string> = {
  core: 'Вспомните трудный день. Что помогло каждому из вас и какая поддержка оказалась бы кстати?',
  left: 'Когда вы начинаете новое дело вдвоём, кто предлагает первый шаг? Хотели бы вы поменяться ролями?',
  top: 'Как каждый из вас понимает, что настало время действовать?',
  right:
    'Чему вы научились в разные годы и что из этого опыта хотели бы передать друг другу?',
  bottom:
    'Какой из трёх исходных образов вы узнали в недавнем совместном решении?',
  nw: 'Что вам легче начинать вместе, а с чем удобнее справляться по отдельности?',
  ne: 'Какой навык другого человека вам хотелось бы освоить? С чего можно начать?',
  se: 'Как вы понимаете, что пора завершить дело? Назовите по одному признаку.',
  sw: 'Что из завершённого проекта вы взяли бы с собой в следующий?',
  family:
    'Какую традицию из дома каждый хотел бы сохранить и какую создать вместе?',
  combined:
    'Где ваши личные желания расходятся с семейными ожиданиями? Что можно обсудить вдвоём?',
  sky: 'Назовите по одной ценности, которой вы не готовы поступиться. Как они уживаются?',
  earth: 'Как распределить повседневные дела, чтобы вклад каждого был заметен?',
  personal:
    'У каждого есть своя цель на год. В какой точке ваши планы пересекаются?',
  father:
    'Вспомните человека, который научил вас держать слово. Какие договорённости важны вам сейчас?',
  mother:
    'По каким поступкам вы замечаете заботу? Расскажите друг другу о конкретном случае.',
  social:
    'Какую роль каждый из вас выбирает в новой компании? Что помогает освоиться?',
  spirit:
    'Какой общий опыт каждый из вас запомнил по-своему? Чем отличаются ваши выводы?',
  planet:
    'Если бы вы могли вместе помочь одному человеку, с чего бы вы начали?',
};

function Star({ points, focus }: { points: Point[]; focus: Point }) {
  const highlighted = plotted(focus) ? [focus.key] : anchors(points, focus.key);
  return (
    <svg viewBox="-2 -2 104 104" aria-hidden="true">
      <g stroke="currentColor" fill="none" strokeWidth=".45">
        <circle cx="50" cy="50" r="48" strokeDasharray=".6 2.4" />
        <circle cx="50" cy="50" r="43" opacity=".8" />
        <circle cx="50" cy="50" r="24" opacity=".45" />
        <path d="M50 8 92 50 50 92 8 50Z M20 20H80V80H20Z" />
        <path d="M50 8V92M8 50H92M20 20 80 80M80 20 20 80" opacity=".54" />
      </g>
      {points.filter(plotted).map((p) => {
        const active = highlighted.includes(p.key);
        return (
          <g key={p.key} transform={`translate(${p.x},${p.y})`}>
            <circle
              r={active ? 8 : 6.7}
              stroke="currentColor"
              fill={active ? 'currentColor' : '#16142b'}
              strokeWidth={active ? 1 : 0.5}
            />
            <text
              textAnchor="middle"
              y="2.65"
              fill={active ? '#151121' : '#fbf2ff'}
              fontSize="7.5"
            >
              {p.value}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function MatrixPair({
  positions,
  selected,
  birth,
}: {
  positions: Point[];
  selected: string;
  birth: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [topic, choose] = useState(selected);
  const [date, edit] = useState('');
  const [error, fail] = useState('');
  const [rows, set] = useState<ReturnType<typeof pairReport<Point>>>();
  const [filter, filterBy] = useState('all');
  const topics =
    rows?.filter((r) => filter === 'all' || r.same === (filter === 'same')) ??
    [];
  const current = topics.find((r) => r.point.key === topic) ?? topics[0];
  const matches = rows?.filter((r) => r.same).length ?? 0;
  function clear() {
    edit('');
    fail('');
    set(undefined);
    filterBy('all');
  }
  function step(direction: number) {
    const next =
      (topics.indexOf(current) + direction + topics.length) % topics.length;
    choose(topics[next].point.key);
  }
  useEffect(() => {
    const el = dialog.current!;
    const close = () => {
      el.close();
      clear();
    };
    window.addEventListener('pagehide', close);
    return () => window.removeEventListener('pagehide', close);
  }, []);
  return (
    <>
      <button
        className={css.open}
        aria-haspopup="dialog"
        onClick={() => {
          choose(selected);
          dialog.current?.showModal();
        }}
      >
        Сравнить две матрицы
      </button>
      <dialog
        ref={dialog}
        onClose={clear}
        className={css.panel}
        aria-labelledby="pair-title"
      >
        <header>
          <h2 id="pair-title">Две матрицы</h2>
          <button
            aria-label="Закрыть сравнение"
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </header>
        {!rows ? (
          <form
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              try {
                set(pairReport(birth, date, positions));
                edit('');
                fail('');
              } catch {
                fail('Проверьте вторую дату и актуальность исходной карты.');
              }
            }}
          >
            <p>
              Сопоставьте 19 тем двух карт. Вы увидите, как получились числа, и
              найдёте вопросы для разговора. Совпадение чисел не измеряет
              совместимость людей.
            </p>
            <label>
              Вторая дата
              <input
                type="date"
                value={date}
                max={new Date().toISOString().slice(0, 10)}
                required
                onChange={(e) => {
                  edit(e.target.value);
                  fail('');
                }}
              />
            </label>
            <small>
              Введите дату с согласия человека. Расчёт выполняется на
              устройстве. После закрытия окна вторую карту нужно построить
              заново.
            </small>
            {error && <p role="alert">{error}</p>}
            <button type="submit">Сопоставить</button>
          </form>
        ) : (
          <>
            <div className={css.filters}>
              {(
                [
                  ['all', 'Все', rows.length],
                  ['same', 'Совпали', matches],
                  ['diff', 'Разные', rows.length - matches],
                ] as const
              ).map(([id, title, count]) => (
                <button
                  key={id}
                  disabled={!count}
                  aria-pressed={filter === id}
                  onClick={() => filterBy(id)}
                >
                  {title} · {count}
                </button>
              ))}
            </div>
            <div className={css.nav}>
              <button
                onClick={() => step(-1)}
                disabled={topics.length < 2}
                aria-label="Предыдущая тема"
              >
                ‹
              </button>
              <select
                aria-label="Тема сравнения"
                value={current.point.key}
                onChange={(e) => choose(e.target.value)}
              >
                {topics.map((r) => (
                  <option key={r.point.key} value={r.point.key}>
                    {r.point.label}
                  </option>
                ))}
              </select>
              <button
                onClick={() => step(1)}
                disabled={topics.length < 2}
                aria-label="Следующая тема"
              >
                ›
              </button>
            </div>
            <div
              className={css.layout}
              key={current.point.key}
              aria-live="polite"
            >
              <div className={css.stars}>
                {[current.point, current.other].map((p, i) => (
                  <div key={i}>
                    <small>{i ? 'Вторая карта' : 'Ваша карта'}</small>
                    <Star
                      points={
                        i
                          ? rows.map((r) => ({ ...r.point, ...r.other }))
                          : positions
                      }
                      focus={current.point}
                    />
                    <strong>
                      {p.value} · {energies[p.value - 1][0]}
                    </strong>
                  </div>
                ))}
                <small>
                  {plotted(current.point)
                    ? 'Выделена выбранная точка'
                    : 'Выделены исходные точки этой темы'}
                </small>
              </div>
              <div className={css.story}>
                <h3>
                  {current.same ? 'Один образ на двоих' : 'Два разных образа'}
                </h3>
                {current.same ? (
                  <p>
                    Обе карты предлагают {energies[current.point.value - 1][1]}.
                  </p>
                ) : (
                  <p>
                    Ваша тема — {energies[current.point.value - 1][1]}. Вторая
                    карта предлагает {energies[current.other.value - 1][1]}.
                  </p>
                )}
                <blockquote>{prompts[current.point.key]}</blockquote>
                <details>
                  <summary>Как получились числа?</summary>
                  <p>Ваша формула · {current.point.formula}</p>
                  <p>Вторая формула · {current.other.formula}</p>
                  <small>
                    Суммы больше 22 складываем по цифрам, пока число не войдёт в
                    диапазон от 1 до 22. Редакция matrix-reference-1.
                  </small>
                </details>
              </div>
            </div>
            <footer>
              <small>Совпадение чисел не измеряет совместимость людей.</small>
              <button onClick={clear}>Другая дата</button>
            </footer>
          </>
        )}
      </dialog>
    </>
  );
}
