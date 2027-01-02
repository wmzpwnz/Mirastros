import './globals.css'
import type { Metadata } from 'next'
import { AuthProvider } from '../contexts/AuthContext'


export const metadata: Metadata = {
  title: 'Mirastros - VK Mini App',
  description: 'Мистический AI-оракул для эзотерических услуг',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="ru">
      <body>
        <AuthProvider>
          {children}
        </AuthProvider>
      </body>
    </html>
  )
}
