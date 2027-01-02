import React from 'react';
import { it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent, cleanup, act } from '@testing-library/react';
import MyPath from './page';
import { api } from '../../../services/api';
vi.mock('../../../services/api', () => ({
  api: { request: vi.fn(), getCurrentUser: vi.fn() },
}));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const time = '2027-01-02T00:01:00+03:00';
const before = { kind: 'tarot', key: '1', stamp: '2027-01-01T21:01:00' };
const first = {
  zone: 'Europe/Moscow',
  before,
  entries: [
    {
      time,
      key: '1',
      kind: 'tarot',
      excerpt: 'Мой вопрос',
      observation: 'Мост через реку',
    },
    { time, key: '2', kind: 'iching', excerpt: 'Мост без опор' },
  ],
};

it('opens by consent, respects profile day and only compares personal texts in compatible sections', async () => {
  vi.mocked(api.getCurrentUser).mockResolvedValue({ id: 'owner' } as never);
  const request = vi
    .mocked(api.request)
    .mockResolvedValueOnce(first)
    .mockResolvedValueOnce({
      zone: first.zone,
      before: null,
      entries: [{ time, key: '3', kind: 'dreams', excerpt: 'Приснился мост' }],
    });
  const ui = render(<MyPath />);
  expect(request).not.toHaveBeenCalled();
  fireEvent.click(ui.getByText('Показать мои записи'));
  await ui.findByText('Мой вопрос');
  expect(ui.getByText(/2 января 2027/)).toBeTruthy();
  fireEvent.click(ui.getByText('Показать ещё'));
  await ui.findByText('Приснился мост');
  expect(JSON.parse(String(request.mock.calls[1][1]?.body))).toEqual({
    account: 'owner',
    consent: true,
    before,
  });
  expect(ui.queryByText('Мост · 2')).toBeNull();
  fireEvent.click(ui.getByText('Найти общие образы в снах и Таро'));
  fireEvent.click(ui.getByText('Мост · 2'));
  expect(ui.queryByText('Мост без опор')).toBeNull();
  expect(ui.getByText('Приснился мост')).toBeTruthy();
  fireEvent.click(ui.getByText('Скрыть записи'));
  expect(ui.queryByText('Приснился мост')).toBeNull();
});

it('rejects late replies on logout', async () => {
  vi.mocked(api.getCurrentUser).mockResolvedValue({ id: 'owner' } as never);
  let resolve!: (data: typeof first) => void;
  vi.mocked(api.request).mockReturnValueOnce(
    new Promise((done) => {
      resolve = done;
    })
  );
  const ui = render(<MyPath />);
  await act(async () => {
    fireEvent.click(ui.getByText('Показать мои записи'));
  });
  expect(api.request).toHaveBeenCalledOnce();
  await act(async () => {
    window.dispatchEvent(new StorageEvent('storage', { key: 'accessToken' }));
    resolve(first);
  });
  expect(ui.queryByText('Мой вопрос')).toBeNull();
});

it('starts a new cursor for unresolved questions and keeps their text private on logout', async () => {
  vi.mocked(api.getCurrentUser).mockResolvedValue({ id: 'owner' } as never);
  const request = vi
    .mocked(api.request)
    .mockResolvedValueOnce(first)
    .mockResolvedValueOnce({
      zone: first.zone,
      before: null,
      entries: [
        {
          time: '2026-03-08',
          kind: 'question',
          key: '4',
          excerpt: 'Как начать?',
          personal: {
            topic: 'Учёба',
            resolved: false,
            version: 1,
            day: '2026-03-08',
          },
        },
      ],
    });
  const ui = render(<MyPath />);
  fireEvent.click(ui.getByText('Показать мои записи'));
  fireEvent.click(await ui.findByText('Открытые вопросы'));
  await ui.findByText('Вернуться к вопросу');
  expect(JSON.parse(String(request.mock.calls[1][1]?.body))).toEqual({
    account: 'owner',
    consent: true,
    open_only: true,
  });
  expect(ui.queryByText('Мой вопрос')).toBeNull();
  fireEvent.change(ui.getByLabelText('Поиск по отрывкам'), {
    target: { value: 'учёба' },
  });
  expect(ui.getByText('Как начать?')).toBeTruthy();
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key: 'accessToken' }));
  });
  expect(ui.queryByText('Как начать?')).toBeNull();
});

it('loads source previews and month totals only by explicit request', async () => {
  vi.mocked(api.getCurrentUser).mockResolvedValue({ id: 'owner' } as never);
  const request = vi
    .mocked(api.request)
    .mockResolvedValueOnce({ ...first, today: '2026-12-31' })
    .mockResolvedValueOnce({
      events: 2,
      questions: 3,
      resolved: 1,
      linked: 1,
      topics: ['дорога'],
    });
  const ui = render(<MyPath />);
  fireEvent.click(ui.getByText('Показать мои записи'));
  await ui.findByText('Итоги месяца');
  expect(request).toHaveBeenCalledOnce();
  fireEvent.click(ui.getByText('Итоги месяца'));
  fireEvent.click(ui.getByText('Показать итоги'));
  await ui.findByText('Повторяющиеся темы · дорога');
  expect(JSON.parse(String(request.mock.calls[1][1]?.body))).toEqual({
    account: 'owner',
    consent: true,
    month: '2026-12',
  });
  fireEvent.change(ui.getByLabelText('Месяц'), {
    target: { value: '2027-01' },
  });
  expect(ui.queryByText('Повторяющиеся темы · дорога')).toBeNull();
});
