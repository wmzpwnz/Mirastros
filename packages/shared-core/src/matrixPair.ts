/** Replay matrix-reference-1 using the ordered dependencies of the saved atlas.
 * A second birth date never leaves the client. */
export function compareMatrix(
  date: string,
  positions: readonly { key: string; inputs?: string[] }[]
) {
  const instant = new Date(date + 'T00:00:00Z');
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(+instant) ||
    instant.toISOString().slice(0, 10) !== date ||
    instant > new Date() ||
    date < '0001-01-01'
  )
    throw new Error('Проверьте дату');
  const values = new Map<string, number[]>([
    ['yearDigits', [...String(Number(date.slice(0, 4)))].map(Number)],
    ['month', [Number(date.slice(5, 7))]],
    ['day', [Number(date.slice(-2))]],
  ]);
  return positions.map(({ key, inputs }) => {
    if (!inputs?.length || inputs.some((k) => !values.has(k)))
      throw new Error('Нужна новая редакция карты');
    let parts = inputs.flatMap((k) => values.get(k)!);
    let value = parts.reduce((s, n) => s + n, 0);
    const steps = [parts.join(' + ') + ' = ' + value];
    while (value > 22) {
      parts = String(value).split('').map(Number);
      value = parts.reduce((s, n) => s + n, 0);
      steps.push(parts.join(' + ') + ' = ' + value);
    }
    values.set(key, [value]);
    return { key, value, formula: steps.join(' → ') };
  });
}

type SavedPoint = {
  key: string;
  inputs?: string[];
  value: number;
  formula: string;
};

/** Compare corresponding positions only. Recalculate the saved side first to
 * avoid comparing stale results against a different dependency graph. */
export function pairReport<T extends SavedPoint>(
  firstDate: string,
  secondDate: string,
  positions: readonly T[]
) {
  if (
    positions.length !== 19 ||
    new Set(positions.map((p) => p.key)).size !== 19
  )
    throw new Error('Нужны все 19 позиций матрицы');
  const baseline = compareMatrix(firstDate, positions);
  const second = compareMatrix(secondDate, positions);
  return positions.map((point, index) => {
    if (point.value !== baseline[index].value)
      throw new Error('Обновите исходную матрицу');
    return {
      point,
      other: second[index],
      same: point.value === second[index].value,
    };
  });
}
