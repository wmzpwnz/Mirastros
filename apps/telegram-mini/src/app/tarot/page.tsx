'use client'
import Link from 'next/link'
import { RitualPanel } from '@mirastros-universal/react-features/RitualPanel'
import { useAuth } from '../../contexts/AuthContext'
import { authenticatedFetch } from '../../lib/auth'

export default function TarotPage() {
  const {auth, isLoading, login} = useAuth()
  if (isLoading) return <p role="status">Проверяем вход…</p>
  if (!auth) return <main className="p-6"><Link href="/">‹ Главная</Link>
    <p>Для сохранения расклада нужен вход через приложение.</p>
    <button onClick={login}>Повторить вход</button></main>
  return <RitualPanel key={auth.user.id} request={authenticatedFetch} />
}
