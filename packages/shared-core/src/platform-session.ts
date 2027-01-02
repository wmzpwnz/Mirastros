// Shared transport for native and embedded clients. No DOM storage or platform SDK.
import type {components, paths} from './api.generated'

type Schema = components['schemas']
export type Tokens = Schema['Token']
export type AuthResponse = Schema['AuthResponse']
export type Profile = AuthResponse['user']
export type LaunchProof = Schema['AccountLinkRequest'] & (
  {provider: 'telegram'; init_data: string} | {provider: 'vk'; access_token: string}
)
type Body<K extends keyof paths> = paths[K]['post'] extends {
  requestBody: {content: {'application/json': infer T}}
} ? T : never
type Login = {
  login: Body<'/auth/login'>
  register: Body<'/auth/register'>
  'social/resume': Body<'/auth/social/resume'> & LaunchProof
  'social/telegram': Body<'/auth/social/telegram'> & {init_data: string}
  'social/vk': Body<'/auth/social/vk'> & {access_token: string}
}
export class UnlinkedAccount extends Error {}
function validTokens(t: Tokens) {
  return typeof t?.access_token === 'string' && !!t.access_token && typeof t.refresh_token === 'string' && !!t.refresh_token
}
function profile(p: Profile) {
  if (!p?.id || !p.full_name || !p.subscription_tier) throw Error('Не удалось получить профиль')
  return p
}
export function createSession(base: string, persist?: (tokens: Tokens) => Promise<void>) {
  let tokens: Tokens | null = null
  let generation = 0
  let pending: Promise<void> | undefined
  function clear() {
    generation++
    tokens = null
    pending = undefined
  }
  function check(id: number) {
    if (generation !== id) throw Error('Сеанс завершён')
  }
  async function send(path: string, options: RequestInit, token?: string) {
    if (!base || !path.startsWith('/') || path.startsWith('//')) throw Error('Проверьте адрес сервера')
    const headers = new Headers(options.headers)
    if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
    if (token) headers.set('Authorization', 'Bearer ' + token)
    return fetch(base.replace(/\/$/, '') + path, {...options, headers})
  }
  async function post(path: string, body: object) {
    const res = await send('/auth/' + path, {method: 'POST', body: JSON.stringify(body)})
    if (path === 'social/resume' && res.status === 409 &&
        (await res.json()).detail === 'account_not_linked') throw new UnlinkedAccount()
    if (!res.ok) throw Error(res.status === 401 ? 'Проверьте данные для входа' : 'Не удалось войти. Повторите попытку.')
    const result = await res.json()
    if (!validTokens(result)) throw Error('Сервер не подтвердил сеанс')
    return result
  }
  async function login<K extends keyof Login>(method: K, data: Login[K]): Promise<AuthResponse> {
    clear()
    const id = generation
    const result: AuthResponse = await post(method, data)
    check(id)
    profile(result.user)
    const pair = {access_token: result.access_token, refresh_token: result.refresh_token}
    await persist?.(pair)
    check(id)
    tokens = pair
    return result
  }
  async function refresh(id: number, previous: Tokens) {
    const next: Tokens = await post('refresh', {refresh_token: previous.refresh_token})
    check(id)
    await persist?.(next)
    check(id)
    tokens = next
  }
  async function request(path: string, options: RequestInit = {}) {
    const id = generation
    const before = tokens
    if (!before) throw Error('Войдите в аккаунт')
    const response = await send(path, options, before.access_token)
    check(id)
    if (response.status !== 401) return response
    if (tokens === before) {
      pending ??= refresh(id, before).finally(() => { if (id === generation) pending = undefined })
      await pending
    }
    check(id)
    if (!tokens) throw Error('Сеанс завершён')
    const retry = await send(path, options, tokens.access_token)
    check(id)
    return retry
  }
  async function restore(saved: Tokens): Promise<Profile> {
    clear()
    const id = generation
    if (!validTokens(saved)) throw Error('Войдите в аккаунт')
    tokens = saved
    try {
      const result = await request('/auth/me')
      if (!result.ok) throw Error('Войдите повторно')
      const user = profile(await result.json())
      check(id)
      return user
    } catch (error) {
      if (id === generation) clear()
      throw error
    }
  }
  return {login, restore, request, clear}
}
