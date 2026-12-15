import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { endpoints } from './api';
import { useAuth } from './auth';
import { usePushInbox } from './usePushInbox';

type NotificationsContextValue = {
  unread: number;
  refresh: () => Promise<void>;
};

const NotificationsContext = createContext<NotificationsContextValue>({
  unread: 0,
  refresh: async () => undefined,
});

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { token, ready } = useAuth();
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(async () => {
    if (!token) {
      setUnread(0);
      return;
    }
    try {
      const result = await endpoints.summary(token);
      setUnread(result.unreadNotifications);
    } catch {
      // A failed count should never break navigation; the inbox shows its own error.
    }
  }, [token]);

  useEffect(() => {
    if (!ready) return;
    void refresh();
  }, [ready, refresh]);

  usePushInbox(refresh);
  const value = useMemo(() => ({ unread, refresh }), [unread, refresh]);

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications(): NotificationsContextValue {
  return useContext(NotificationsContext);
}
