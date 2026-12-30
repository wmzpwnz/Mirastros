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
