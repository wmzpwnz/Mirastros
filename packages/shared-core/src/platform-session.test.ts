import {afterEach, expect, it, vi} from 'vitest'
import {createSession} from './platform-session'

afterEach(() => {vi.unstubAllGlobals()})
const user = {id:'a', full_name:'Ирина', subscription_tier:'freemium'}
const pair = {access_token:'first', refresh_token:'refresh'}
const credentials = {email:'test@example.com', password:'password'}

it('refreshes two expired requests once and preserves both bodies', async () => {
  const persist = vi.fn()
  const session = createSession('/api/', persist)
  const fetcher = vi.fn(async (path: string, init: RequestInit) => {
    if (path === '/api/auth/login') return Response.json({...pair,user})
    if (path === '/api/auth/refresh') return Response.json({access_token:'new',refresh_token:'next'})
    return (init.headers as Headers).get('authorization') === 'Bearer new'
      ? new Response(String(init.body)) : new Response('', {status:401})
  })
  vi.stubGlobal('fetch', fetcher)
  await session.login('login', credentials)
  const rows = await Promise.all(['a','b'].map(async body => (await session.request('/tarot', {method:'POST',body})).text()))
  expect(rows).toEqual(['a','b'])
  expect(fetcher.mock.calls.filter(([url]) => url.endsWith('/refresh'))).toHaveLength(1)
  expect(persist).toHaveBeenLastCalledWith({access_token:'new', refresh_token:'next'})
})

it('rejects late login after logout without persisting it', async () => {
  const persist = vi.fn()
  const session = createSession('/api',persist)
  vi.stubGlobal('fetch',async () => Response.json({...pair,user}))
  const pending = session.login('login',credentials)
  session.clear()
  await expect(pending).rejects.toThrow()
  await expect(session.request('/auth/me')).rejects.toThrow()
  expect(persist).not.toHaveBeenCalled()
})

it('requires a valid profile on restore', async () => {
  const session = createSession('/api')
  vi.stubGlobal('fetch',async () => Response.json({}))
  await expect(session.restore(pair)).rejects.toThrow()
  await expect(session.request('/auth/me')).rejects.toThrow()
})

it('uses provider evidence on social endpoints', async () => {
  const session = createSession('/api')
  const fetcher = vi.fn(async () => Response.json({...pair,user}))
  vi.stubGlobal('fetch',fetcher)
  await session.login('social/telegram',{init_data:'proof',timezone:'UTC'})
  await session.login('social/vk',{access_token:'vk',vk_id:'1',timezone:'UTC'})
  expect(fetcher).toHaveBeenCalledWith('/api/auth/social/telegram',expect.objectContaining({body:JSON.stringify({init_data:'proof',timezone:'UTC'})}))
  expect(fetcher).toHaveBeenCalledWith('/api/auth/social/vk',expect.objectContaining({body:JSON.stringify({access_token:'vk',vk_id:'1',timezone:'UTC'})}))
})
