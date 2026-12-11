import { Router } from 'express';
import { roomOfChannel } from '../rooms.js';

// Private channels: without this signature Pusher refuses the subscription, so the public key alone reads nothing.
export function createRealtimeAuthRouter({ authorizeChannel }) {
  const router = Router();
  router.post('/', (req, res) => {
    const { socket_id: socketId, channel_name: channel } = req.body ?? {};
    if (typeof socketId !== 'string' || !/^\d+\.\d+$/.test(socketId)) return res.status(400).json({ error: 'Bad socket_id' });
    if (!roomOfChannel(channel)) return res.status(403).json({ error: 'Unknown channel' });
    return res.json(authorizeChannel(socketId, channel));
  });
  return router;
}
