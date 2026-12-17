// src/lib/wsHub.ts
// Gerçek zamanlı WebSocket dağıtıcısı (Veli odak onayı bildirimleri + Sosyal Odak Odaları).

import type { Server as HttpServer } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { verifySupabaseAccessToken } from './supabase-admin.ts';
import { getOrCreateUser } from '../db/users.ts';

interface AuthedSocket extends WebSocket {
  userId?: number;
  isAlive?: boolean;
}

const userSockets = new Map<number, Set<AuthedSocket>>();

export function attachWebSocketHub(
  httpServer: HttpServer,
  extraPaths: Record<string, WebSocketServer> = {}
) {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const wsProtocols = String(req.headers['sec-websocket-protocol'] || '')
        .split(',')
        .map((p) => p.trim());
      if (wsProtocols.includes('vite-hmr') || wsProtocols.includes('vite-ping')) {
        return;
      }

      const { pathname } = new URL(req.url || '/', 'http://localhost');
      if (pathname === '/ws') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
        return;
      }
      const extraWss = extraPaths[pathname];
      if (extraWss) {
        extraWss.handleUpgrade(req, socket, head, (ws) => {
          extraWss.emit('connection', ws, req);
        });
        return;
      }
    } catch {
      // geçersiz upgrade isteği
    }
    socket.destroy();
  });

  wss.on('connection', async (ws: AuthedSocket, req) => {
    try {
      const url = new URL(req.url || '/ws', 'http://localhost');
      const token = url.searchParams.get('token');
      if (!token) {
        ws.close(1008, 'Auth token required');
        return;
      }

      const verified = await verifySupabaseAccessToken(token);
      const user = await getOrCreateUser(verified.uid, verified.email, {
        adSoyad: verified.name,
        rol: verified.rol,
      });
      ws.userId = user.id;
      ws.isAlive = true;

      let set = userSockets.get(user.id);
      if (!set) {
        set = new Set();
        userSockets.set(user.id, set);
      }
      set.add(ws);

      ws.on('pong', () => {
        ws.isAlive = true;
      });

      ws.on('close', () => {
        if (ws.userId) {
          const peers = userSockets.get(ws.userId);
          peers?.delete(ws);
          if (peers && peers.size === 0) {
            userSockets.delete(ws.userId);
          }
        }
      });

      ws.send(JSON.stringify({ type: 'ws:connected', userId: user.id }));
    } catch {
      ws.close(1008, 'Unauthorized');
    }
  });

  const interval = setInterval(() => {
    for (const client of wss.clients) {
      const sock = client as AuthedSocket;
      if (sock.isAlive === false) {
        sock.terminate();
        continue;
      }
      sock.isAlive = false;
      sock.ping();
    }
  }, 30000);

  wss.on('close', () => clearInterval(interval));
  return wss;
}

export function emitToUsers(userIds: number[], event: { type: string; payload?: unknown }) {
  const serialized = JSON.stringify(event);
  for (const uid of userIds) {
    const sockets = userSockets.get(uid);
    if (!sockets) continue;
    for (const sock of sockets) {
      if (sock.readyState === 1) {
        sock.send(serialized);
      }
    }
  }
}

export function disconnectUserSockets(userId: number) {
  const sockets = userSockets.get(userId);
  if (!sockets) return;
  for (const sock of sockets) {
    try {
      sock.close(1000, 'Account deleted');
    } catch {
      sock.terminate();
    }
  }
  userSockets.delete(userId);
}
