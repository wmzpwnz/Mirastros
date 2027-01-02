/**
 * Authentication Context
 * 
 * Manages user authentication state and provides authentication methods
 * including biometric authentication support
 */

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { SecureStorageService } from '../services/secureStorage';
import { BiometricAuthService, BiometricCapabilities } from '../services/biometricAuth';

import type { Profile as User } from '@mirastros-universal/shared-core/platform-session';
import { session, clearCredentials } from '../services/api';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  biometricCapabilities: BiometricCapabilities | null;
  isBiometricEnabled: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginWithBiometric: () => Promise<void>;
  register: (fullName: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  enableBiometric: () => Promise<void>;
  disableBiometric: () => Promise<void>;
  checkAuthStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [biometricCapabilities, setBiometricCapabilities] = useState<BiometricCapabilities | null>(null);
  const [isBiometricEnabled, setIsBiometricEnabled] = useState(false);

  useEffect(() => {
    initializeAuth();
  }, []);

  const initializeAuth = async () => {
    try {
      // Check biometric capabilities
      const capabilities = await BiometricAuthService.checkCapabilities();
      setBiometricCapabilities(capabilities);

      // Check if biometric is enabled
      const biometricEnabled = await SecureStorageService.isBiometricEnabled();
      setIsBiometricEnabled(biometricEnabled);

      // Check for stored auth token
      if (!biometricEnabled) await checkAuthStatus();
    } catch (error) {
      console.error('Error initializing auth:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const checkAuthStatus = async () => {
    const access_token = await SecureStorageService.getAuthToken();
    const refresh_token = await SecureStorageService.getRefreshToken();
    if (!access_token || !refresh_token) return;
    if (await SecureStorageService.isBiometricEnabled()) {
      const result = await BiometricAuthService.authenticateForLogin();
      if (!result.success) throw Error('Вход не подтверждён');
    }
    setUser(await session.restore({access_token, refresh_token}));
  };

  const logout = async () => {
    setUser(null);
    setIsBiometricEnabled(false);
    await clearCredentials();
  };

  const login = async (email: string, password: string) => {
    await logout();
    const result = await session.login('login', {email: email.trim(), password});
    setUser(result.user);
  };

  const loginWithBiometric = async () => {
    if (!isBiometricEnabled || !await SecureStorageService.getRefreshToken() ||
        !await SecureStorageService.getAuthToken()) throw Error('Войдите по паролю');
    await checkAuthStatus();
  };

  const register = async (fullName: string, email: string, password: string) => {
    await logout();
    const result = await session.login('register', {
      email: email.trim(), password, full_name: fullName.trim(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    });
    setUser(result.user);
  };

  const enableBiometric = async () => {
    try {
      if (!biometricCapabilities?.isAvailable) {
        throw new Error('Biometric authentication is not available');
      }

      // Authenticate to confirm user identity
      const result = await BiometricAuthService.authenticate(
        'Authenticate to enable biometric login',
        'Cancel'
      );

      if (!result.success) {
        throw new Error(result.error || 'Authentication failed');
      }

      // Enable biometric
      await SecureStorageService.setBiometricEnabled(true);
      setIsBiometricEnabled(true);
    } catch (error) {
      console.error('Error enabling biometric:', error);
      throw error;
    }
  };

  const disableBiometric = async () => {
    try {
      // Authenticate to confirm user identity
      const result = await BiometricAuthService.authenticate(
        'Authenticate to disable biometric login',
        'Cancel'
      );

      if (!result.success) {
        throw new Error(result.error || 'Authentication failed');
      }

      // Disable biometric
      await SecureStorageService.setBiometricEnabled(false);
      setIsBiometricEnabled(false);
    } catch (error) {
      console.error('Error disabling biometric:', error);
      throw error;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        biometricCapabilities,
        isBiometricEnabled,
        login,
        loginWithBiometric,
        register,
        logout,
        enableBiometric,
        disableBiometric,
        checkAuthStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
