// server/changeStream.js

export function watchMessages(MessageModel, pusher, onError) {
  if (!MessageModel || typeof MessageModel.watch !== 'function') {
    return () => {};
  }

  const stream = MessageModel.watch(
    [{ $match: { operationType: 'insert' } }],
    { fullDocument: 'updateLookup' }
  );

  stream.on('change', async (change) => {
    const doc = change?.fullDocument;
    if (!doc || !doc.roomId) return;

    const payload = {
      _id: doc._id?.toString?.() ?? String(doc._id),
      roomId: doc.roomId,
      senderUid: doc.senderUid,
      senderName: doc.senderName,
      role: doc.role,
      text: doc.text,
      createdAt: doc.createdAt
    };

    if (pusher && typeof pusher.trigger === 'function') {
      await pusher.trigger(`room-${doc.roomId}`, 'chat-message', payload);
    }
  });

  stream.on('error', (err) => {
    if (typeof onError === 'function') {
      onError(err);
    }
  });

  return () => stream.close?.();
}
