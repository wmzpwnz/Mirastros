import React from 'react';
import { it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { DreamCinema } from './DreamCinema';
import { dreamImages, dreamSeed } from './dreamScene';
import { api } from '../../services/api';
vi.mock('../../services/api', () => ({ api: { request: vi.fn() } }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
it('uses each image once in narrative order', () => {
  expect(dreamImages('Маяк у моста, за мостом маяк')).toEqual(['Маяк', 'Мост']);
  expect(dreamImages('домино')).toEqual([]);
  expect(dreamSeed('маяк')).not.toBe(dreamSeed('мост'));
});
it('requires explicit consent before creating an external job', async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const request = vi.mocked(api.request);
  request
    .mockResolvedValueOnce({ enabled: true })
    .mockResolvedValueOnce({ state: 'absent' })
    .mockResolvedValueOnce({ state: 'processing' });
  const view = render(<DreamCinema id="saved" text="Маяк у моста" />);
  const consent = await view.findByRole('button', {
    name: /Разрешить передачу/,
  });
  fireEvent.click(view.getByRole('button', { name: 'Мост' }));
  expect(request.mock.calls.map((c) => c[1]?.method)).toEqual([
    undefined,
    undefined,
  ]);
  fireEvent.click(consent);
  await view.findByText(/собираю его образы/);
  expect(request.mock.calls[2].slice(0, 2)).toEqual([
    '/dreams/saved/film',
    { method: 'POST', body: '{"consent":true}' },
  ]);
});
