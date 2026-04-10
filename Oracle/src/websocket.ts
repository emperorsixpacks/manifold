import { Server as SocketIOServer } from "socket.io";
import type { Server as HTTPServer } from "http";

export interface WSEvent {
  type: 'prediction_placed' | 'market_locked' | 'market_resolved' | 'market_disputed' | 'market_created';
  marketId: string;
  data: Record<string, unknown>;
  timestamp: number;
}

let io: SocketIOServer | null = null;

export function initWebSocket(server: HTTPServer): SocketIOServer {
  io = new SocketIOServer(server, {
    cors: {
      origin: process.env.ALLOWED_ORIGINS
        ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim())
        : ['http://localhost:3001', 'http://localhost:3002'],
      methods: ['GET', 'POST'],
    },
  });

  io.on('connection', (socket) => {
    console.log(`Client connected: ${socket.id}`);
    socket.on('disconnect', () => {
      console.log(`Client disconnected: ${socket.id}`);
    });
  });

  console.log('WebSocket server initialized');
  return io;
}

export function broadcast(event: WSEvent): void {
  if (!io) return;
  io.emit('market_event', event);
}

export function getIO(): SocketIOServer | null {
  return io;
}
