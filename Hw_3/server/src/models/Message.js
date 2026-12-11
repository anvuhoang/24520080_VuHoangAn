import mongoose from 'mongoose';
import { ROOM_IDS } from '../rooms.js';

const messageSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, enum: ROOM_IDS },
    senderUid: { type: String, required: true },
    senderName: { type: String, required: true, trim: true, maxlength: 60 },
    // chosen by the sender's page, so a retried request does not post twice
    clientId: { type: String, required: true, maxlength: 64 },
    text: { type: String, required: true, trim: true, maxlength: 500 }
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

messageSchema.index({ roomId: 1, createdAt: -1 });
messageSchema.index({ senderUid: 1, clientId: 1 }, { unique: true });

export const Message = mongoose.models.Message ?? mongoose.model('Message', messageSchema);

// what leaves the server, from a document of Mongoose or of the change stream
export const toPublic = ({ _id, roomId, senderUid, senderName, clientId, text, createdAt }) => ({
  _id: String(_id),
  roomId,
  senderUid,
  senderName,
  clientId,
  text,
  createdAt: new Date(createdAt).toISOString()
});
