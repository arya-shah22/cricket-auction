import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function localAuctionSyncPlugin(): Plugin {
  const dataFile = path.resolve(process.cwd(), '.local_auctions.json');
  const sseClients = new Map<string, Set<ServerResponse>>();

  function readStore(): Record<string, unknown> {
    try {
      if (!fs.existsSync(dataFile)) return {};
      return JSON.parse(fs.readFileSync(dataFile, 'utf8')) as Record<string, unknown>;
    } catch {
      return {};
    }
  }

  function writeStore(store: Record<string, unknown>): void {
    fs.writeFileSync(dataFile, JSON.stringify(store), 'utf8');
  }

  function broadcast(auctionId: string, bundle: unknown): void {
    const clients = sseClients.get(auctionId);
    if (!clients) return;
    const payload = `data: ${JSON.stringify(bundle)}\n\n`;
    for (const res of clients) {
      res.write(payload);
    }
  }

  return {
    name: 'local-auction-sync',
    configureServer(server) {
      server.middlewares.use((req: IncomingMessage, res: ServerResponse, next) => {
        const url = req.url ?? '';
        if (!url.startsWith('/__local_sync/')) {
          return next();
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
