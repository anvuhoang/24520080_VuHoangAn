// tests/e2e/helpers.ts — what the specs share: users of the Auth emulator, signing in through the page, axe, a recorded video.
import AxeBuilder from '@axe-core/playwright';
import { expect, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import { PORTS } from './env.ts';

export const PASSWORD = 'correct horse battery';
export const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const AUTH = `http://127.0.0.1:${PORTS.auth}/identitytoolkit.googleapis.com/v1`;

export async function createUser(request: APIRequestContext, email: string): Promise<void> {
  const res = await request.post(`${AUTH}/accounts:signUp?key=e2e-public-web-key`, { data: { email, password: PASSWORD, returnSecureToken: true } });
  expect(res.ok(), `creating ${email} in the Auth emulator`).toBe(true);
}

// the ID token the API expects as a Bearer token
export async function tokenFor(request: APIRequestContext, email: string, password = PASSWORD): Promise<string> {
  const res = await request.post(`${AUTH}/accounts:signInWithPassword?key=e2e-public-web-key`, { data: { email, password, returnSecureToken: true } });
  expect(res.ok(), `signing ${email} in`).toBe(true);
  return ((await res.json()) as { idToken: string }).idToken;
}

// signs in through the page, as a person does (the header button is the inline one at desktop width)
export async function signInUi(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.getByRole('banner').getByRole('button', { name: 'Sign in' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByLabel('Password').press('Enter');
  await expect(page.getByRole('region', { name: 'Account' })).toContainText(email);
}

export const violations = async (page: Page) => (await new AxeBuilder({ page }).withTags(TAGS).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`);

// waits until the page's Pusher connection has subscribed, so an event published after this is not missed
export function subscribed(page: Page): Promise<unknown> {
  return page.waitForEvent('websocket').then((socket) => socket.waitForEvent('framereceived', (frame) => String(frame.payload).includes('subscription_succeeded')));
}

// ---- a real, playable WebM, built here ----
// MediaRecorder gives no data in every headless browser, so the clip is muxed by hand: the browser encodes ONE frame (a lossy WebP is
// a VP8 key frame), and the same frame is written many times into a WebM container. The result is a genuine VP8 video that
// Chromium decodes and plays; it is a test fixture, not footage.
const element = (idHex: string, payload: Buffer) => {
  const length = Buffer.alloc(8);
  length.writeBigUInt64BE(BigInt(payload.length));
  length[0] = 0x01; // an 8-byte EBML size: the marker byte, then 56 bits of length
  return Buffer.concat([Buffer.from(idHex, 'hex'), length, payload]);
};
const uint = (idHex: string, value: number) => element(idHex, Buffer.from(value.toString(16).padStart(Math.ceil(value.toString(16).length / 2) * 2, '0'), 'hex'));
const text = (idHex: string, value: string) => element(idHex, Buffer.from(value, 'ascii'));

export function muxWebm(webp: Buffer, frames: number, frameMs: number): Buffer {
  // the RIFF chunks after the 12-byte header: Chromium writes VP8X first, then the VP8 key frame
  let frame: Buffer | null = null;
  for (let at = 12; at + 8 <= webp.length; ) {
    const size = webp.readUInt32LE(at + 4);
    if (webp.subarray(at, at + 4).toString('ascii') === 'VP8 ') frame = webp.subarray(at + 8, at + 8 + size);
    at += 8 + size + (size % 2); // chunks are padded to an even length
  }
  if (!frame) throw new Error('The browser did not make a lossy WebP.');
  const width = frame.readUInt16LE(6) & 0x3fff; // after the 3-byte frame tag and the 3-byte start code 9d 01 2a
  const height = frame.readUInt16LE(8) & 0x3fff;
  const header = element('1a45dfa3', Buffer.concat([uint('4286', 1), uint('42f7', 1), uint('42f2', 4), uint('42f3', 8), text('4282', 'webm'), uint('4287', 4), uint('4285', 2)]));
  const duration = Buffer.alloc(8);
  duration.writeDoubleBE(frames * frameMs);
  const info = element('1549a966', Buffer.concat([uint('2ad7b1', 1_000_000), element('4489', duration)]));
  const track = element('ae', Buffer.concat([uint('d7', 1), uint('73c5', 1), uint('83', 1), text('86', 'V_VP8'), element('e0', Buffer.concat([uint('b0', width), uint('ba', height)]))]));
  const blocks = Array.from({ length: frames }, (_, i) => {
    const head = Buffer.alloc(4);
    head[0] = 0x81; // track 1
    head.writeInt16BE(i * frameMs, 1);
    head[3] = 0x80; // key frame
    return element('a3', Buffer.concat([head, frame]));
  });
  const cluster = element('1f43b675', Buffer.concat([uint('e7', 0), ...blocks]));
  const unknownSize = Buffer.from('01ffffffffffffff', 'hex');
  return Buffer.concat([header, Buffer.from('18538067', 'hex'), unknownSize, info, element('1654ae6b', track), cluster]);
}

// about 1.5 s at 62 frames a second (16 ms apart)
export async function recordWebm(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 90;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('no canvas');
    const gradient = context.createLinearGradient(0, 0, 160, 90);
    gradient.addColorStop(0, '#38bdf8');
    gradient.addColorStop(1, '#fde047');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 160, 90);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.8));
    if (!blob) throw new Error('The browser cannot encode WebP.');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
  });
  return muxWebm(Buffer.from(base64, 'base64'), 94, 16);
}

// a second visitor: its own context (axe refuses a page that was not made by browser.newContext())
export const newVisitor = async (browser: Browser): Promise<Page> => (await browser.newContext()).newPage();
