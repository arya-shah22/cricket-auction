import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { AccessToken } from 'livekit-server-sdk';

export type LiveKitParticipantRole = 'viewer' | 'publisher' | 'director';

export interface LiveKitTokenPayload {
  auctionId?: string;
  role?: string;
  identity?: string;
  adminPin?: string;
}

export interface LiveKitTokenEnv {
  livekitUrl?: string;
  livekitApiKey?: string;
  livekitApiSecret?: string;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
}

export interface LiveKitTokenResponse {
  status: number;
  body:
    | {
        token: string;
        serverUrl: string;
        roomName: string;
        identity: string;
      }
    | { error: string };
}

interface TokenRequest extends IncomingMessage {
  body?: unknown;
}

export function resolveLiveKitRoomName(auctionId: string): string {
  const clean = auctionId.trim().replace(/[^a-zA-Z0-9_-]/g, '-');
  return `cricbid-${clean || 'auction'}`;
}

export function normalizeParticipantIdentity(raw: string | undefined, role: LiveKitParticipantRole): string {
  const cleaned = (raw ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  if (cleaned) return cleaned;
  return `${role}-${crypto.randomUUID().slice(0, 8)}`;
}

async function fetchAdminPinFromSupabase(
  auctionId: string,
  supabaseUrl: string,
  supabaseKey: string
): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const queryUrl = `${supabaseUrl.replace(/\/+$/, '')}/rest/v1/auctions?id=eq.${encodeURIComponent(
      auctionId
    )}&select=admin_pin&limit=1`;
    const res = await fetch(queryUrl, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ admin_pin?: string }>;
    if (!Array.isArray(rows) || rows.length === 0) return null;
    return typeof rows[0].admin_pin === 'string' ? rows[0].admin_pin : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function resolveLiveKitToken(params: {
  payload: LiveKitTokenPayload;
  env: LiveKitTokenEnv;
  lookupLocalAdminPin?: (auctionId: string) => string | null;
}): Promise<LiveKitTokenResponse> {
  const { payload, env, lookupLocalAdminPin } = params;
  const auctionId = (payload.auctionId ?? '').trim();
  if (!auctionId) {
    return { status: 400, body: { error: 'auctionId is required' } };
  }

  const role: LiveKitParticipantRole =
    payload.role === 'publisher' || payload.role === 'director' ? payload.role : 'viewer';

  const livekitUrl = (env.livekitUrl ?? '').trim();
  const livekitApiKey = (env.livekitApiKey ?? '').trim();
  const livekitApiSecret = (env.livekitApiSecret ?? '').trim();
  if (!livekitUrl || !livekitApiKey || !livekitApiSecret) {
    return {
      status: 503,
      body: {
        error:
          'Live video keys are not configured yet (set LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET).',
      },
    };
  }

  // Only verified organizers with the auction Admin PIN can broadcast camera or direct the stream
  if (role === 'publisher' || role === 'director') {
    const providedPin = (payload.adminPin ?? '').trim();
    if (!providedPin) {
      return { status: 401, body: { error: 'Admin PIN is required for live stream controls' } };
    }

    let expectedPin: string | null = null;
    if (env.supabaseUrl && env.supabaseAnonKey) {
      expectedPin = await fetchAdminPinFromSupabase(
        auctionId,
        env.supabaseUrl,
        env.supabaseAnonKey
      );
    }
    if (expectedPin === null && lookupLocalAdminPin) {
      expectedPin = lookupLocalAdminPin(auctionId);
    }

    if (expectedPin === null) {
      return { status: 404, body: { error: 'Auction not found' } };
    }
    if (providedPin !== expectedPin.trim()) {
      return { status: 401, body: { error: 'Incorrect Admin PIN' } };
    }
  }

  const roomName = resolveLiveKitRoomName(auctionId);
  const identity = normalizeParticipantIdentity(payload.identity, role);
  const tokenBuilder = new AccessToken(livekitApiKey, livekitApiSecret, {
    identity,
    ttl: role === 'viewer' ? '4h' : '6h',
  });

  if (role === 'publisher') {
    tokenBuilder.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: false,
      canPublishData: false,
    });
  } else if (role === 'director') {
    tokenBuilder.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: false,
      canSubscribe: true,
      canPublishData: true,
    });
  } else {
    tokenBuilder.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: false,
      canSubscribe: true,
      canPublishData: false,
    });
  }

  const token = await tokenBuilder.toJwt();
  return {
    status: 200,
    body: {
      token,
      serverUrl: livekitUrl,
      roomName,
      identity,
    },
  };
}

async function readJsonBody(req: TokenRequest): Promise<LiveKitTokenPayload> {
  if (req.body && typeof req.body === 'object') {
    return req.body as LiveKitTokenPayload;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body) as LiveKitTokenPayload;
  }

  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk: Buffer) => {
      raw += chunk.toString();
      if (raw.length > 32 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw) as LiveKitTokenPayload);
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

export default async function handler(req: TokenRequest, res: ServerResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.statusCode = 200;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  try {
    const payload = await readJsonBody(req);
    const result = await resolveLiveKitToken({
      payload,
      env: {
        livekitUrl: process.env.LIVEKIT_URL,
        livekitApiKey: process.env.LIVEKIT_API_KEY,
        livekitApiSecret: process.env.LIVEKIT_API_SECRET,
        supabaseUrl: process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY,
      },
    });
    res.statusCode = result.status;
    res.end(JSON.stringify(result.body));
  } catch (err) {
    res.statusCode = 400;
    res.end(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Invalid request',
      })
    );
  }
}
