import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { api, setToken, type SessionUser, type Wallet } from './api';

type SessionValue = {
  user: SessionUser | null;
  wallet: Wallet | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshWallet: () => Promise<void>;
};

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshWallet = useCallback(async () => {
    try {
      setWallet(await api<Wallet>('/wallet'));
    } catch {
      setWallet(null);
    }
  }, []);

  useEffect(() => {
    setLoading(false);
  }, []);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const data = await api<{ user: SessionUser; token: string; mfaRequired?: boolean }>('/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      if (data.mfaRequired) {
        throw new Error('Owner accounts sign in through the admin portal.');
      }
      setToken(data.token);
      setUser(data.user);
      await refreshWallet();
    },
    [refreshWallet]
  );

  const signOut = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    setToken(null);
    setUser(null);
    setWallet(null);
  }, []);

  const value = useMemo<SessionValue>(
    () => ({ user, wallet, loading, signIn, signOut, refreshWallet }),
    [user, wallet, loading, signIn, signOut, refreshWallet]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error('useSession must be used inside a SessionProvider');
  }
  return context;
}
