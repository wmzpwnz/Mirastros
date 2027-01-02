'use client'
import Link from 'next/link'
import {useState} from 'react'
import rows from './collection.json'
import {editions} from './editions'
import css from './book.module.css'

const normalize = (s:string) => s.toLowerCase().replace(/ё/g,'е').trim()
export default function Index() {
  const [query, search] = useState('')
  const [edition, filter] = useState('')
  const results = rows.filter(r => (!edition || (edition==='tarot' ? r.school!=='miller' : r.school===edition)) &&
    normalize([r.label,r.entry,r.translation,r.original,editions[r.school].author].join(' ')).includes(normalize(query)))
  return <>
    <div className={css.tools}>
      <input type="search" aria-label="Поиск по тексту" placeholder="Например, мост или поезд" value={query} onChange={e=>search(e.target.value)}/>
      <select aria-label="Источник" value={edition} onChange={e=>filter(e.target.value)}>
        <option value="">Все издания</option>
        <option value="tarot">Таро · все младшие арканы</option>
        {Object.entries(editions).map(([id,e])=><option key={id} value={id}>{e.kind}</option>)}
      </select>
    </div>
    <p role="status">{results.length ? 'Найдено статей · '+results.length : 'Совпадений нет. Попробуйте другое слово или издание.'}</p>
    <nav className={css.grid}>{results.map(r=><Link key={r.id} prefetch={false} href={'/encyclopedia/v1/'+r.id}>
      <small>{editions[r.school].kind}</small><h2>{r.label}</h2>{r.entry}
    </Link>)}</nav>
  </>
}
