import { Router } from 'express';
import { Message, toPublic } from '../models/Message.js';
import { ROOM_IDS } from '../rooms.js';

const HISTORY = 50;
const CLIENT_ID = /^[\w-]{8,64}$/;

export function createMessagesRouter({ rateLimit }) {
  const router = Router({ mergeParams: true });

  router.use((req, res, next) => {
    if (!ROOM_IDS.includes(req.params.roomId)) return res.status(404).json({ error: 'Room not found' });
    return next();
  });

  router.get('/', async (req, res) => {
    const latest = await Message.find({ roomId: req.params.roomId }).sort({ createdAt: -1, _id: -1 }).limit(HISTORY).lean();
    res.json(latest.reverse().map(toPublic));
  });

  // The route only writes. Delivery to the room is the change stream's job, so a message has one path to the others.
  router.post('/', rateLimit, async (req, res) => {
    const { text, clientId } = req.body ?? {};
    if (typeof text !== 'string' || !text.trim() || text.trim().length > 500) {
      return res.status(400).json({ error: 'A message has 1 to 500 characters.' });
    }
    if (typeof clientId !== 'string' || !CLIENT_ID.test(clientId)) {
      return res.status(400).json({ error: 'clientId is missing or malformed.' });
    }
    const sender = { senderUid: req.user.uid, clientId };
    try {
      // the author is taken from the verified token, never from the body
      const created = await Message.create({
        ...sender,
        roomId: req.params.roomId,
        senderName: String(req.user.name || 'Supporter').slice(0, 60),
        text
      });
      return res.status(201).json(toPublic(created));
    } catch (error) {
      if (error?.code !== 11000) throw error;
      const existing = await Message.findOne(sender).lean();
      return res.status(200).json(toPublic(existing));
    }
  });

  return router;
}
