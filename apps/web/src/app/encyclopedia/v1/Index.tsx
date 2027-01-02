'use client'
import Link from 'next/link'
import {useState} from 'react'
import cards from './cards.json'
import rows from './collection.json'
import {editions} from './editions'
import css from './book.module.css'

const byArticle = new Map<string, number>(Object.entries(cards).map(([id, slug])=>[slug, Number(id)]))
function matchesEdition(filter:string, row:typeof rows[number]) {
  const id = byArticle.get(row.id)
  switch (filter) {
    case '': return true
    case 'tarot': return id !== undefined
    case 'major': return id !== undefined && id < 22
    case 'minor': return id !== undefined && id >= 22
    default: return row.school === filter
  }
}

const normalize = (s:string) => s.toLowerCase().replace(/ё/g,'е').trim()
export default function Index() {
  const [query, search] = useState('')
  const [edition, filter] = useState('')
  const results = rows.filter(r => matchesEdition(edition,r) &&
    normalize([r.label,r.entry,r.translation,r.original,editions[r.school].author].join(' ')).includes(normalize(query)))
  if (edition && edition !== 'miller') {
    results.sort((a,b) => (byArticle.get(a.id) ?? 78) - (byArticle.get(b.id) ?? 78))
  }
  return <>
    <div className={css.tools}>
      <input type="search" aria-label="Поиск по тексту" placeholder="Например, мост или поезд" value={query} onChange={e=>search(e.target.value)}/>
      <select aria-label="Источник" value={edition} onChange={e=>filter(e.target.value)}>
        <option value="">Все издания</option>
        <option value="tarot">Таро · вся колода</option>
        <option value="major">Старшие арканы</option>
        <option value="minor">Младшие арканы</option>
        {Object.entries(editions).map(([id,e])=><option key={id} value={id}>{e.kind}</option>)}
      </select>
    </div>
    <p role="status">{results.length ? 'Найдено статей · '+results.length : 'Совпадений нет. Попробуйте другое слово или издание.'}</p>
    <nav className={css.grid}>{results.map(r=>{
      const id = byArticle.get(r.id)
      return <Link key={r.id} prefetch={false} href={'/encyclopedia/v1/'+r.id}>
        {id !== undefined ? <div className={css.preview}>
          <img loading="lazy" alt="" width="58" src={'/cards/smith1918/'+id+'.jpg'} />
          <div><small>{id<22 ? 'Старший аркан · '+id : 'Младший аркан'}</small>
            <h2>{r.entry.split(' · ')[1]}</h2>{r.label}
          </div>
        </div> : <><small>{editions[r.school].kind}</small><h2>{r.label}</h2>{r.entry}</>}
      </Link>
    })}</nav>
  </>
}
