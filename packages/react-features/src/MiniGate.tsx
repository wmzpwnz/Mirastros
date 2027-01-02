'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { UnlinkedAccount } from '@mirastros-universal/shared-core/platform-session'
import type { AuthResponse, LaunchProof, createSession } from '@mirastros-universal/shared-core/platform-session'
import styles from './gate.module.css'

type Props = {
  host: 'VK' | 'Telegram'
  launch: () => Promise<LaunchProof>
  session: ReturnType<typeof createSession>
  children: ReactNode
}
type State = 'loading' | 'choice' | 'credentials' | 'confirm' | 'new' | 'error' | 'signedOut'
const Context = createContext<{
  auth: AuthResponse; isAuthenticated: boolean; isLoading: boolean
  logout: () => void; login: () => Promise<void>
} | null>(null)

export function useAuth() {
  const value = useContext(Context)
  if (!value) throw Error('Missing MiniGate')
  return value
}

export function MiniGate({host, launch, session, children}: Props) {
  const [step, go] = useState<State>('loading')
  const [auth, enter] = useState<AuthResponse>()
  const [candidate, identify] = useState<AuthResponse>()
  const [busy, wait] = useState(false)
  const [error, tell] = useState('')
  const proof = useRef<LaunchProof>()
  const generation = useRef(0)

  const resume = useCallback(async () => {
    const id = ++generation.current
    session.clear()
    proof.current = undefined
    enter(undefined)
    identify(undefined)
    tell('')
    go('loading')
    try {
      const evidence = await launch()
      if (id !== generation.current) return
      proof.current = evidence
      const result = await session.login('social/resume', evidence)
      if (id === generation.current) enter(result)
    } catch (reason) {
      if (id === generation.current) go(reason instanceof UnlinkedAccount ? 'choice' : 'error')
    }
  }, [launch,session])

  useEffect(() => {
    try {
      for (const key of host === 'VK' ? ['mirastros_vk_auth'] : ['access_token','refresh_token','user']) {
        localStorage.removeItem(key)
      }
    } catch { /* Embedded storage may be disabled. */ }
    void resume()
    return () => { generation.current++; session.clear() }
  }, [resume, session, host])

  function leave(next: State) {
    generation.current++
    session.clear()
    identify(undefined)
    enter(undefined)
    tell('')
    go(next)
    if (next === 'signedOut') proof.current = undefined
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const evidence = proof.current
    if (busy || !evidence) return
    const id = generation.current
    wait(true)
    tell('')
    try {
      if (step === 'credentials') {
        const form = new FormData(event.currentTarget)
        const result = await session.login('login', {
          email: String(form.get('email')).trim(), password: String(form.get('password'))
        })
        if (generation.current !== id) return
        identify(result)
        go('confirm')
      } else if (step === 'confirm' && candidate) {
        const response = await session.request('/auth/social/link', {method:'POST', body: JSON.stringify(evidence)})
        if (!response.ok || (await response.json()).id !== candidate.user.id) throw Error()
        if (id === generation.current) await resume()
      } else if (step === 'new') {
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
        const result = evidence.provider === 'telegram'
          ? await session.login('social/telegram', {init_data:evidence.init_data, timezone})
          : await session.login('social/vk', {access_token:evidence.access_token, timezone})
        if (id === generation.current) enter(result)
      }
    } catch {
      if (generation.current === id) tell(step === 'credentials'
        ? 'Вход не выполнен. Проверьте почту, пароль и подключение.'
        : 'Не удалось подтвердить профиль. Откройте приложение заново и проверьте привязку.')
    } finally {
      wait(false)
    }
  }

  if (auth) return <Context.Provider value={{auth, isLoading:false, isAuthenticated:true,
    login: resume, logout: () => leave('signedOut')}}>{children}</Context.Provider>

  return <main className={styles.sky}>
    <form className={styles.panel} onSubmit={submit} aria-busy={busy}>
      <div className={styles.seal} aria-hidden>✦</div>
      <small>MIRASTROS · {host}</small>
      {step === 'loading' && <p role="status">Проверяем привязку…</p>}
      {step === 'error' && <><h1>Нужен вход через {host}</h1>
        <p>Откройте Мирастрос внутри {host} и подтвердите вход.</p>
        <button type="button" onClick={resume}>Повторить вход</button></>}
      {step === 'signedOut' && <><h1>Вы вышли из профиля</h1>
        <button type="button" onClick={resume}>Войти через {host}</button></>}
      {step === 'choice' && <><h1>Уже знакомы?</h1>
        <p>Если вы были на сайте, войдите в свой профиль. Здесь появятся ваши расклады и история вопросов.</p>
        <button type="button" onClick={() => go('credentials')}>У меня есть профиль</button>
        <button type="button" onClick={() => go('new')}>Я здесь впервые</button></>}
      {step === 'credentials' && <><h1>Профиль Мирастрос</h1>
        <label>Почта<input name="email" type="email" autoComplete="username" required /></label>
        <label>Пароль<input name="password" type="password" autoComplete="current-password" required /></label>
        <button disabled={busy}>Войти</button></>}
      {step === 'confirm' && candidate && <><h1>Связать с {host}?</h1>
        <p>{candidate.user.full_name}<br/>{candidate.user.email}</p>
        <p>С этого аккаунта {host} можно будет открывать профиль и личную историю без пароля.</p>
        <button disabled={busy}>Подтвердить привязку</button></>}
      {step === 'new' && <><h1>Создать профиль?</h1>
        <p>Новый профиль будет связан с {host}. История другого профиля останется отдельно.</p>
        <button disabled={busy}>Создать профиль</button></>}
      {error && <p role="alert">{error}</p>}
      {['credentials','confirm','new'].includes(step) &&
        <button type="button" disabled={busy} onClick={() => leave('choice')}>Назад</button>}
    </form>
  </main>
}
