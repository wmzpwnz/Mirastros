'use client'
import {cards} from './cardArt'
import Link from 'next/link'
import {useRitual} from './useRitual'
import styles from './ritual.module.css'

function cardUrl(index: number) {
  const item = cards[index]
  return typeof item === 'object' ? item.default.src : undefined
}

export function RitualPanel({request}: {request: Parameters<typeof useRitual>[0]}) {
  const r = useRitual(request, () => crypto.randomUUID())
  const {result, spread} = r
  return <main className={styles.sky}>
    <header><Link href="/">‹ Главная</Link><strong>Таро</strong>
      <span>Мирастрос</span></header>
    {result ? <section key={result.reading_id}>
      <h1>{result.question || r.spreads.find(s => s.id === result.spread_id)?.title || 'Расклад'}</h1>
      <p>{result.interpretation}</p>
      {result.cards.map(c => <article key={c.id}>
        <img src={cardUrl(c.id)} alt={c.name} loading="lazy"
          style={{transform: c.reversed ? 'rotate(180deg)' : undefined}} />
        <small>{c.position}</small>
        <h2>{c.name}{c.reversed && ' · перевёрнутая'}</h2>
        <p>{c.interpretation}</p>
      </article>)}
      <footer><button onClick={() => r.start()}>Новый расклад</button>
        <button onClick={() => r.start(result)}>Продолжить вопрос</button></footer>
    </section> : !spread ? <section aria-live="polite">
      {r.error ? <><p>{r.error}</p><button onClick={r.reload}>Повторить</button></> : 'Открываем колоду…'}
    </section> : <section>
      <fieldset disabled={r.busy}>
        {r.parent && <button onClick={() => r.start()}>Отменить продолжение · {r.parent.question || 'Карта дня'}</button>}
        <select aria-label="Расклад" value={spread.id} onChange={e => r.change(e.target.value)}>
          {r.spreads.map(s => <option key={s.id} value={s.id}>{s.title} · {s.positions.length}</option>)}
        </select>
        <p>{spread.description}</p>
        {spread.id !== 'daily' && <input aria-label="Вопрос" placeholder="Что вас волнует?" value={r.question}
          maxLength={1000} onChange={e => r.ask(e.target.value)} />}
        <small aria-live="polite">{r.choices.length} из {spread.positions.length} · {spread.positions[r.choices.length] || 'Можно открыть'}</small>
        <div className={styles.deck}>
          {Array.from({length:78}, (_, i) => <button key={i} aria-label={'Карта ' + (i+1)}
            aria-pressed={r.choices.includes(i)} onClick={() => r.pick(i)}>
            {r.choices.includes(i) ? r.choices.indexOf(i)+1 : '✧'}
          </button>)}
        </div>
        {r.error && <p role="alert">{r.error}</p>}
        <button className={styles.open} disabled={!r.ready} onClick={r.submit}>{r.busy ? 'Открываем…' : 'Открыть расклад'}</button>
      </fieldset>
    </section>}
    {!result && r.history.length > 0 && <details>
      <summary>Мои расклады · {r.history.length}</summary>
      {r.history.map(h => <button disabled={r.busy} key={h.reading_id} onClick={() => r.show(h)}>
        {new Date(h.timestamp).toLocaleDateString('ru')} · {h.question || h.cards.map(c => c.name).join(', ')}
      </button>)}
    </details>}
  </main>
}
