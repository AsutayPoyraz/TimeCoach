// src/lib/wsHub.ts
// Gerçek zamanlı WebSocket dağıtıcısı (Veli odak onayı bildirimleri + Sosyal Odak Odaları).

import type { Server as HttpServer } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { verifySupabaseAccessToken } from './supabase-admin.ts';
import { getOrCreateUser } from '../db/users.ts';

export type RoomPresenceStatus = 'focusing' | 'break' | 'ready';

export interface RoomPresencePeer {
  userId: number;
  name: string;
  status: RoomPresenceStatus;
  updatedAt: number;
}

interface AuthedSocket extends WebSocket {
  userId?: number;
  userName?: string;
  subscribedRooms?: Set<number>;
  isAlive?: boolean;
}

const userSockets = new Map<number, Set<AuthedSocket>>();
const roomPresence = new Map<number, Map<number, RoomPresencePeer>>();

function listRoomPeers(odaId: number): RoomPresencePeer[] {
  const roomMap = roomPresence.get(odaId);
  if (!roomMap) return [];
  return Array.from(roomMap.values()).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

function broadcastRoomPeers(odaId: number) {
  const peers = listRoomPeers(odaId);
  const payload = JSON.stringify({
    type: 'room:presence_updated',
    payload: { odaId, peers },
  });
  for (const sockSet of userSockets.values()) {
    for (const sock of sockSet) {
      if (sock.readyState === 1 && sock.subscribedRooms?.has(odaId)) {
        sock.send(payload);
      }
    }
  }
}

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
      ws.userName = user.adSoyad;
      ws.subscribedRooms = new Set<number>();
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

      ws.on('message', (raw) => {
        try {
          const parsed = JSON.parse(String(raw)) as {
            type?: string;
            odaId?: unknown;
            status?: unknown;
          };
          const odaId = Number(parsed?.odaId);
          if (!Number.isInteger(odaId) || odaId <= 0 || !ws.userId) return;

          if (parsed.type === 'room:subscribe') {
            ws.subscribedRooms?.add(odaId);
            ws.send(
              JSON.stringify({
                type: 'room:presence_updated',
                payload: { odaId, peers: listRoomPeers(odaId) },
              })
            );
          } else if (parsed.type === 'room:presence') {
            ws.subscribedRooms?.add(odaId);
            const rawStatus = parsed.status;
            const status: RoomPresenceStatus =
              rawStatus === 'focusing' || rawStatus === 'break' ? rawStatus : 'ready';
            let roomMap = roomPresence.get(odaId);
            if (!roomMap) {
              roomMap = new Map();
              roomPresence.set(odaId, roomMap);
            }
            roomMap.set(ws.userId, {
              userId: ws.userId,
              name: ws.userName || 'Öğrenci',
              status,
              updatedAt: Date.now(),
            });
            broadcastRoomPeers(odaId);
          }
        } catch {
          // yoksay
        }
      });

      ws.on('close', () => {
        const uid = ws.userId;
        const rooms = ws.subscribedRooms ? Array.from(ws.subscribedRooms) : [];
        if (uid) {
          const peers = userSockets.get(uid);
          peers?.delete(ws);
          if (peers && peers.size === 0) {
            userSockets.delete(uid);
            for (const rId of rooms) {
              const roomMap = roomPresence.get(rId);
              if (roomMap?.delete(uid)) {
                broadcastRoomPeers(rId);
              }
            }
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
