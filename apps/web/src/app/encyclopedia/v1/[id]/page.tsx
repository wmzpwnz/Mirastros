import {notFound} from 'next/navigation'
import Link from 'next/link'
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
  const related=rows.filter(r=>r.id!==id && r.label===row.label)
  return <main className={css.book}>
    <Link href="/encyclopedia/v1">‹ Все образы</Link>
    <header><small>{edition.kind} · Редакция I</small><h1>{row.label}</h1>{row.entry}</header>
    <article>
      <small>Перевод Mirastros · редакция 1</small>
      <blockquote>{row.translation}</blockquote>
      <small>Оригинал</small><p lang="en">{row.original}</p>
      <h2>{edition.author}</h2><p>{edition.title}</p>
      <a href={row.source} rel="noreferrer">Открыть источник ↗</a>
      <p>{row.school==='miller' ? 'Это историческая трактовка автора. Она не устанавливает фактов о вашем будущем или здоровье.' : 'Здесь приведено описание изображения. Его смысл в раскладе зависит от вопроса и позиции карты.'}</p>
      <small>Как сослаться</small>
      <p>Mirastros. «{row.label}». {row.entry}. Энциклопедия образов, ред. 1. <Link href={'/encyclopedia/v1/'+row.id}>Постоянная ссылка</Link></p>
    </article>
    {related.length>0 && <><h2>Этот образ в других статьях</h2>
      <nav className={css.grid}>{related.map(r=><Link href={'/encyclopedia/v1/'+r.id} key={r.id}>
        <small>{editions[r.school].kind}</small><p>{r.entry}</p></Link>)}</nav></>}
  </main>
}
