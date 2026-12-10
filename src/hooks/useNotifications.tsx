// src/hooks/useNotifications.tsx
// Merkezi bildirim ve hata durumu bağlamı:
// Çıkış (logout) veya rol değişimi anında tüm aktif bildirimleri ve zamanlayıcıları temizler.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

interface NotificationContextValue {
  statusNotice: string | null;
  errorMessage: string | null;
  setStatusNotice: (message: string | null, autoDismissMs?: number) => void;
  setErrorMessage: (message: string | null) => void;
  clearNotice: () => void;
  clearError: () => void;
  clearAllNotifications: () => void;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [statusNotice, setStatusNoticeState] = useState<string | null>(null);
  const [errorMessage, setErrorMessageState] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const setStatusNotice = useCallback(
    (message: string | null, autoDismissMs?: number) => {
      clearTimer();
      setStatusNoticeState(message);
      if (message && autoDismissMs && autoDismissMs > 0 && typeof window !== 'undefined') {
        timerRef.current = window.setTimeout(() => {
          setStatusNoticeState(null);
          timerRef.current = null;
        }, autoDismissMs);
      }
    },
    [clearTimer]
  );

  const setErrorMessage = useCallback((message: string | null) => {
    setErrorMessageState(message);
  }, []);

  const clearNotice = useCallback(() => {
    clearTimer();
    setStatusNoticeState(null);
  }, [clearTimer]);

  const clearError = useCallback(() => {
    setErrorMessageState(null);
  }, []);

  const clearAllNotifications = useCallback(() => {
    clearTimer();
    setStatusNoticeState(null);
    setErrorMessageState(null);
  }, [clearTimer]);

  const value = useMemo<NotificationContextValue>(
    () => ({
      statusNotice,
      errorMessage,
      setStatusNotice,
      setErrorMessage,
      clearNotice,
      clearError,
      clearAllNotifications,
    }),
    [
      statusNotice,
      errorMessage,
      setStatusNotice,
      setErrorMessage,
      clearNotice,
      clearError,
      clearAllNotifications,
    ]
  );

  return (
    <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>
  );
}

export function useNotifications(): NotificationContextValue {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used inside NotificationProvider');
  }
  return ctx;
}
