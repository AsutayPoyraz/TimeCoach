// src/hooks/useFocusLockdownBridge.ts
// Özellik 6: Canlı Sekme Koruması (visibilitychange milisaniye ölçümü) &
// Tarayıcı Eklentisi Köprüsü (window.postMessage + BroadcastChannel('timecoach_lockdown')).

import { useCallback, useEffect, useRef, useState } from 'react';
import type { DistractionTelemetryEvent } from '../types/timecoach';
import { listDistractionEvents, recordDistractionEvent } from '../lib/v2Service';

interface UseFocusLockdownBridgeParams {
  isRunning: boolean;
  sessionId: string;
  blockedSites: string[];
  syncSupabase?: boolean;
  onDistractionLogged?: (event: DistractionTelemetryEvent) => void;
}

export interface FocusLockdownBridgeState {
  extensionConnected: boolean;
  lastHeartbeatAt: string | null;
  recentTelemetry: DistractionTelemetryEvent[];
  awaySecondsTotal: number;
  pingExtension: () => void;
}

interface ExtensionPayload {
  type?: string;
  domain?: string;
  durationSec?: number;
}

export function useFocusLockdownBridge({
  isRunning,
  sessionId,
  blockedSites,
  syncSupabase = false,
  onDistractionLogged,
}: UseFocusLockdownBridgeParams): FocusLockdownBridgeState {
  const [extensionConnected, setExtensionConnected] = useState(false);
  const [lastHeartbeatAt, setLastHeartbeatAt] = useState<string | null>(null);
  const [recentTelemetry, setRecentTelemetry] = useState<DistractionTelemetryEvent[]>(() =>
    listDistractionEvents().slice(0, 8)
  );

  const leftTabAtRef = useRef<number | null>(null);
  const onLoggedRef = useRef(onDistractionLogged);
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    onLoggedRef.current = onDistractionLogged;
  }, [onDistractionLogged]);

  const broadcastLockdownState = useCallback(() => {
    const payload = {
      type: 'TIMECOACH_LOCKDOWN_STATUS',
      active: isRunning,
      sessionId,
      blockedSites,
      timestamp: Date.now(),
    };
    try {
      window.postMessage(payload, '*');
    } catch {
      // yoksay
    }
    try {
      channelRef.current?.postMessage(payload);
    } catch {
      // yoksay
    }
  }, [blockedSites, isRunning, sessionId]);

  const pingExtension = useCallback(() => {
    const ping = {
      type: 'TIMECOACH_HOST_PING',
      active: isRunning,
      blockedSites,
      timestamp: Date.now(),
    };
    try {
      window.postMessage(ping, '*');
      channelRef.current?.postMessage(ping);
    } catch {
      // yoksay
    }
  }, [blockedSites, isRunning]);

  // BroadcastChannel + window.postMessage protokolü
  useEffect(() => {
    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel('timecoach_lockdown');
      channelRef.current = bc;
    }

    const handleBridgeData = (rawData: unknown) => {
      if (!rawData || typeof rawData !== 'object') return;
      const data = rawData as ExtensionPayload;
      if (data.type === 'TIMECOACH_EXTENSION_PING' || data.type === 'TIMECOACH_EXTENSION_READY') {
        setExtensionConnected(true);
        setLastHeartbeatAt(new Date().toISOString());
        broadcastLockdownState();
      } else if (
        data.type === 'TIMECOACH_EXTENSION_EVENT' ||
        data.type === 'TIMECOACH_DISTRACTION_BLOCKED'
      ) {
        setExtensionConnected(true);
        setLastHeartbeatAt(new Date().toISOString());
        const domain =
          typeof data.domain === 'string' && data.domain.trim()
            ? data.domain.trim()
            : 'harici-sekme';
        const durationSec =
          typeof data.durationSec === 'number' && data.durationSec > 0
            ? Math.round(data.durationSec)
            : 5;
        void recordDistractionEvent(
          {
            sessionId,
            domain,
            durationSec,
            source: 'extension',
          },
          syncSupabase
        ).then((ev) => {
          setRecentTelemetry((prev) => [ev, ...prev].slice(0, 8));
          onLoggedRef.current?.(ev);
        });
      }
    };

    const onWindowMessage = (event: MessageEvent) => {
      handleBridgeData(event.data);
    };

    window.addEventListener('message', onWindowMessage);
    if (bc) {
      bc.onmessage = (event) => handleBridgeData(event.data);
    }

    broadcastLockdownState();

    return () => {
      window.removeEventListener('message', onWindowMessage);
      if (bc) {
        bc.close();
        if (channelRef.current === bc) {
          channelRef.current = null;
        }
      }
    };
  }, [broadcastLockdownState, sessionId, syncSupabase]);

  // Odak oturumu açıkken document.visibilitychange milisaniye takibi
  useEffect(() => {
    if (!isRunning) {
      leftTabAtRef.current = null;
      return;
    }

    const handleVisibility = () => {
      if (document.hidden || document.visibilityState === 'hidden') {
        leftTabAtRef.current = performance.now();
      } else if (leftTabAtRef.current !== null) {
        const elapsedMs = performance.now() - leftTabAtRef.current;
        leftTabAtRef.current = null;
        const durationSec = Math.max(1, Math.round(elapsedMs / 1000));
        void recordDistractionEvent(
          {
            sessionId,
            domain: 'sekme-ayrilisi',
            durationSec,
            source: 'visibility_api',
          },
          syncSupabase
        ).then((ev) => {
          setRecentTelemetry((prev) => [ev, ...prev].slice(0, 8));
          onLoggedRef.current?.(ev);
        });
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isRunning, sessionId, syncSupabase]);

  const awaySecondsTotal = recentTelemetry
    .filter((e) => e.sessionId === sessionId)
    .reduce((sum, e) => sum + e.durationSec, 0);

  return {
    extensionConnected,
    lastHeartbeatAt,
    recentTelemetry,
    awaySecondsTotal,
    pingExtension,
  };
}
