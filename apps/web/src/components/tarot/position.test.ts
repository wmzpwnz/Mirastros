import { it, expect } from 'vitest';
import { questions } from './position';
import catalog from '../../../../backend/app/data/tarot_rituals.json';
it('offers a specific reflection for each position of every spread', () => {
  for (const spread of catalog.spreads)
    for (const position of spread.positions)
      expect(questions[position], position).toBeTruthy();
});
