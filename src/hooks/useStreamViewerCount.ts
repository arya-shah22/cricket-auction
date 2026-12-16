import { useEffect, useMemo, useState } from 'react';
import { getSupabaseClient, isSupabaseConfigured } from '../services/supabaseClient';

interface UseStreamViewerCountOptions {
  auctionId: string | undefined;
  /** True only for public /stream/:id viewers; Director & Stage Camera observe without counting themselves. */
  trackSelf: boolean;
  enabled?: boolean;
  liveKitViewerCount?: number;
  hiddenGraceMs?: number;
}

function createViewerSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `viewer-${crypto.randomUUID().slice(0, 12)}`;
  }
  return `viewer-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Tracks real-time viewer count across all /stream/:id viewers even while LiveKit is paused
 * during Screen View or Dinner Break (via Supabase Realtime Presence in cloud, or Vite SSE locally).
 */
export function useStreamViewerCount({
  auctionId,
  trackSelf,
  enabled = true,
  liveKitViewerCount = 0,
  hiddenGraceMs = 12_000,
}: UseStreamViewerCountOptions): number {
  const [presenceCount, setPresenceCount] = useState(0);
  const [tabPaused, setTabPaused] = useState(false);

  const clientId = useMemo(createViewerSessionId, []);

  // Auto-remove viewer presence if viewer backgrounds/locks their phone for > hiddenGraceMs
  useEffect(() => {
    if (!trackSelf || typeof document === 'undefined') return;
    let timer: number | null = null;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        timer = window.setTimeout(() => setTabPaused(true), hiddenGraceMs);
      } else {
        if (timer !== null) {
          window.clearTimeout(timer);
          timer = null;
        }
        setTabPaused(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [trackSelf, hiddenGraceMs]);

  const activeSelf = Boolean(enabled && trackSelf && !tabPaused);

  useEffect(() => {
    if (!auctionId || !enabled) {
      setPresenceCount(0);
      return;
    }

    if (isSupabaseConfigured) {
      const sb = getSupabaseClient();
      if (!sb) return;

      const channel = sb.channel(`stream-presence-${auctionId}`, {
        config: {
          presence: {
            key: clientId,
            enabled: true,
          },
        },
      });

      const syncCount = () => {
        const state = channel.presenceState();
        setPresenceCount(Object.keys(state).length);
      };

      channel
        .on('presence', { event: 'sync' }, syncCount)
        .on('presence', { event: 'join' }, syncCount)
        .on('presence', { event: 'leave' }, syncCount)
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            if (activeSelf) {
              void channel.track({ joinedAt: Date.now() }).catch(() => {});
            } else {
              void channel.untrack().catch(() => {});
            }
            syncCount();
          }
        });

      return () => {
        if (activeSelf) {
          void channel.untrack().catch(() => {});
        }
        void sb.removeChannel(channel);
      };
    }

    // Local Vite dev fallback: heartbeat + SSE live count
    let active = true;
    const encodedId = encodeURIComponent(auctionId);
    const sendPresence = (action: 'join' | 'leave') => {
      if (typeof fetch !== 'function' || typeof window === 'undefined' || !window.location?.origin) {
        return;
      }
      void fetch(`/__local_sync/stream-presence/${encodedId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId, action }),
        keepalive: action === 'leave',
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { count?: number } | null) => {
          if (active && typeof data?.count === 'number') {
            setPresenceCount(data.count);
          }
        })
        .catch(() => {});
    };

    const fetchCount = () => {
      if (typeof fetch !== 'function' || typeof window === 'undefined' || !window.location?.origin) {
        return;
      }
      void fetch(`/__local_sync/stream-presence/${encodedId}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { count?: number } | null) => {
          if (active && typeof data?.count === 'number') {
            setPresenceCount(data.count);
          }
        })
        .catch(() => {});
    };

    if (activeSelf) {
      sendPresence('join');
    } else {
      fetchCount();
    }

    const heartbeat = window.setInterval(() => {
      if (activeSelf) {
        sendPresence('join');
      } else {
        fetchCount();
      }
    }, 10_000);

    let eventSource: EventSource | null = null;
    if (typeof EventSource !== 'undefined') {
      try {
        eventSource = new EventSource(`/__local_sync/stream-presence-events/${encodedId}`);
        eventSource.onmessage = (ev) => {
          try {
            const data = JSON.parse(ev.data) as { count?: number };
            if (active && typeof data.count === 'number') {
              setPresenceCount(data.count);
            }
          } catch {
            // ignore
          }
        };
      } catch {
        // ignore
      }
    }

    const onBeforeUnload = () => {
      if (activeSelf) sendPresence('leave');
    };
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      active = false;
      window.clearInterval(heartbeat);
      window.removeEventListener('beforeunload', onBeforeUnload);
      eventSource?.close();
      if (activeSelf) sendPresence('leave');
    };
  }, [auctionId, enabled, clientId, activeSelf]);

  if (!enabled) return 0;
  return Math.max(presenceCount, liveKitViewerCount, activeSelf ? 1 : 0);
}
