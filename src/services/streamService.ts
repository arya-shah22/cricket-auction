import type { StreamState, StreamViewMode } from '../engine/types';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';

export const DEFAULT_STREAM_BREAK_MESSAGE = 'Dinner Break — Live Stream Resumes Shortly';
const LOCAL_STREAM_PREFIX = 'cricbid_stream_';

export function createDefaultStreamState(auctionId: string): StreamState {
  return {
    auctionId,
    viewMode: 'screen',
    cameraLive: false,
    micEnabled: true,
    breakMessage: DEFAULT_STREAM_BREAK_MESSAGE,
    updatedAt: new Date().toISOString(),
  };
}

interface StreamStateRow {
  auction_id: string;
  view_mode: StreamViewMode;
  camera_live: boolean;
  mic_enabled: boolean;
  break_message: string;
  updated_at: string;
}

function mapStreamRow(row: StreamStateRow): StreamState {
  return {
    auctionId: row.auction_id,
    viewMode: row.view_mode,
    cameraLive: row.camera_live,
    micEnabled: row.mic_enabled,
    breakMessage: row.break_message || DEFAULT_STREAM_BREAK_MESSAGE,
    updatedAt: row.updated_at,
  };
}

function readLocalCachedStreamState(auctionId: string): StreamState | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(`${LOCAL_STREAM_PREFIX}${auctionId}`);
    return raw ? (JSON.parse(raw) as StreamState) : null;
  } catch {
    return null;
  }
}

function writeLocalCachedStreamState(state: StreamState): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(`${LOCAL_STREAM_PREFIX}${state.auctionId}`, JSON.stringify(state));
    }
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(`cricbid-stream-${state.auctionId}`);
      ch.postMessage(state);
      ch.close();
    }
  } catch {
    // ignore storage quota errors
  }

  if (typeof fetch === 'function' && typeof window !== 'undefined' && window.location?.origin) {
    fetch(`/__local_sync/stream/${encodeURIComponent(state.auctionId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state),
    }).catch(() => {});
  }
}

function broadcastStreamToSupabase(auctionId: string, state: StreamState): void {
  const sb = getSupabaseClient();
  if (!sb) return;
  const channel = sb.channel(`stream-${auctionId}`);
  void channel.send({
    type: 'broadcast',
    event: 'stream-state',
    payload: state,
  });
}

export async function fetchStreamState(auctionId: string): Promise<StreamState> {
  if (isSupabaseConfigured) {
    const sb = getSupabaseClient()!;
    try {
      const { data, error } = await sb
        .from('stream_state')
        .select('*')
        .eq('auction_id', auctionId)
        .maybeSingle();

      if (!error && data) {
        return mapStreamRow(data as StreamStateRow);
      }
    } catch {
      // Fallback safely when stream_state table is unavailable yet
    }
    return readLocalCachedStreamState(auctionId) ?? createDefaultStreamState(auctionId);
  }

  if (typeof fetch === 'function' && typeof window !== 'undefined' && window.location?.origin) {
    try {
      const res = await fetch(`/__local_sync/stream/${encodeURIComponent(auctionId)}`);
      if (res.ok) {
        const remote = (await res.json()) as StreamState;
        writeLocalCachedStreamState(remote);
        return remote;
      }
    } catch {
      // ignore outside Vite dev server
    }
  }

  return readLocalCachedStreamState(auctionId) ?? createDefaultStreamState(auctionId);
}

/**
 * Updates stream state completely independently of auction_state / AuctionBundle,
 * guaranteeing Laptop 2 Director controls never interfere with Laptop 1 bidding.
 */
export async function updateStreamState(
  auctionId: string,
  patch: Partial<Omit<StreamState, 'auctionId' | 'updatedAt'>>,
  current?: StreamState,
  onOptimistic?: (state: StreamState) => void
): Promise<StreamState> {
  const base = current ?? (await fetchStreamState(auctionId));
  const next: StreamState = {
    ...base,
    ...patch,
    auctionId,
    breakMessage: (patch.breakMessage ?? base.breakMessage) || DEFAULT_STREAM_BREAK_MESSAGE,
    updatedAt: new Date().toISOString(),
  };

  onOptimistic?.(next);

  if (isSupabaseConfigured) {
    const sb = getSupabaseClient()!;
    try {
      await sb.from('stream_state').upsert({
        auction_id: next.auctionId,
        view_mode: next.viewMode,
        camera_live: next.cameraLive,
        mic_enabled: next.micEnabled,
        break_message: next.breakMessage,
        updated_at: next.updatedAt,
      });
    } catch {
      // Still broadcast realtime update even if optional table wasn't created yet
    }
    broadcastStreamToSupabase(auctionId, next);
  } else {
    writeLocalCachedStreamState(next);
  }

  return next;
}

export function subscribeToStreamState(
  auctionId: string,
  callback: (state: StreamState) => void
): () => void {
  if (isSupabaseConfigured) {
    const sb = getSupabaseClient()!;
    let lastBroadcastAt = 0;

    const refresh = async () => {
      if (Date.now() - lastBroadcastAt < 1800) return;
      const latest = await fetchStreamState(auctionId);
      callback(latest);
    };

    const channel = sb
      .channel(`stream-${auctionId}`)
      .on('broadcast', { event: 'stream-state' }, (msg) => {
        const payload = msg.payload as StreamState | undefined;
        if (payload?.auctionId === auctionId) {
          lastBroadcastAt = Date.now();
          callback(payload);
        }
      })
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'stream_state',
          filter: `auction_id=eq.${auctionId}`,
        },
        () => {
          void refresh();
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          void fetchStreamState(auctionId).then(callback).catch(() => {});
        }
      });

    return () => {
      void sb.removeChannel(channel);
    };
  }

  let bc: BroadcastChannel | null = null;
  let eventSource: EventSource | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    bc = new BroadcastChannel(`cricbid-stream-${auctionId}`);
    bc.onmessage = (ev) => {
      if (ev.data && (ev.data as StreamState).auctionId === auctionId) {
        callback(ev.data as StreamState);
      }
    };
  }

  if (typeof EventSource !== 'undefined') {
    eventSource = new EventSource(`/__local_sync/stream-events/${encodeURIComponent(auctionId)}`);
    eventSource.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(ev.data) as StreamState;
        if (parsed?.auctionId === auctionId) {
          callback(parsed);
        }
      } catch {
        // ignore invalid payload
      }
    };
  }

  return () => {
    bc?.close();
    eventSource?.close();
  };
}

export async function requestLiveKitToken(params: {
  auctionId: string;
  role: 'viewer' | 'publisher' | 'director';
  identity?: string;
  adminPin?: string;
}): Promise<{ token: string; serverUrl: string; roomName: string; identity: string }> {
  const response = await fetch('/api/livekit-token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await response.json().catch(() => ({}))) as {
    token?: string;
    serverUrl?: string;
    roomName?: string;
    identity?: string;
    error?: string;
  };

  if (!response.ok || !data.token || !data.serverUrl) {
    throw new Error(data.error || 'Could not initialize live video connection');
  }

  return {
    token: data.token,
    serverUrl: data.serverUrl,
    roomName: data.roomName || `cricbid-${params.auctionId}`,
    identity: data.identity || params.role,
  };
}
