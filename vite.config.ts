import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolveLiveKitToken, type LiveKitTokenPayload } from './api/livekit-token';

function localAuctionSyncPlugin(): Plugin {
  const dataFile = path.resolve(process.cwd(), '.local_auctions.json');
  const streamDataFile = path.resolve(process.cwd(), '.local_stream_states.json');
  const sseClients = new Map<string, Set<ServerResponse>>();
  const streamSseClients = new Map<string, Set<ServerResponse>>();
  const streamPresenceMap = new Map<string, Map<string, number>>();
  const streamPresenceSseClients = new Map<string, Set<ServerResponse>>();
  let resolvedEnv: Record<string, string> = {};

  function readJsonFile(file: string): Record<string, unknown> {
    try {
      if (!fs.existsSync(file)) return {};
      return JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
    } catch {
      return {};
    }
  }

  function writeJsonFile(file: string, store: Record<string, unknown>): void {
    fs.writeFileSync(file, JSON.stringify(store), 'utf8');
  }

  function readStore(): Record<string, unknown> {
    return readJsonFile(dataFile);
  }

  function writeStore(store: Record<string, unknown>): void {
    writeJsonFile(dataFile, store);
  }

  function broadcast(auctionId: string, bundle: unknown): void {
    const clients = sseClients.get(auctionId);
    if (!clients) return;
    const payload = `data: ${JSON.stringify(bundle)}\n\n`;
    for (const res of clients) {
      res.write(payload);
    }
  }

  function broadcastStream(auctionId: string, state: unknown): void {
    const clients = streamSseClients.get(auctionId);
    if (!clients) return;
    const payload = `data: ${JSON.stringify(state)}\n\n`;
    for (const res of clients) {
      res.write(payload);
    }
  }

  function getActivePresenceCount(auctionId: string): number {
    const entries = streamPresenceMap.get(auctionId);
    if (!entries) return 0;
    const cutoff = Date.now() - 30_000;
    for (const [clientId, seenAt] of entries.entries()) {
      if (seenAt < cutoff) {
        entries.delete(clientId);
      }
    }
    return entries.size;
  }

  function broadcastPresenceCount(auctionId: string): void {
    const count = getActivePresenceCount(auctionId);
    const clients = streamPresenceSseClients.get(auctionId);
    if (!clients) return;
    const payload = `data: ${JSON.stringify({ count })}\n\n`;
    for (const res of clients) {
      res.write(payload);
    }
  }

  return {
    name: 'local-auction-sync',
    configResolved(config) {
      resolvedEnv = loadEnv(config.mode, process.cwd(), '');
    },
    configureServer(server) {
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next) => {
        const url = req.url ?? '';

        // Local dev handler matching Vercel /api/livekit-token cleanly during `npm run dev`
        if (url.startsWith('/api/livekit-token')) {
          if (req.method === 'OPTIONS') {
            res.statusCode = 200;
            res.end();
            return;
          }
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Method not allowed' }));
            return;
          }

          let body = '';
          req.on('data', (chunk: Buffer) => {
            body += chunk.toString();
          });
          req.on('end', async () => {
            try {
              const payload = (body.trim() ? JSON.parse(body) : {}) as LiveKitTokenPayload;
              const result = await resolveLiveKitToken({
                payload,
                env: {
                  livekitUrl: resolvedEnv.LIVEKIT_URL || process.env.LIVEKIT_URL,
                  livekitApiKey: resolvedEnv.LIVEKIT_API_KEY || process.env.LIVEKIT_API_KEY,
                  livekitApiSecret:
                    resolvedEnv.LIVEKIT_API_SECRET || process.env.LIVEKIT_API_SECRET,
                  supabaseUrl: resolvedEnv.VITE_SUPABASE_URL || process.env.VITE_SUPABASE_URL,
                  supabaseAnonKey:
                    resolvedEnv.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY,
                },
                lookupLocalAdminPin: (auctionId) => {
                  const store = readStore();
                  const bundle = store[auctionId] as { auction?: { adminPin?: string } } | undefined;
                  return bundle?.auction?.adminPin ?? null;
                },
              });
              res.statusCode = result.status;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(result.body));
            } catch {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'Invalid JSON request' }));
            }
          });
          return;
        }

        if (!url.startsWith('/__local_sync/')) {
          return next();
        }

        const streamEventsMatch = url.match(/^\/__local_sync\/stream-events\/([^/?]+)/);
        if (streamEventsMatch && req.method === 'GET') {
          const auctionId = decodeURIComponent(streamEventsMatch[1]);
          res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
          });
          res.write('\n');
          let set = streamSseClients.get(auctionId);
          if (!set) {
            set = new Set();
            streamSseClients.set(auctionId, set);
          }
          set.add(res);
          req.on('close', () => {
            set?.delete(res);
          });
          return;
        }

        const presenceEventsMatch = url.match(/^\/__local_sync\/stream-presence-events\/([^/?]+)/);
        if (presenceEventsMatch && req.method === 'GET') {
          const auctionId = decodeURIComponent(presenceEventsMatch[1]);
          res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
          });
          res.write(`data: ${JSON.stringify({ count: getActivePresenceCount(auctionId) })}\n\n`);
          let set = streamPresenceSseClients.get(auctionId);
          if (!set) {
            set = new Set();
            streamPresenceSseClients.set(auctionId, set);
          }
          set.add(res);
          req.on('close', () => {
            set?.delete(res);
          });
          return;
        }

        const presenceMatch = url.match(/^\/__local_sync\/stream-presence\/([^/?]+)/);
        if (presenceMatch) {
          const auctionId = decodeURIComponent(presenceMatch[1]);
          if (req.method === 'GET') {
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ count: getActivePresenceCount(auctionId) }));
            return;
          }
          if (req.method === 'POST') {
            let body = '';
            req.on('data', (chunk: Buffer) => {
              body += chunk.toString();
            });
            req.on('end', () => {
              try {
                const payload = JSON.parse(body) as { clientId?: string; action?: string };
                const clientId = (payload.clientId ?? '').trim();
                if (clientId) {
                  let entries = streamPresenceMap.get(auctionId);
                  if (!entries) {
                    entries = new Map();
                    streamPresenceMap.set(auctionId, entries);
                  }
                  if (payload.action === 'leave') {
                    entries.delete(clientId);
                  } else {
                    entries.set(clientId, Date.now());
                  }
                  broadcastPresenceCount(auctionId);
                }
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ count: getActivePresenceCount(auctionId) }));
              } catch {
                res.statusCode = 400;
                res.end(JSON.stringify({ error: 'Invalid JSON' }));
              }
            });
            return;
          }
        }

        const streamMatch = url.match(/^\/__local_sync\/stream\/([^/?]+)/);
        if (streamMatch) {
          const auctionId = decodeURIComponent(streamMatch[1]);
          if (req.method === 'GET') {
            const store = readJsonFile(streamDataFile);
            const state = store[auctionId] ?? null;
            if (!state) {
              res.statusCode = 404;
              res.end(JSON.stringify({ error: 'Not found' }));
              return;
            }
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(state));
            return;
          }

          if (req.method === 'POST') {
            let body = '';
            req.on('data', (chunk: Buffer) => {
              body += chunk.toString();
            });
            req.on('end', () => {
              try {
                const state = JSON.parse(body);
                const store = readJsonFile(streamDataFile);
                store[auctionId] = state;
                writeJsonFile(streamDataFile, store);
                broadcastStream(auctionId, state);
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ ok: true }));
              } catch {
                res.statusCode = 400;
                res.end(JSON.stringify({ error: 'Invalid JSON' }));
              }
            });
            return;
          }
        }

        if (url === '/__local_sync/auctions' && req.method === 'GET') {
          const store = readStore();
          const list = Object.values(store)
            .map((b) => (b as { auction?: unknown }).auction)
            .filter(Boolean);
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(list));
          return;
        }

        const eventsMatch = url.match(/^\/__local_sync\/events\/([^/?]+)/);
        if (eventsMatch && req.method === 'GET') {
          const auctionId = decodeURIComponent(eventsMatch[1]);
          res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
          });
          res.write('\n');
          let set = sseClients.get(auctionId);
          if (!set) {
            set = new Set();
            sseClients.set(auctionId, set);
          }
          set.add(res);
          req.on('close', () => {
            set?.delete(res);
          });
          return;
        }

        const itemMatch = url.match(/^\/__local_sync\/auctions\/([^/?]+)/);
        if (itemMatch) {
          const auctionId = decodeURIComponent(itemMatch[1]);
          if (req.method === 'GET') {
            const store = readStore();
            const bundle = store[auctionId] ?? null;
            if (!bundle) {
              res.statusCode = 404;
              res.end(JSON.stringify({ error: 'Not found' }));
              return;
            }
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(bundle));
            return;
          }

          if (req.method === 'POST') {
            let body = '';
            req.on('data', (chunk: Buffer) => {
              body += chunk.toString();
            });
            req.on('end', () => {
              try {
                const bundle = JSON.parse(body);
                const store = readStore();
                store[auctionId] = bundle;
                writeStore(store);
                broadcast(auctionId, bundle);
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ ok: true }));
              } catch {
                res.statusCode = 400;
                res.end(JSON.stringify({ error: 'Invalid JSON' }));
              }
            });
            return;
          }
        }

        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localAuctionSyncPlugin()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('react-router')) {
              return 'react-vendor';
            }
            if (id.includes('@supabase/')) {
              return 'supabase-vendor';
            }
            if (id.includes('framer-motion') || id.includes('/motion')) {
              return 'motion-vendor';
            }
            if (id.includes('/howler')) {
              return 'audio-vendor';
            }
            if (id.includes('/livekit-client')) {
              return 'livekit-vendor';
            }
            if (id.includes('/xlsx')) {
              return 'xlsx-vendor';
            }
          }
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'node',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
});
