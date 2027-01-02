import { createSession } from '@mirastros-universal/shared-core/platform-session'
export type { AuthResponse } from '@mirastros-universal/shared-core/platform-session'

const session = createSession(process.env.NEXT_PUBLIC_API_URL || '/api')
export const authenticatedFetch = session.request
export const clearAuth = session.clear

export async function authenticateWithTelegram() {
  const {default: sdk} = await import('@twa-dev/sdk')
  if (!sdk.initData) throw Error('Откройте приложение в Telegram')
  sdk.ready()
  return session.login('social/telegram', {
    init_data: sdk.initData,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  })
}
