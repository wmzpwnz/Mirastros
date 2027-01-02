import { initVKBridge, getVKAccessToken } from './vk'
import { createSession } from '@mirastros-universal/shared-core/platform-session'
import type { LaunchProof } from '@mirastros-universal/shared-core/platform-session'

export const session = createSession(process.env.NEXT_PUBLIC_API_URL || '/api')
export const authenticatedFetch = session.request

export async function launchProof(): Promise<LaunchProof> {
  await initVKBridge()
  const access_token = await getVKAccessToken()
  if (!access_token) throw Error('Подтвердите вход в VK')
  return {provider:'vk', access_token}
}
