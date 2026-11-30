// server/routes/messages.js
import { Router } from 'express';
import { Message } from '../models/Message.js';

const ALLOWED_ROOMS = new Set(['appeal-hub', 'hen-ho-tactical']);

export function createMessagesRouter({ verifyAuth, pusher } = {}) {
  const router = Router();

  router.get('/:roomId/messages', async (req, res) => {
    const { roomId } = req.params;
    if (!ALLOWED_ROOMS.has(roomId)) {
      return res.status(404).json({ error: 'Room not found' });
    }

    const messages = await Message.find({ roomId })
      .sort({ createdAt: 1 })
      .limit(100)
      .lean();
    return res.status(200).json(messages);
  });

  const postHandlers = [];
  if (typeof verifyAuth === 'function') {
    postHandlers.push(verifyAuth);
  }

  postHandlers.push(async (req, res) => {
    const { roomId } = req.params;
    if (!ALLOWED_ROOMS.has(roomId)) {
      return res.status(404).json({ error: 'Room not found' });
    }

    const rawText = req.body?.text;
    if (typeof rawText !== 'string' || rawText.trim().length === 0) {
      return res.status(400).json({ error: 'Message text is required' });
    }
    const text = rawText.trim();
    if (text.length > 500) {
      return res.status(400).json({ error: 'Message text exceeds 500 characters' });
    }

    const senderUid = req.user?.uid;
    const senderName =
      typeof req.user?.name === 'string' && req.user.name.trim()
        ? req.user.name.trim().slice(0, 60)
        : 'Anonymous Supporter';
    const role = req.body?.role === 'agent' ? 'agent' : 'supporter';

    const created = await Message.create({
      roomId,
      senderUid,
      senderName,
      role,
      text
    });

    const plain = created.toObject();
    if (pusher && typeof pusher.trigger === 'function') {
      await pusher.trigger(`room-${roomId}`, 'chat-message', {
        ...plain,
        _id: plain._id.toString()
      });
    }

    return res.status(201).json(plain);
  });

  router.post('/:roomId/messages', ...postHandlers);

  return router;
}
