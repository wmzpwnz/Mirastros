import React, { useEffect, useRef, useState } from 'react';
import { api } from '../../../services/api';
import type { Entry } from '../../../../../../packages/react-features/src/path';
import type { components } from '@mirastros-universal/shared-core/api.generated';
import { SourcePicker, type Source } from './Sources';
import css from './path.module.css';

type Props = {
  entry?: Entry;
  account: string;
  today: string;
  cancel: () => void;
  saved: (message: string) => void;
};
export default function NoteEditor({
  entry,
  account,
  today,
  cancel,
  saved,
}: Props) {
  const [links, change] = useState<Source[]>(entry?.personal?.links ?? []);
  const dialog = useRef<HTMLDialogElement>(null);
  const [question, ask] = useState(entry?.kind === 'question');
  const [removing, confirm] = useState(false);
  const [busy, wait] = useState(false);
  const [error, fail] = useState(false);
  const details = entry?.personal;
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  async function submit(remove: boolean) {
    if (busy) return;
    const values = new FormData(dialog.current!.querySelector('form')!);
    const get = (name: string) => String(values.get(name) ?? '').trim();
    if (!remove && (!get('topic') || !get('text'))) {
      fail(true);
      return;
    }
    const base = { account, consent: true } as const;
    const content: components['schemas']['NoteContent'] = {
      ...base,
      links: Object.fromEntries(links.map((s) => [s.kind, s.key])),
      day: get('day'),
      category: question ? 'question' : 'event',
      topic: get('topic'),
      text: get('text'),
      outcome: get('outcome') || null,
      resolved: question && values.has('resolved'),
    };
    const body = details
      ? { ...(remove ? base : content), version: details.version }
      : content;
    wait(true);
    fail(false);
    try {
      await api.request(
        '/history/path/notes' + (entry ? '/' + entry.key : ''),
        {
          method: remove ? 'DELETE' : entry ? 'PUT' : 'POST',
          cache: 'no-store',
          body: JSON.stringify(body),
        }
      );
      if (dialog.current?.open)
        saved(
          remove
            ? 'Запись удалена.'
            : 'Запись сохранена за ' +
                get('day').split('-').reverse().join('.') +
                '.'
        );
    } catch {
      fail(true);
      wait(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className={css.editor}
      aria-labelledby="editor-heading"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) cancel();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!removing) void submit(false);
        }}
      >
        <h2 id="editor-heading">{entry ? 'Моя запись' : 'Новая запись'}</h2>
        <p>Сохраним в вашем аккаунте. Текст не отправляется в ИИ.</p>
        <fieldset disabled={busy}>
          <div className={css.tools}>
            <label>
              Тип записи
              <select
                value={question ? 'question' : 'event'}
                onChange={(e) => ask(e.target.value === 'question')}
              >
                <option value="event">Событие</option>
                <option value="question">Личный вопрос</option>
              </select>
            </label>
            <label>
              Дата
              <input
                type="date"
                name="day"
                required
                defaultValue={details?.day ?? today}
              />
            </label>
          </div>
          <label>
            Тема
            <input
              name="topic"
              required
              maxLength={60}
              pattern=".*\S.*"
              placeholder="Например, переезд"
              defaultValue={details?.topic}
            />
          </label>
          <label>
            {question ? 'Какой вопрос хочется обдумать?' : 'Что произошло?'}
            <textarea
              required
              name="text"
              maxLength={1000}
              rows={3}
              defaultValue={entry?.excerpt ?? ''}
            />
          </label>
          <label>
            Что изменилось?
            <textarea
              name="outcome"
              maxLength={1000}
              rows={2}
              placeholder="Можно вернуться позже"
              defaultValue={entry?.observation ?? ''}
            />
          </label>
          {question && (
            <label className={css.check}>
              <input
                name="resolved"
                type="checkbox"
                defaultChecked={details?.resolved}
              />
              Вопрос решён
            </label>
          )}
          <SourcePicker account={account} items={links} change={change} />
          {error && (
            <p role="alert">
              Изменения не подтверждены. Проверьте поля и соединение. Если
              запись менялась на другом устройстве, откройте хронологию заново.
            </p>
          )}
          {removing ? (
            <>
              <p>Удалить эту запись без возможности восстановления?</p>
              <button type="button" onClick={() => confirm(false)}>
                Оставить
              </button>
              <button type="button" onClick={() => submit(true)}>
                Да, удалить
              </button>
            </>
          ) : (
            <>
              <button type="submit">Сохранить</button>
              <button type="button" onClick={cancel}>
                Отмена
              </button>
              {entry && (
                <button type="button" onClick={() => confirm(true)}>
                  Удалить
                </button>
              )}
            </>
          )}
        </fieldset>
      </form>
    </dialog>
  );
}
