import {notFound} from 'next/navigation'
import Link from 'next/link'
import cards from '../cards.json'
import rows from '../collection.json'
import {editions} from '../editions'
import css from '../book.module.css'
export const dynamicParams = false
export function generateStaticParams() {return rows.map(({id})=>({id}))}
type Props = {params:Promise<{id:string}>}
export async function generateMetadata({params}:Props) {
  const {id} = await params
  const row=rows.find(r=>r.id===id)
  return {title:row ? row.label+' · '+row.entry+' · Mirastros' : 'Энциклопедия'}
}
export default async function Article({params}:Props) {
  const {id}=await params
  const row=rows.find(r=>r.id===id)
  if(!row) notFound()
  const edition=editions[row.school]
  const card = Object.entries(cards).find(([,slug])=>slug===id)?.[0]
  const [,name] = row.entry.split(' · ')
  const related=rows.filter(r=>r.id!==id && r.label===row.label)
  return <main className={css.book}>
    <Link href="/encyclopedia/v1">‹ Все образы</Link>
    <header className={card ? css.plate : undefined}>
      {card && <a href={`/cards/smith1918/${card}.jpg`} target="_blank" rel="noopener noreferrer"
        aria-label={`Рассмотреть карту «${name}» в полном размере`}>
        <img src={`/cards/smith1918/${card}.jpg`} alt={name} width="124" />
      </a>}
      <div>
        <small>{card ? (Number(card)<22 ? 'Старший аркан' : 'Младший аркан') : edition.kind} · Редакция I</small>
        <h1>{card ? name : row.label}</h1>
        {card ? <><p>Образ · {row.label}</p>
          <a className={css.credit} href="https://www.gutenberg.org/ebooks/43548" rel="noreferrer">
            Иллюстрация Памелы Колман Смит · 1918
          </a></> : row.entry}
      </div>
    </header>
    <article>
      <small>Перевод Mirastros · редакция 1</small>
      <blockquote>{row.translation}</blockquote>
      <small>Оригинал</small><p lang="en">{row.original}</p>
      <h2>{edition.author}</h2><p>{edition.title}</p>
      <a href={row.source} rel="noreferrer">Открыть источник</a>
      <p>{row.school==='miller' ? 'Это историческая трактовка автора. Она не устанавливает фактов о вашем будущем или здоровье.' : 'Это фрагмент книги о символике карты. Толкование в раскладе Mirastros зависит от вопроса и позиции карты.'}</p>
      {card === '8' && <p>В этом издании Сила имеет номер VIII, а Справедливость — XI. В описании Силы автор упоминает Иерофанта. На иллюстрациях знак бесконечности также виден над головой Мага.</p>}
      <small>Как сослаться</small>
      <p>Mirastros. «{row.label}». {row.entry}. Энциклопедия образов, ред. 1. <Link href={'/encyclopedia/v1/'+row.id}>Постоянная ссылка</Link></p>
    </article>
    {related.length>0 && <><h2>Этот образ в других статьях</h2>
      <nav className={css.grid}>{related.map(r=><Link href={'/encyclopedia/v1/'+r.id} key={r.id}>
        <small>{editions[r.school].kind}</small><p>{r.entry}</p></Link>)}</nav></>}
  </main>
}
