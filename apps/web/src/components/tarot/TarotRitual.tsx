'use client';
import { useEffect, useState, useRef } from 'react';
import { QuestionThread } from './QuestionThread';
import {questions} from './position';
import { dealFans } from './fans';
import { DeckCanvas } from './DeckCanvas';
import Link from 'next/link';
import { api } from '../../services/api';
import { ClarifyButton } from '../ClarifyButton';
import styles from './TarotRitual.module.css';
import sources from '../../app/encyclopedia/v1/cards.json';

function CardSource({id}: {id:number}) {
  const article = (sources as Record<number, string>)[id];
  return article ? (
    <a className={styles.cardSource} href={'/encyclopedia/v1/' + article}
       target="_blank" rel="noopener noreferrer">
      Описание карты в книге · оригинал и перевод
    </a>
  ) : null;
}

type Card = {
  id: number;
  name: string;
  suit: string;
  symbol: string;
  image: string | null;
  theme: string;
  practice?: string;
  caution?: string;
  upright: string;
  reversed: string;
};
type Spread = {
  id: string;
  category: string;
  title: string;
  description: string;
  positions: string[];
};
type Catalog = {
  frames?: Record<string, string>;
  deck: { name: string; back: string | null };
  categories: { id: string; title: string; symbol: string }[];
  spreads: Spread[];
  cards: Card[];
};
type Drawn = Omit<Card, 'reversed'> & {
  catalog_version?: string;
  pair?: {version: string; next_id: number; basis: string; bridge: string; rule: string; orientation: string};
  reversed: boolean;
  position: string;
  interpretation: string;
};
type Reading = {
  natal_context?: { planet: string; sign: string; prompt: string } | null;
  reflection?: string | null;
  reading_id: string;
  spread_id: string;
  cards: Drawn[];
  interpretation: string;
  question: string;
  timestamp: string;
};

const emptyFan: number[] = [];
const cardCount = (n: number) => (n === 1 ? 'карта' : n < 5 ? 'карты' : 'карт');
const categoryGlyph: Record<string, string> = {
  day: '✦', love: '♡', work: '✧', projects: '◇', choice: '⇄', self: '☾', team: '⊙',
};
const situationDescription: Record<string, string> = {
  all: 'Подобрать расклад по своему вопросу',
  day: 'Настроение и ориентир на сегодня',
  love: 'Чувства, близость и отношения',
  work: 'Призвание, задачи и развитие',
  projects: 'Деньги, ресурсы и новые идеи',
  choice: 'Варианты и внутренний выбор',
  self: 'Опоры, привычки и самопознание',
  team: 'Команда, диалог и лидерство',
};

function CardArt({ card, back }: { card?: Card | Drawn; back: string | null }) {
  const [failed, setFailed] = useState(false);
  const source = card?.image || (!card ? back : null);
  useEffect(() => setFailed(false), [source]);
  return source && !failed ? (
    <img
      src={source}
      alt={card?.name || 'Рубашка карты'}
      onError={() => setFailed(true)}
    />
  ) : (
    <div className={styles.art} aria-hidden="true">
      <span>✧</span>
      <i>{card?.symbol || '☽'}</i>
      <span>{card ? card.name : 'MIRASTROS'}</span>
      <small>{card ? 'ТАРО · 78 СИМВОЛОВ' : '✦ · ✦ · ✦'}</small>
    </div>
  );
}
export default function TarotRitual() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [category, setCategory] = useState('day');
  const [spread, setSpread] = useState<Spread | null>(null);
  const [question, setQuestion] = useState('');
  const [includeNatal, setIncludeNatal] = useState(false);
  const [note, setNote] = useState('');
  const [noteState, setNoteState] = useState('');
  const [reversed, setReversed] = useState(false);
  const [picking, setPicking] = useState(false);
  const [choices, setChoices] = useState<number[]>([]);
  const [reading, setReading] = useState<Reading | null>(null);
  const [revealed, setRevealed] = useState<number[]>([]);
  const [activeCard, setActiveCard] = useState(0);
  const [meaningOpen, setMeaningOpen] = useState(false);
  const [focusSlot, setFocusSlot] = useState(-1);
  const [fans, setFans] = useState<number[][]>([]);
  const [page, setPage] = useState(0);
  const fan = fans[page] || emptyFan;
  const swipe = useRef<number | null>(null);
  const suppressClick = useRef(false);
  const [history, setHistory] = useState<Reading[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [historyError, setHistoryError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [previousId, setPreviousId] = useState<string | null>(null);
  const [suit, setSuit] = useState('');
  const [slot, setSlot] = useState('Фокус дня');
  const [library, setLibrary] = useState(false);
  const [query, setQuery] = useState('');
  const requestId = useRef('');
  const pending = useRef(false);
  useEffect(() => {
    let active = true;
    api
      .request<Catalog>('/tarot/rituals/catalog')
      .then((value) => {
        if (active) {
          setCatalog(value);
          const params = new URLSearchParams(window.location.search);
          const daily = value.spreads.find(s => s.id === 'daily');
          if (daily && params.get('spread') === 'daily' && !params.has('reading')) selectSpread(daily);
        }
      })
      .catch(() => {
        if (active)
          setError('Не удалось загрузить колоду. Попробуйте ещё раз.');
      });
    api
      .request<{ readings: Reading[] }>('/tarot/rituals/history')
      .then((value) => {
        if (active) setHistory(value.readings);
      })
      .catch(() => {
        if (active)
          setHistoryError(
            'Для личной истории войдите в аккаунт. Если вы уже вошли, повторите загрузку позже.'
          );
      });
    const id = new URLSearchParams(window.location.search).get('reading');
    if (id)
      api
        .request<Reading>('/tarot/rituals/reading/' + encodeURIComponent(id))
        .then((value) => {
          if (active) {
            setReading(value);
            setRevealed(value.cards.map((_, i) => i));
          }
        })
        .catch(() => {
          if (active)
            setError(
              'Не удалось открыть сохранённый расклад. Проверьте вход в аккаунт.'
            );
        });
    return () => {
      active = false;
    };
  }, [attempt]);
  useEffect(() => {
    setNote(reading?.reflection || '');
    setNoteState('');
  }, [reading?.reading_id]);

  async function saveReflection() {
    if (!reading) return;
    setNoteState('Сохраняем…');
    try {
      const updated = await api.request<Reading>(`/tarot/rituals/reading/${reading.reading_id}/reflection`, {
        method: 'PUT', body: JSON.stringify({ text: note }),
      });
      setReading(current => current?.reading_id === updated.reading_id ? updated : current);
      setHistory(items => items.map(item => item.reading_id === updated.reading_id ? updated : item));
      setNoteState('Сохранено');
    } catch { setNoteState('Не удалось сохранить заметку. Попробуйте ещё раз.'); }
  }

  function open(value: Reading) {
    setReading(value);
    setRevealed(value.cards.map((_, i) => i));
    setActiveCard(0);
    setMeaningOpen(false);
    setPicking(false);
    setSpread(null);
    setError('');
    window.history.replaceState(null, '', '?reading=' + value.reading_id);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
  function shuffle() {
    setFans(dealFans(choices));
    setPage(0);
    setFocusSlot(-1);
  }
  function turn(direction: number) {
    if (!fans.length) return shuffle();
    setFocusSlot(-1);
    setPage(old => (old + direction + fans.length) % fans.length);
  }
  function reset() {
    if (pending.current) return;
    setReading(null);
    setSpread(null);
    setPicking(false);
    setChoices([]);
    setFans([]);
    setPage(0);
    setActiveCard(0);
    setMeaningOpen(false);
    setError('');
    window.history.replaceState(null, '', window.location.pathname);
  }
  function selectSpread(value: Spread) {
    setPreviousId(null);
    setSpread(value);
    setIncludeNatal(false);
    setChoices([]);
    setFans([]);
    setPage(0);
    setQuestion('');
    setPicking(false);
    setError('');
    requestId.current = crypto.randomUUID();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
  async function draw() {
    if (
      !spread ||
      pending.current ||
      choices.length !== spread.positions.length
    )
      return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const value = await api.request<Reading>('/tarot/rituals/reading', {
        method: 'POST',
        body: JSON.stringify({
          request_id: requestId.current,
          previous_id: previousId,
          spread_id: spread.id,
          question,
          reversed_cards: reversed,
          include_natal: includeNatal,
          choices,
        }),
      });
      setReading(value);
      setRevealed([]);
      setActiveCard(0);
      setMeaningOpen(false);
      setPicking(false);
      setHistory((old) =>
        [value, ...old.filter((r) => r.reading_id !== value.reading_id)].slice(
          0,
          30
        )
      );
      window.history.replaceState(null, '', '?reading=' + value.reading_id);
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Не удалось сохранить расклад. Повторите попытку — выбор сохранён.'
      );
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }
  const complete = reading && revealed.length === reading.cards.length;
  return (
    <main className={`${styles.root} ${reading ? styles.rootReading : ''} ${spread ? styles.rootSession : ''} ${catalog && !reading && !spread ? styles.rootCatalog : ''} ${library ? styles.rootLibraryOpen : ''}`}>
      <header className={styles.header}>
        <Link href="/dashboard">
          <img src="/logo.png" width="145" alt="Mirastros" />
        </Link>
        <Link href="/dashboard">← Сводка дня</Link>
      </header>
      <div className={styles.hero}>
        <div className={styles.heroArtifact} aria-hidden="true">
          <img src="/images/portals/tarot.webp" alt="" width="640" height="640" />
        </div>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>ТИХОЕ ПРОСТРАНСТВО ДЛЯ ВАЖНОГО</p>
          <h1>Услышь, что уже зреет внутри</h1>
          <p>Выбери тему или начни с одной карты дня. Таро здесь — способ посмотреть на ситуацию под новым углом.</p>
          <div className={styles.heroActions}>
            <button className={styles.heroPrimary} onClick={() => {
              const daily = catalog?.spreads.find((s) => s.id === 'daily');
              if (daily) selectSpread(daily);
            }}>Открыть карту дня <span aria-hidden="true">↗</span></button>
            <span>78 карт <i aria-hidden="true">✦</i> личный ритуал за минуту</span>
          </div>
        </div>
      </div>
      {error && (
        <div className={styles.error} role="alert">
          {error} <Link href="/auth/login">Войти</Link>
          <button
            onClick={() => {
              setError('');
              setAttempt((a) => a + 1);
            }}
          >
            Повторить загрузку
          </button>
        </div>
      )}
      {!catalog && !error && <p role="status">Открываем колоду…</p>}
      {catalog && (
        <>
          {reading ? (
            <section className={styles.resultScreen}>
              <div className={styles.sectionHead}>
                <div>
                  <p className={styles.eyebrow}>ТВОЙ СОХРАНЁННЫЙ РАСКЛАД</p>
                  <h2>
                    {catalog.spreads.find((s) => s.id === reading.spread_id)
                      ?.title || 'Твой расклад'}
                  </h2>
                  <p>{new Date(reading.timestamp).toLocaleString('ru-RU')}</p>
                </div>
                <button onClick={reset}>К раскладам</button>
              </div>
              {reading.question && <blockquote>{reading.question}</blockquote>}
              <p className={styles.revealHint} aria-live="polite">
                {complete
                  ? <QuestionThread key={reading.reading_id} id={reading.reading_id} resume={(id, text) => {
                      const next = catalog.spreads.find(s => s.id === 'one-question');
                      if (!next) return;
                      reset();
                      selectSpread(next);
                      setReversed(false);
                      setPreviousId(id);
                      setQuestion(text);
                    }} />
                  : 'Коснись карт, чтобы раскрыть'}
              </p>
              <div className={styles.table}>
                {reading.cards.map((card, i) => (
                  <div
                    key={card.id}
                    className={`${styles.cardSlot} ${styles.cardSlotCompact}`}
                  >
                    <p>
                      {i + 1}. {card.position}
                    </p>
                    <button
                      className={styles.card}
                      aria-label={
                        revealed.includes(i)
                          ? card.name
                          : `Раскрыть карту ${i + 1}`
                      }
                      aria-pressed={revealed.includes(i)}
                      onClick={() =>
                        setRevealed((old) =>
                          old.includes(i) ? old : [...old, i]
                        )
                      }
                    >
                      <div
                        className={`${styles.cardInner} ${
                          revealed.includes(i) ? styles.flipped : ''
                        }`}
                      >
                        <div className={styles.back}>
                          <CardArt back={catalog.deck.back} />
                        </div>
                        <div
                          className={`${styles.front} ${
                            card.reversed ? styles.reversed : ''
                          }`}
                        >
                          <CardArt
                            card={{
                              ...card,
                              image:
                                catalog.cards.find((c) => c.id === card.id)
                                  ?.image || card.image,
                            }}
                            back={null}
                          />
                        </div>
                      </div>
                    </button>
                    <button
                      className={styles.cardLabel}
                      onClick={() => {
                        setActiveCard(i);
                        setMeaningOpen(true);
                        if (!revealed.includes(i))
                          setRevealed((old) => [...old, i]);
                      }}
                      aria-pressed={activeCard === i}
                      aria-label={
                        revealed.includes(i)
                          ? `Разобрать: ${card.name}`
                          : `Открыть карту ${i + 1}`
                      }
                    >
                      {revealed.includes(i) ? 'Разобрать ↗' : 'Открыть'}
                    </button>
                  </div>
                ))}
              </div>
              {!complete && (
                <button
                  className={styles.primary}
                  onClick={() => {
                    setRevealed(reading.cards.map((_, i) => i));
                    setActiveCard(0);
                    setMeaningOpen(true);
                  }}
                >
                  Раскрыть весь расклад ✧
                </button>
              )}
              {complete && (
                <>
                  <div
                    className={styles.cardTabs}
                    role="tablist"
                    aria-label="Толкование карт"
                  >
                    {reading.cards.map((card, i) => (
                      <button
                        key={card.id}
                        role="tab"
                        aria-selected={activeCard === i}
                        onClick={() => {
                          setActiveCard(i);
                          setMeaningOpen(true);
                        }}
                      >
                        {i + 1} · {card.position}
                      </button>
                    ))}
                  </div>
                  {meaningOpen && (
                    <button
                      className={styles.meaningBackdrop}
                      aria-label="Закрыть значение карты"
                      onClick={() => setMeaningOpen(false)}
                    />
                  )}
                  <section
                    className={styles.meaningPanel}
                    role="tabpanel"
                    key={activeCard}
                    data-expanded={meaningOpen}
                  >
                    <button
                      className={styles.closeMeaning}
                      onClick={() => setMeaningOpen(false)}
                    >
                      Закрыть
                    </button>
                    <p className={styles.eyebrow}>
                      {activeCard + 1} · {reading.cards[activeCard].position}
                    </p>
                    <h2>
                      {reading.cards[activeCard].name}{' '}
                      <small>
                        {reading.cards[activeCard].reversed
                          ? 'Перевёрнутая'
                          : 'Прямая'}
                      </small>
                    </h2>
                    <p>{reading.cards[activeCard].interpretation}</p>
                    <CardSource id={reading.cards[activeCard].id} />
                    <p className={styles.prompt}>
                      {questions[reading.cards[activeCard].position] || 'Что в этом образе связано с вашим вопросом?'}
                    </p>
                  </section>
                  <details className={styles.fullReading}>
                    <summary>Общая нить расклада</summary>
                    <p>{reading.interpretation}</p>
                    {reading.cards.slice(1).map((second,i)=>{
                      const first=reading.cards[i];
                      const pair = first.pair;
                      if (pair?.version === 'tarot-pair-1' && pair.next_id === second.id) {
                        return <section className={styles.pair} key={i}>
                          <small>{first.position} → {second.position}</small>
                          <h3>{first.name} → {second.name}</h3>
                          <p>{pair.bridge}</p>
                          <details>
                            <summary>Почему такая связь?</summary>
                            <p>{pair.rule === 'cards' ? 'Редакционный пример для этой пары' : 'Переход между группами карт'} · {pair.basis}</p>
                            <Link href="/methods/v1#tarot-pair-1">Правила сочетаний →</Link>
                            <p>{first.reversed ? 'Перевёрнутая' : 'Прямая'} → {second.reversed ? 'перевёрнутая' : 'прямая'}. {pair.orientation}</p>
                          </details>
                        </section>
                      }
                      return <p key={i}><strong>{first.name} → {second.name}</strong><br/>{first.position} · {first.theme}. {second.position} · {second.theme}. {first.reversed!==second.reversed?'Одна карта перевёрнута. Где появляется внутреннее сопротивление?':first.suit===second.suit?'Что объединяет эти две позиции в пределах одной масти?':'Что меняется при переходе от первой темы ко второй?'}</p>
                    })}
                    <Link href={'/history/tarot/'+reading.reading_id+'#notes'}>Наблюдения и напоминание через три недели →</Link>
                    {reading.natal_context && <p>Из вашей натальной карты · {reading.natal_context.planet}, {reading.natal_context.sign}. {reading.natal_context.prompt}</p>}
                    <label>Что откликнулось за день?
                      <textarea value={note} maxLength={1000} onChange={event => { setNote(event.target.value); setNoteState(''); }} />
                    </label>
                    <button type="button" disabled={noteState === 'Сохраняем…'} onClick={saveReflection}>Сохранить заметку</button>
                    <span role="status">{noteState}</span>
                    <p><Link href={reading.cards[0]?.catalog_version === 'mirastros-tarot-2' ? '/methods/v1#tarot-2' : '/methods/v1#tarot'}>Как читаются карты?</Link></p>
                    <p><Link href={`/services/dream?reading=${reading.reading_id}`}>Сопоставить со своим сном →</Link></p>
                  </details>
                  <details className={styles.explainDisclosure}>
                    <summary>Попросить Mirastros разъяснить расклад</summary>
                    <ClarifyButton contextType="tarot" contextData={reading} />
                  </details>
                  <p className={styles.note}>
                    Расклад сохранён. Оракул разъясняет его по условиям твоего
                    доступа.
                  </p>
                </>
              )}
            </section>
          ) : spread ? (
            <section className={styles.session} data-picking={picking}>
              <div className={styles.sessionTop}>
                <button
                  className={styles.backButton}
                  disabled={busy}
                  onClick={reset}
                >
                  ← Все темы
                </button>
                <div className={styles.ritualProgress} aria-label={picking ? 'Шаг 2 из 2: выбор карт' : 'Шаг 1 из 2: намерение'}>
                  <span className={!picking ? styles.progressActive : styles.progressDone}>01 <small>Намерение</small></span>
                  <i aria-hidden="true" />
                  <span className={picking ? styles.progressActive : ''}>02 <small>Карты</small></span>
                </div>
              </div>
              <div className={styles.sessionTitle}>
                <p className={styles.eyebrow}>
                  {picking ? 'СОСРЕДОТОЧЬСЯ НА ВОПРОСЕ' : `${spread.positions.length} ${cardCount(spread.positions.length).toUpperCase()} · ЛИЧНЫЙ РАСКЛАД`}
                </p>
                <h2>{spread.title}</h2>
                <p className={styles.sessionDescription}>{spread.description}</p>
              </div>
              {!picking ? (
                <>
                  <div className={styles.setupGrid}>
                    <div className={styles.positionsPanel}>
                      <p className={styles.panelEyebrow}>ПУТЬ РАСКЛАДА</p>
                      <ol className={styles.positions}>
                        {spread.positions.map((p, i) => (
                          <li key={p}><span>{String(i + 1).padStart(2, '0')}</span>{p}</li>
                        ))}
                      </ol>
                      <p className={styles.positionsHint}>Каждая карта откроет отдельную грань вопроса.</p>
                    </div>
                    <div className={styles.intentPanel}>
                      {['relationship', 'conversation'].includes(spread.id) && <label>
                        <input type="checkbox" checked={includeNatal} onChange={event => setIncludeNatal(event.target.checked)} />
                        Добавить вопрос по сохранённой натальной карте, если она есть
                      </label>}
                      <label htmlFor="tarot-question">
                        {previousId ? 'Продолжение · уточните вопрос' : <>Твоё намерение <small>необязательно</small></>}
                      </label>
                      <textarea
                        id="tarot-question"
                        maxLength={1000}
                        rows={2}
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        placeholder="Что хочется увидеть яснее?"
                      />
                      <label className={styles.check}>
                        <input
                          type="checkbox"
                          checked={reversed}
                          onChange={(e) => setReversed(e.target.checked)}
                        />{' '}
                        Учитывать перевёрнутые карты
                      </label>
                      <p className={styles.note}>
                        Перевёрнутое положение покажет тему с другого ракурса.
                      </p>
                      {spread.category === 'team' && (
                        <p className={styles.teamNote}>
                          Используй расклад для личной рефлексии, не для оценки кандидатов, найма или увольнения.
                        </p>
                      )}
                      <button
                        className={styles.primary}
                        disabled={!!previousId && !question.trim()}
                        onClick={() => {setPicking(true); window.scrollTo(0,0);}}
                      >
                        Перейти к выбору карт <span aria-hidden="true">✧</span>
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <p className={styles.drawProgress} aria-live="polite">
                    <span>
                      Выбрано {choices.length} из {spread.positions.length}
                      {choices.length < spread.positions.length
                        ? ` · следующая: ${spread.positions[choices.length]}`
                        : ' · выбор готов'}
                    </span>
                    <i className={styles.drawTrack} aria-hidden="true">
                      <b style={{ width: `${(choices.length / spread.positions.length) * 100}%` }} />
                    </i>
                  </p>
                  <div className={styles.drawStage}>
                    <div className={styles.drawTable}>
                      <div className={styles.fan} onPointerDown={e => {
                        swipe.current = e.clientX;
                        suppressClick.current = false;
                      }} onPointerCancel={() => { swipe.current = null; }} onPointerUp={e => {
                        if (swipe.current !== null && Math.abs(e.clientX - swipe.current) > 30 && !busy && choices.length < spread.positions.length) {
                          suppressClick.current = true;
                          turn(e.clientX < swipe.current ? 1 : -1);
                        }
                        swipe.current = null;
                      }}>
                        <DeckCanvas key={catalog.deck.back} back={catalog.deck.back} page={page} fan={fan} choices={choices} focus={focusSlot} />
                        {(fan.length ? fan : [0,1,2,3,4,5]).map((index, i) => (
                          <button key={i} type="button" className={fan.length ? styles.openCard : styles.stackedCard}
                            aria-label={fan.length ? 'Выбрать карту ' + (page * 6 + i + 1) : 'Перемешать колоду'}
                            style={{ '--offset': i - 2.5 } as React.CSSProperties}
                            onPointerEnter={() => setFocusSlot(i)}
                            onPointerLeave={() => setFocusSlot(-1)}
                            onFocus={() => setFocusSlot(i)}
                            onBlur={() => setFocusSlot(-1)}
                            tabIndex={!fan.length && i !== 5 ? -1 : 0}
                            disabled={busy || choices.includes(index) || choices.length >= spread.positions.length}
                            onClick={event => {
                              if (event.detail && suppressClick.current) return;
                              if (!fan.length) shuffle();
                              else setChoices(old => [...old, index]);
                            }}>
                            {catalog.deck.back ? <img draggable={false} alt="" src={catalog.deck.back} /> : <span aria-hidden="true">✧</span>}
                          </button>
                        ))}
                      </div>
                      <div className={styles.deckNav}>
                        {fan.length > 0 && <button type="button" aria-label="Предыдущие шесть карт" onClick={() => turn(-1)} disabled={busy || choices.length >= spread.positions.length}>‹</button>}
                        <button type="button" className={styles.drawButton} onClick={shuffle} disabled={busy || choices.length >= spread.positions.length}>
                          Перемешать
                          {fan.length > 0 && <small aria-live="polite">{page * 6 + 1}–{page * 6 + 6} из 78</small>}
                        </button>
                        {fan.length > 0 && <button type="button" aria-label="Следующие шесть карт" onClick={() => turn(1)} disabled={busy || choices.length >= spread.positions.length}>›</button>}
                      </div>
                    </div>
                    <div
                      className={styles.pickedCards}
                      role="list"
                      aria-label="Выбранные карты"
                    >
                      {Array.from(
                        { length: spread.positions.length },
                        (_, i) => (
                          <div
                            key={i}
                            role="listitem"
                            className={`${styles.pickedCard} ${
                              choices[i] !== undefined ? styles.picked : ''
                            }`}
                            aria-label={`${spread.positions[i]}: ${choices[i] !== undefined ? 'карта выбрана' : 'ожидает карты'}`}
                          >
                            <span>
                              {choices[i] !== undefined ? i + 1 : '✧'}
                            </span>
                            <small>{spread.positions[i]}</small>
                          </div>
                        )
                      )}
                    </div>
                    {choices.length > 0 && (
                      <button
                        className={styles.undoButton}
                        disabled={busy}
                        onClick={() => setChoices((old) => old.slice(0, -1))}
                      >
                        Вернуть последнюю
                      </button>
                    )}
                  </div>
                  <button
                    className={styles.primary}
                    disabled={
                      busy || choices.length !== spread.positions.length
                    }
                    onClick={draw}
                  >
                    {busy ? 'Сохраняем расклад…' : 'Сохранить и открыть расклад'}
                  </button>
                  <button
                    className={styles.backButton}
                    disabled={busy}
                    onClick={() => setPicking(false)}
                  >
                    ← К вопросу
                  </button>
                </>
              )}
            </section>
          ) : (
            <>
              <div className={styles.sectionHead}>
                <div>
                  <p className={styles.eyebrow}>НАЧНИ С ТОГО, ЧТО БЛИЖЕ</p>
                  <h2>О чём хочется спросить?</h2>
                </div>
                <span className={styles.categoryHint} aria-live="polite">
                  {category === 'all' ? 'Все темы' : catalog.categories.find((item) => item.id === category)?.title}
                </span>
              </div>
              <div
                className={styles.situationGrid}
                role="group"
                aria-label="Темы раскладов"
              >
                {[{ id: 'all', title: 'Любая тема' }, ...catalog.categories].map((c) => (
                  <button
                    key={c.id}
                    className={styles.situationCard}
                    aria-pressed={category === c.id}
                    onClick={() => setCategory(c.id)}
                  >
                    <span className={styles.situationGlyph} aria-hidden="true">{categoryGlyph[c.id] || '✧'}</span>
                    <strong>{c.title}</strong>
                    <small>{situationDescription[c.id] || 'Посмотри на тему с новой стороны'}</small>
                  </button>
                ))}
              </div>
              <div className={styles.spreadSection}>
                <div className={styles.spreadHead}>
                  <h2>Варианты расклада</h2>
                  <span>Листай варианты →</span>
                  <button onClick={() => setLibrary(true)}>Колода · 78 карт ↗</button>
                </div>
                <div className={styles.catalog} role="region" aria-label="Карусель раскладов" aria-roledescription="карусель">
                  {catalog.spreads
                    .filter((s) => category === 'all' || s.category === category)
                    .map((s) => (
                      <button
                        key={s.id}
                        onClick={() => selectSpread(s)}
                        aria-label={`${s.title}, ${
                          s.positions.length
                        } ${cardCount(s.positions.length)}`}
                      >
                        <span className={styles.sigil} aria-hidden="true">{categoryGlyph[s.category] || '✧'}</span>
                        <small>
                          {s.positions.length} {cardCount(s.positions.length)} ·{' '}
                          {s.positions.length === 1 ? '1–2' : '3–5'} мин
                        </small>
                        <h3>{s.title}</h3>
                        <p>{s.description}</p>
                        <span className={styles.enter}>Выбрать расклад →</span>
                      </button>
                    ))}
                </div>
              </div>
            </>
          )}
          {!spread && !reading && (
            <section className={styles.library}>
              <button
                onClick={() => setLibrary(!library)}
                aria-expanded={library}
              >
                Знакомство с колодой · все 78 карт {library ? '−' : '+'}
              </button>
              {library && (
                <>
                  <small>Иллюстрации Памелы Колман Смит · Чикаго, 1918. <a href="https://www.gutenberg.org/ebooks/43548">Источник ↗</a></small>
                  <label htmlFor="card-search">Найти карту</label>
                  <input
                    id="card-search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Например, Звезда"
                  />
                  <div className={styles.filters}>
                    <select aria-label="Масть" value={suit} onChange={e => setSuit(e.target.value)}>
                      {Object.entries({'':'Все карты',major:'Старшие арканы',wands:'Жезлы',cups:'Кубки',swords:'Мечи',pentacles:'Пентакли'}).map(([v,label])=><option value={v} key={v}>{label}</option>)}
                    </select>
                    {catalog.frames && <select aria-label="Позиция в раскладе" value={slot} onChange={e => setSlot(e.target.value)}>
                      {Object.keys(catalog.frames).map(v=><option key={v}>{v}</option>)}
                    </select>}
                  </div>
                  <div className={styles.meanings}>
                    {catalog.cards
                      .filter(c => !suit || c.suit === suit)
                      .filter((c) =>
                        c.name
                          .toLocaleLowerCase()
                          .includes(query.toLocaleLowerCase())
                      )
                      .map((c) => (
                        <details key={c.id}>
                          <summary>
                            {c.symbol} {c.name}
                          </summary>
                          {c.image&&<img loading="lazy" src={c.image} width="140" alt={c.name}/>}
                          <CardSource id={c.id} />
                          <h4>Прямое положение</h4>
                          <p>{c.upright}</p>
                          {c.practice && <p className={styles.lens}>{catalog.frames?.[slot]?.replace('{action}', c.practice)}</p>}
                          <h4>Перевёрнутое положение</h4>
                          <p>{c.reversed}</p>
                          {c.caution && <p className={styles.lens}>{catalog.frames?.[slot]?.replace('{action}', c.caution)}</p>}
                        </details>
                      ))}
                  </div>
                </>
              )}
            </section>
          )}
          <details className={styles.history}>
            <summary>Моя история · {history.length}</summary>
            {historyError && (
              <p>
                {historyError} <Link href="/auth/login">Войти</Link>
              </p>
            )}
            {!historyError && !history.length && (
              <p>
                Здесь появится твой первый расклад. Карты сохраняются
                автоматически.
              </p>
            )}
            <div>
              {history.map((r) => (
                <button
                  key={r.reading_id}
                  disabled={busy}
                  onClick={() => open(r)}
                >
                  <small>
                    {new Date(r.timestamp).toLocaleDateString('ru-RU')}
                  </small>
                  <strong>
                    {catalog.spreads.find((s) => s.id === r.spread_id)?.title ||
                      'Расклад'}
                  </strong>
                  <span>
                    {r.cards.length} {cardCount(r.cards.length)} · открыть →
                  </span>
                </button>
              ))}
            </div>
          </details>
        </>
      )}
      <footer className={styles.note}>
        Таро — символический инструмент для размышления. Решения о здоровье,
        деньгах и других людях опираются на реальные обстоятельства. Пока колода
        оформлена символами Mirastros; авторские иллюстрации будут добавлены
        позже.
      </footer>
      <nav className={styles.mobileDock} aria-label="Основная навигация">
        <Link href="/services" aria-label="Направления">
          <span aria-hidden="true">✧</span><small>Направления</small>
        </Link>
        <Link href="/services/lunar" aria-label="Календарь">
          <span aria-hidden="true">☾</span><small>Календарь</small>
        </Link>
        <Link className={styles.dockHome} href="/dashboard" aria-label="Главная">
          <span aria-hidden="true">⌂</span><small>Главная</small>
        </Link>
        <Link href="/history" aria-label="История">
          <span aria-hidden="true">▤</span><small>История</small>
        </Link>
        <Link href="/profile" aria-label="Профиль">
          <span aria-hidden="true">♙</span><small>Профиль</small>
        </Link>
      </nav>
    </main>
  );
}
