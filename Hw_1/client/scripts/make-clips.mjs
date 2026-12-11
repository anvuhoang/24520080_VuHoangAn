// Draws four short portrait animations on a canvas and records them with the browser's MediaRecorder.
// They are synthetic placeholders for handcam footage and say so on every frame.   npm run clips
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const CLIPS = [
  { name: 'clip-1', hue: 200, label: 'M416 spray · round 4' },
  { name: 'clip-2', hue: 275, label: 'Beryl transfer · round 2' },
  { name: 'clip-3', hue: 140, label: 'Close-range entry' },
  { name: 'clip-4', hue: 20, label: 'Bridge crossing' }
];

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'msedge' });
const page = await browser.newPage();
for (const clip of CLIPS) {
  const base64 = await page.evaluate(async ({ hue, label }) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 360, height: 640 });
    const g = canvas.getContext('2d');
    const draw = (t) => {
      g.fillStyle = `hsl(${hue} 45% 14%)`;
      g.fillRect(0, 0, 360, 640);
      g.strokeStyle = `hsl(${hue} 60% 30%)`;
      for (let y = (t * 120) % 40; y < 640; y += 40) g.strokeRect(-1, y, 362, 1);
      const x = 180 + Math.sin(t * 5) * 40;
      const y = 320 - ((t % 1) * 90);
      g.strokeStyle = '#fff';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, y, 18, 0, Math.PI * 2);
      g.moveTo(x - 30, y);
      g.lineTo(x + 30, y);
      g.moveTo(x, y - 30);
      g.lineTo(x, y + 30);
      g.stroke();
      g.lineWidth = 1;
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.font = 'bold 22px system-ui';
      g.fillText(label, 180, 190);
      g.font = '16px system-ui';
      g.fillText('SYNTHETIC SAMPLE: not real footage', 180, 220);
    };
    draw(0);
    const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: 'video/webm;codecs=vp8', videoBitsPerSecond: 450_000 });
    const parts = [];
    recorder.ondataavailable = (event) => parts.push(event.data);
    const done = new Promise((resolve) => (recorder.onstop = resolve));
    recorder.start();
    const start = performance.now();
    await new Promise((resolve) => {
      const frame = () => {
        const t = (performance.now() - start) / 1000;
        draw(t);
        if (t < 3) requestAnimationFrame(frame);
        else resolve();
      };
      frame();
    });
    recorder.stop();
    await done;
    const bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
  }, clip);
  const file = fileURLToPath(new URL(`../public/clips/${clip.name}.webm`, import.meta.url));
  writeFileSync(file, Buffer.from(base64, 'base64'));
  console.log(clip.name, Math.round(Buffer.byteLength(base64, 'base64') / 1024), 'KB');
}
await browser.close();
