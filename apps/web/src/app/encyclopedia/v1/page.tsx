import Link from 'next/link'
import Index from './Index'
import css from './book.module.css'
export const metadata = {title:'Энциклопедия образов · Mirastros · редакция 1'}
export default function Library() {
  return <main className={css.book}>
    <Link href="/methods/v1">‹ Методики Мирастрос</Link>
    <header><small>✦ &nbsp; Библиотека · I &nbsp; ✦</small>
      <h1>Энциклопедия образов</h1>
      <p>Найдите образ из сна или расклада и прочитайте, как его описывает источник. Историческая трактовка не предсказывает события.</p>
    </header>
    <Index />
  </main>
}
