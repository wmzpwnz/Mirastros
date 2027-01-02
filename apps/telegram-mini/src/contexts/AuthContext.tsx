'use client'

/**
 * Authentication context for Telegram Mini App
 */
import React, { createContext, useContext, useEffect, useState } from 'react'
import {
  authenticateWithTelegram,
  clearAuth,
  AuthResponse,
} from '../lib/auth'

interface AuthContextType {
  auth: AuthResponse | null
  isLoading: boolean
  isAuthenticated: boolean
  login: () => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [auth, setAuth] = useState<AuthResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    // Never reuse another host account's session on a new launch.
    try {
      for (const key of ['access_token', 'refresh_token', 'user']) localStorage.removeItem(key)
    } catch { /* Storage can be disabled in embedded browsers. */ }
    void login()
    return clearAuth
  }, [])

  const login = async () => {
    setIsLoading(true)
    try {
      const authData = await authenticateWithTelegram()
      if (authData) {
        setAuth(authData)
      }
    } catch (error) {
      console.error('Login error:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const logout = () => {
    clearAuth()
    setAuth(null)
  }

  return (
    <AuthContext.Provider
      value={{
        auth,
        isLoading,
        isAuthenticated: auth !== null,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
