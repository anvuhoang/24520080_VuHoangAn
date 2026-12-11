import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp, createRateLimit } from '../src/app.js';

describe('evidence API', () => {
  const app = createApp({ rateLimit: createRateLimit({ limit: 1000 }) });

  it('lists the reels without their ban logs', async () => {
    const { body } = await request(app).get('/api/v2/reels').expect(200);
    expect(body.map((r) => r.id)).toEqual(['reel-001', 'reel-002', 'reel-003']);
    expect(body[0]).not.toHaveProperty('banLog');
  });

  it('serves telemetry and ban log of one reel', async () => {
    const telemetry = await request(app).get('/api/v2/reels/reel-001/telemetry').expect(200);
    expect(telemetry.body).toEqual({ reelId: 'reel-001', fps: 60, verticalRecoilDeg: 14.2, syncOffsetMs: 0, frameDeltaMs: 16.7 });
    const log = await request(app).get('/api/v2/reels/reel-001/ban-log').expect(200);
    expect(log.body).toMatchObject({ reelId: 'reel-001', announcedAt: '2026-09-23T09:00:00Z' });
  });

  it.each(['telemetry', 'ban-log'])('answers 404 for the %s of an unknown reel', async (path) => {
    await request(app).get(`/api/v2/reels/nope/${path}`).expect(404);
  });

  it.each(['post', 'put', 'patch', 'delete'])('has no %s route: nothing can be changed', async (method) => {
    await request(app)[method]('/api/v2/reels/reel-001/telemetry').expect(404);
  });

  it('stops at the limit and says when to come back', async () => {
    let time = 0;
    const limited = createApp({ rateLimit: createRateLimit({ limit: 2, windowMs: 60_000, now: () => time }) });
    await request(limited).get('/api/v2/chat').expect(200);
    await request(limited).get('/api/v2/chat').expect(200);
    const third = await request(limited).get('/api/v2/chat').expect(429);
    expect(third.headers['retry-after']).toBe('60');
    time = 60_000;
    await request(limited).get('/api/v2/chat').expect(200);
  });
});
