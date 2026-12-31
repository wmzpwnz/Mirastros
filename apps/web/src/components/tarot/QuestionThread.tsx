import { useEffect, useRef, useState } from 'react';
import { api } from '../../services/api';
import styles from './QuestionThread.module.css';

type Entry = {
  id: string;
  question: string | null;
  timestamp: string;
  cards: string[];
  reflection: string | null;
};
type Thread = { entries: Entry[]; truncated: boolean };

export function QuestionThread({
  id,
  resume,
}: {
  id: string;
  resume: (reading: string, question: string) => void;
}) {
  const panel = useRef<HTMLDialogElement>(null);
  const [visible, setVisible] = useState(false);
  const [data, setData] = useState<Thread | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!visible) return;
    let active = true;
    setFailed(false);
    api
      .request<Thread>('/tarot/rituals/reading/' + id + '/thread')
      .then((result) => {
        if (active) setData(result);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [visible, id, attempt]);
  const last = data?.entries.at(-1);
  return (
    <>
      <button
        className={styles.trigger}
        onClick={() => {
          panel.current?.showModal();
          setVisible(true);
        }}
      >
        История вопроса ↗
      </button>
      <dialog
        ref={panel}
        className={styles.panel}
        aria-labelledby="thread-title"
        onClose={() => {
          setVisible(false);
          setData(null);
          setFailed(false);
        }}
      >
        <header>
          <h2 id="thread-title">История вопроса</h2>
          <button
            aria-label="Закрыть историю"
            onClick={() => panel.current?.close()}
          >
            ×
          </button>
        </header>
        {failed ? (
          <button onClick={() => setAttempt((v) => v + 1)}>
            Не удалось загрузить. Повторить
          </button>
        ) : !data ? (
          <p role="status">Открываем записи…</p>
        ) : (
          <>
            {data.truncated && <p>Показаны последние 100 записей.</p>}
            <ol>
              {data.entries.map((entry) => (
                <li
                  key={entry.id}
                  aria-current={entry.id === id ? 'step' : undefined}
                >
                  <time dateTime={entry.timestamp}>
                    {new Date(entry.timestamp).toLocaleDateString('ru-RU', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </time>
                  <h3>{entry.question || 'Без записанного вопроса'}</h3>
                  <p>{entry.cards.join(' · ')}</p>
                  {entry.reflection && (
                    <blockquote>{entry.reflection}</blockquote>
                  )}
                  {entry.id !== id && (
                    <a href={'/services/tarot?reading=' + entry.id}>
                      Открыть расклад →
                    </a>
                  )}
                </li>
              ))}
            </ol>
            {last && (
              <div className={styles.actions}>
                <p>
                  Что изменилось с последнего расклада? Уточните вопрос и
                  выберите одну карту. Прежние записи сохранятся.
                </p>
                <button
                  onClick={() => {
                    panel.current?.close();
                    resume(last.id, last.question || '');
                  }}
                >
                  Продолжить вопрос
                </button>
              </div>
            )}
          </>
        )}
      </dialog>
    </>
  );
}
