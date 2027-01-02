import { initVKBridge, getVKUserInfo, getVKAccessToken } from './vk'
import { createSession } from '@mirastros-universal/shared-core/platform-session'
export type { AuthResponse } from '@mirastros-universal/shared-core/platform-session'

const session = createSession(process.env.NEXT_PUBLIC_API_URL || '/api')
export const authenticatedFetch = session.request
export const clearAuth = session.clear

export async function authenticateWithVK() {
  await initVKBridge()
  const user = await getVKUserInfo()
  const access_token = await getVKAccessToken()
  if (!access_token) throw Error('Подтвердите вход в VK')
  return session.login('social/vk', {
    access_token,
    vk_id: String(user.id),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  })
}
