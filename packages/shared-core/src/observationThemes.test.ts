import { it, expect } from 'vitest';
import { observationThemes } from './observationThemes';
it('connects only matching explicit labels and preserves separate anonymous observations', () => {
  const row = {
    theme: ' Работа  в Москве ',
    origin: 'tarot/1',
    text: 'дом',
    id: '1',
    at: '2026-10-19',
    remind: false,
  };
  const result = observationThemes([
    row,
    { ...row, theme: 'работа в москве', origin: 'dreams/3', at: '2026-10-21' },
    { ...row, theme: 'Наблюдение' },
    { ...row, theme: 'Наблюдение', origin: 'dreams/3' },
    { ...row, theme: 'Работа' },
  ]);
  expect(result).toHaveLength(4);
  expect(result[0].sections).toBe(2);
  expect(result[0].notes[0].origin).toBe('dreams/3');
  expect(result.slice(1).every((g) => g.notes.length === 1)).toBe(true);
});
