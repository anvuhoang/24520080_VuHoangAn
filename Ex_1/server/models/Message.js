// server/models/Message.js
import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, trim: true },
    senderUid: { type: String, required: true, trim: true },
    senderName: { type: String, required: true, trim: true, maxlength: 60 },
    role: { type: String, default: 'supporter', enum: ['supporter', 'analyst', 'agent'] },
    text: { type: String, required: true, trim: true, maxlength: 500 }
  },
  { timestamps: true }
);

messageSchema.index({ roomId: 1, createdAt: 1 });

export const Message =
  mongoose.models.Message || mongoose.model('Message', messageSchema);
