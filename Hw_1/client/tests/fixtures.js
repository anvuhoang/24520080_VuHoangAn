export const REELS = [
  { _id: 'a1', title: 'Clip A', playerTag: 'Himass', stage: 'Grand Finals', server: 'SEA', videoUrl: '/clips/clip-1.webm', fps: 60, verticalRecoilDeg: 10, syncOffsetMs: 0, endorsements: 2, signedByMe: false },
  { _id: 'b2', title: 'Clip B', playerTag: 'TanVuu', stage: 'Group Stage', server: 'SEA', videoUrl: '/clips/clip-2.webm', fps: 48, verticalRecoilDeg: 20, syncOffsetMs: 90, endorsements: 0, signedByMe: true }
];

export const CASE = { banDate: '2026-09-23', disclaimer: 'Illustrative course data.', timeline: [{ date: '2026-09-23', label: 'Scenario.' }] };

export const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
