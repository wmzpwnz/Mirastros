import { createSession } from '@mirastros-universal/shared-core/platform-session'
import type { LaunchProof } from '@mirastros-universal/shared-core/platform-session'

export const session = createSession(process.env.NEXT_PUBLIC_API_URL || '/api')
export const authenticatedFetch = session.request

export async function launchProof(): Promise<LaunchProof> {
  const {default: sdk} = await import('@twa-dev/sdk')
  if (!sdk.initData) throw Error('Откройте приложение в Telegram')
  sdk.ready()
  sdk.expand()
  return {provider:'telegram', init_data:sdk.initData}
}
