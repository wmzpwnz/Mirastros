'use client'
import type { ReactNode } from 'react'
import { MiniGate } from '@mirastros-universal/react-features/MiniGate'
import { session, launchProof } from '../lib/auth'

export { useAuth } from '@mirastros-universal/react-features/MiniGate'

export function AuthProvider({children}: {children: ReactNode}) {
  return <MiniGate host="Telegram" session={session} launch={launchProof}>{children}</MiniGate>
}
