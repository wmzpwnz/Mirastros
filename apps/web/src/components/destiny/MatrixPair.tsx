import { useState } from 'react';
import { compareMatrix } from '../../../../../packages/shared-core/src/matrixPair';
type Point = {
  key: string;
  label: string;
  value: number;
  formula: string;
  inputs?: string[];
};
export function MatrixPair({
  positions,
  selected,
}: {
  positions: Point[];
  selected: string;
}) {
  const [date, edit] = useState(''),
    [error, fail] = useState(''),
    [pair, show] = useState<ReturnType<typeof compareMatrix>>();
  const left = positions.find((p) => p.key === selected),
    right = pair?.find((p) => p.key === selected);
  return (
    <details
      onToggle={(e) => {
        if (!e.currentTarget.open) {
          edit('');
          show(undefined);
          fail('');
        }
      }}
    >
      <summary>Сравнить две матрицы</summary>
      <p>
        Введите вторую дату с согласия человека. Расчёт останется в этом окне до
        закрытия. Сравниваем одинаковые позиции, без оценки совместимости в
        процентах.
      </p>
      <label>
        Вторая дата
        <input
          type="date"
          value={date}
          onChange={(e) => {
            edit(e.target.value);
            show(undefined);
          }}
        />
      </label>
      <button
        onClick={() => {
          try {
            show(compareMatrix(date, positions));
            fail('');
          } catch {
            fail('Проверьте дату и версию расчёта.');
          }
        }}
      >
        Сопоставить
      </button>
      {error && <p role="alert">{error}</p>}
      {left && right && (
        <div aria-live="polite">
          <strong>
            {left.label} · {left.value} и {right.value}
          </strong>
          <p>Ваша формула · {left.formula}</p>
          <p>Вторая формула · {right.formula}</p>
          <p>
            {left.value === right.value
              ? 'Где один и тот же образ проявляется у вас по-разному?'
              : 'Сравните, как каждый из вас понимает эту тему. В чём можете дополнить друг друга?'}
          </p>
          <p>Переключайте точки на схеме для сравнения остальных позиций.</p>
        </div>
      )}
    </details>
  );
}
