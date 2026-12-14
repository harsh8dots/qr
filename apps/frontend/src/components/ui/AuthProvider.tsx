'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  apiClient,
  refreshSessionSingleFlight,
  registerUnauthorizedHandler,
  setAccessToken,
} from '@/lib/api-client';
import type {
  AuthSessionPayload,
  AuthUser,
  SubscriptionInfo,
  UsageInfo,
  UserEntitlementsDto,
} from '@/types/api';

interface AuthContextValue {
  user: AuthUser | null;
  subscription: SubscriptionInfo | null;
  usage: UsageInfo | null;
  entitlements: UserEntitlementsDto | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<AuthSessionPayload>;
  register: (fullName: string, email: string, password: string) => Promise<AuthSessionPayload>;
  loginWithGoogle: (idToken: string) => Promise<AuthSessionPayload>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionInfo | null>(null);
  const [usage, setUsage] = useState<UsageInfo | null>(null);
  const [entitlements, setEntitlements] = useState<UserEntitlementsDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const applySession = useCallback((payload: AuthSessionPayload) => {
    setAccessToken(payload.accessToken);
    setUser(payload.user);
    setSubscription(payload.subscription);
    setUsage(payload.usage);
    setEntitlements(payload.entitlements ?? null);
  }, []);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setSubscription(null);
    setUsage(null);
    setEntitlements(null);
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(clearSession);

    let mounted = true;
    (async () => {
      try {
        const session = await refreshSessionSingleFlight<AuthSessionPayload>();
        if (mounted) {
          if (session) {
            applySession(session);
          } else {
            clearSession();
          }
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [applySession, clearSession]);

  const login = useCallback(
    async (email: string, password: string) => {
      const session = await apiClient.post<AuthSessionPayload>(
        '/auth/login',
        { email, password },
        true
      );
      applySession(session);
      return session;
    },
    [applySession]
  );

  const register = useCallback(
    async (fullName: string, email: string, password: string) => {
      const session = await apiClient.post<AuthSessionPayload>(
        '/auth/register',
        { fullName, email, password },
        true
      );
      applySession(session);
      return session;
    },
    [applySession]
  );

  const loginWithGoogle = useCallback(
    async (idToken: string) => {
      const session = await apiClient.post<AuthSessionPayload>(
        '/auth/google',
        { idToken },
        true
      );
      applySession(session);
      return session;
    },
    [applySession]
  );

  const logout = useCallback(async () => {
    try {
      await apiClient.post('/auth/logout', {}, true);
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const refreshProfile = useCallback(async () => {
    const data = await apiClient.get<{
      user: AuthUser;
      subscription: SubscriptionInfo | null;
      usage: UsageInfo;
      entitlements: UserEntitlementsDto;
    }>('/auth/me');
    setUser(data.user);
    setSubscription(data.subscription);
    setUsage(data.usage);
    setEntitlements(data.entitlements ?? null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        subscription,
        usage,
        entitlements,
        isLoading,
        login,
        register,
        loginWithGoogle,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
