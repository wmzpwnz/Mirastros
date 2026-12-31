import { it, expect } from 'vitest';
import { questions } from './position';
import catalog from '../../../../backend/app/data/tarot_rituals.json';
it('offers a specific reflection for each position of every spread', () => {
  for (const spread of catalog.spreads)
    for (const position of spread.positions)
      expect(questions[position], position).toBeTruthy();
});

it('keeps reference examples consistent with the two orientations', () => {
  const chariot = catalog.cards.find(card => card.name === 'Колесница')!;
  const resource = catalog.frames['Мой ресурс'];
  expect(resource.replace('{action}', chariot.practice)).toBe(
    'Ваша опора здесь — умение выбрать одно направление для двух конкурирующих целей.'
  );
  expect(resource.replace('{action}', chariot.caution)).toBe(
    'Ваша опора здесь — умение сбавить темп и заново определить пункт назначения.'
  );
});
