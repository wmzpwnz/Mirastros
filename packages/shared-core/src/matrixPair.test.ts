import { expect, it } from 'vitest';
import { compareMatrix } from './matrixPair';
import positions from '../../../apps/backend/app/services/matrix_positions.json';
it('replays 19 positions without mutating the reference', () => {
  const pair = compareMatrix('1984-10-31', positions);
  expect(pair).toHaveLength(19);
  expect(pair.find((x) => x.key === 'left')?.value).toBe(4);
  expect(pair.find((x) => x.key === 'core')?.value).toBe(9);
  expect(() => compareMatrix('2023-02-29', positions)).toThrow();
  expect(() =>
    compareMatrix('1984-10-31', [{ key: 'a', inputs: ['b'] }])
  ).toThrow();
});

import { pairReport } from './matrixPair';
it('compares both published vectors position by position without deriving a score', () => {
  const first = compareMatrix('1984-10-31', positions).map((p, i) => ({
    ...positions[i],
    ...p,
  }));
  const report = pairReport('1984-10-31', '2000-01-01', first);
  expect(report.map((r) => r.other.value)).toEqual([
    1, 1, 2, 4, 8, 2, 3, 6, 5, 16, 6, 5, 3, 8, 8, 8, 16, 6, 22,
  ]);
  expect(report.every((r) => !r.same)).toBe(true);
  expect(
    pairReport('1984-10-31', '1984-10-31', first).every((r) => r.same)
  ).toBe(true);
  expect(() =>
    pairReport('1984-10-31', '2024-02-29', first.slice(1))
  ).toThrow();
  expect(() =>
    pairReport(
      '1984-10-31',
      '2000-01-01',
      first.map((p) => ({ ...p, value: 1 }))
    )
  ).toThrow();
});
