// tests/e2e/fake-cloudinary.ts — a TEST DOUBLE for Cloudinary, used only by the end-to-end tests. It is not permissive: it
// checks the signature (its own SHA-1, not the code of the API), the age of the timestamp, the api key, the allowed formats
// and the first bytes of the file, and it asks for the Basic credentials on the Admin API, like the real service.
import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { Readable } from 'node:stream';

export interface FakeCloudinaryOptions {
  port: number;
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  allowedOrigin: string;
}

interface Stored {
  bytes: Buffer;
  format: string;
  contentType: string;
  kind: 'image' | 'video';
}

const FORMATS: Array<{ kind: 'image' | 'video'; format: string; contentType: string; matches: (b: Buffer) => boolean }> = [
  { kind: 'image', format: 'jpg', contentType: 'image/jpeg', matches: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { kind: 'image', format: 'png', contentType: 'image/png', matches: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { kind: 'image', format: 'webp', contentType: 'image/webp', matches: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
  // MP4: a box named "ftyp" at byte 4. WebM: the EBML header 1A 45 DF A3.
  { kind: 'video', format: 'mp4', contentType: 'video/mp4', matches: (b) => b.subarray(4, 8).toString() === 'ftyp' },
  { kind: 'video', format: 'webm', contentType: 'video/webm', matches: (b) => b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 },
];

// the rule of the documentation, written again here on purpose: sorted name=value pairs, joined with &, secret appended, SHA-1
function expectedSignature(fields: Record<string, string>, secret: string): string {
  const toSign = Object.keys(fields)
    .filter((name) => !['file', 'cloud_name', 'resource_type', 'api_key', 'signature'].includes(name))
    .sort()
    .map((name) => `${name}=${fields[name]}`)
    .join('&');
  return createHash('sha1').update(toSign + secret).digest('hex');
}

export function startFakeCloudinary(options: FakeCloudinaryOptions): Promise<Server> {
  const store = new Map<string, Stored>();
  const basic = `Basic ${Buffer.from(`${options.apiKey}:${options.apiSecret}`).toString('base64')}`;
  const base = `/v1_1/${options.cloudName}`;

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const json = (status: number, body: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': options.allowedOrigin });
      res.end(JSON.stringify(body));
    };

    // the picture itself, as the CDN would serve it
    const served = /^\/(?:image|video)\/upload\/(.+)\.(jpg|png|webp|mp4|webm)$/.exec(url.pathname);
    if (req.method === 'GET' && served) {
      const found = store.get(decodeURIComponent(served[1] as string));
      if (!found) return json(404, { error: { message: 'Resource not found' } });
      res.writeHead(200, { 'Content-Type': found.contentType, 'Access-Control-Allow-Origin': options.allowedOrigin, 'Cross-Origin-Resource-Policy': 'cross-origin', 'Accept-Ranges': 'none' });
      return res.end(found.bytes);
    }

    const uploadKind = url.pathname === `${base}/image/upload` ? 'image' : url.pathname === `${base}/video/upload` ? 'video' : null;
    if (req.method === 'POST' && uploadKind) {
      const form = await new Request(`http://127.0.0.1${req.url}`, {
        method: 'POST',
        headers: req.headers as Record<string, string>,
        body: Readable.toWeb(req as IncomingMessage) as ReadableStream,
        duplex: 'half',
      } as RequestInit).formData();
      const fields: Record<string, string> = {};
      for (const [name, value] of form.entries()) if (typeof value === 'string') fields[name] = value;
      if (fields['api_key'] !== options.apiKey) return json(401, { error: { message: 'Invalid api_key' } });
      if (fields['signature'] !== expectedSignature(fields, options.apiSecret)) return json(401, { error: { message: 'Invalid Signature' } });
      const age = Date.now() / 1000 - Number(fields['timestamp']);
      if (!(age < 3600 && age > -3600)) return json(401, { error: { message: 'Stale request' } });
      const file = form.get('file');
      if (!(file instanceof Blob)) return json(400, { error: { message: 'Missing required parameter - file' } });
      const bytes = Buffer.from(await file.arrayBuffer());
      // the file must be what the endpoint says it is: an image endpoint refuses a video and the other way round
      const kind = FORMATS.find((candidate) => candidate.kind === uploadKind && candidate.matches(bytes));
      const allowed = (fields['allowed_formats'] ?? '').split(',');
      if (!kind || (fields['allowed_formats'] && !allowed.includes(kind.format))) return json(400, { error: { message: 'Invalid image file' } });
      const publicId = fields['public_id'] ?? '';
      store.set(publicId, { bytes, format: kind.format, contentType: kind.contentType, kind: kind.kind });
      return json(200, {
        public_id: publicId,
        secure_url: `http://127.0.0.1:${options.port}/${kind.kind}/upload/${publicId}.${kind.format}`,
        bytes: bytes.length,
        format: kind.format,
      });
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Allow-Origin': options.allowedOrigin, 'Access-Control-Allow-Methods': 'POST' });
      return res.end();
    }

    if (req.headers.authorization !== basic) return json(401, { error: { message: 'Invalid credentials' } });

    const lookupKind = /^\/v1_1\/[^/]+\/resources\/(image|video)\/upload\//.exec(url.pathname)?.[1];
    const lookup = `${base}/resources/${lookupKind}/upload/`;
    if (req.method === 'GET' && lookupKind && url.pathname.startsWith(lookup)) {
      const publicId = url.pathname.slice(lookup.length).split('/').map(decodeURIComponent).join('/');
      const found = store.get(publicId);
      if (!found || found.kind !== lookupKind) return json(404, { error: { message: 'Resource not found' } });
      return json(200, {
        public_id: publicId,
        bytes: found.bytes.length,
        format: found.format,
        secure_url: `http://127.0.0.1:${options.port}/${found.kind}/upload/${publicId}.${found.format}`,
      });
    }
    if (req.method === 'DELETE' && (url.pathname === `${base}/resources/image/upload` || url.pathname === `${base}/resources/video/upload`)) {
      let raw = '';
      for await (const chunk of req) raw += String(chunk);
      const publicId = new URLSearchParams(raw).get('public_ids[]') ?? '';
      store.delete(publicId);
      return json(200, { deleted: { [publicId]: 'deleted' }, partial: false });
    }
    return json(404, {});
  });

  return new Promise((resolve) => server.listen(options.port, '127.0.0.1', () => resolve(server)));
}
