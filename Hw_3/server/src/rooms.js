// The two rooms of slide 21. The list is the allow-list for history, posting, channel authorization and the
// change stream, so no other room can be created by asking for it.
export const ROOMS = [
  {
    id: 'appeal',
    title: 'Community Appeal Hub',
    topic: '#JusticeForHimassTanVuu evidence verification'
  },
  {
    id: 'tactical',
    title: 'Hen Ho Nhung Khong Yeu',
    topic: 'Tactical room of Khiem and Huong Giang'
  }
];

export const ROOM_IDS = ROOMS.map((room) => room.id);
export const channelName = (roomId) => `private-room-${roomId}`;
export const roomOfChannel = (channel) => ROOM_IDS.find((id) => channelName(id) === channel) ?? null;
