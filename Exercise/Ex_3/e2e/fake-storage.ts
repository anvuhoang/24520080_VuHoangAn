// Exercise/Ex_3/e2e/fake-storage.ts — a TEST DOUBLE for Cloudflare R2 / AWS S3, used only by the end-to-end tests.
// For a presigned PUT it recomputes the SigV4 signature with AWS's own signing library from the request that actually
// arrived, so a different content type, size, key or an expired URL is refused as a real bucket would refuse it.
// It is not R2: server-side calls (HEAD, PUT with an Authorization header) are only checked for the access key id.
import { HttpRequest } from '@smithy/protocol-http';
import { SignatureV4 } from '@smithy/signature-v4';
import { createHash, createHmac, type BinaryLike } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

export interface FakeStorageOptions {
  port: number;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  allowedOrigin: string;
}

// the hash object SignatureV4 asks for: HMAC when it is given a key, a plain hash otherwise
class Sha256 {
  private readonly hash;
  constructor(secret?: unknown) {
    this.hash = secret ? createHmac('sha256', secret as BinaryLike) : createHash('sha256');
  }
  update(data: unknown) {
    this.hash.update(data as BinaryLike);
  }
  async digest() {
    return new Uint8Array(this.hash.digest());
  }
}

const PRESIGN_PARAMS = new Set(['X-Amz-Algorithm', 'X-Amz-Credential', 'X-Amz-Date', 'X-Amz-Expires', 'X-Amz-SignedHeaders', 'X-Amz-Signature']);

function parseAmzDate(value: string): Date {
  const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/.exec(value);
  if (!m) throw new Error('bad X-Amz-Date');
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6])));
}

async function signatureMatches(req: IncomingMessage, url: URL, options: FakeStorageOptions): Promise<boolean> {
  const params = url.searchParams;
  const signedHeaders = (params.get('X-Amz-SignedHeaders') ?? '').split(';');
  const date = parseAmzDate(params.get('X-Amz-Date') ?? '');
  const expiresIn = Number(params.get('X-Amz-Expires'));
  if (!(Date.now() < date.getTime() + expiresIn * 1000)) return false;

  const headers: Record<string, string> = {};
  for (const name of signedHeaders) headers[name] = String(req.headers[name] ?? '');
  // the payload hash of a presigned URL travels in the query; the signer reads it from this (unsigned) header
  const payloadHash = params.get('X-Amz-Content-Sha256') ?? 'UNSIGNED-PAYLOAD';
  headers['x-amz-content-sha256'] = payloadHash;
  const query: Record<string, string> = {};
  for (const [name, value] of params) if (!PRESIGN_PARAMS.has(name)) query[name] = value;

  const signer = new SignatureV4({
    credentials: { accessKeyId: options.accessKeyId, secretAccessKey: options.secretAccessKey },
    region: 'auto',
    service: 's3',
    sha256: Sha256,
    uriEscapePath: false,
    applyChecksum: false,
  });
  const expected = await signer.presign(
    new HttpRequest({ method: 'PUT', protocol: 'http:', hostname: '127.0.0.1', port: options.port, path: url.pathname, query, headers }),
    {
      signingDate: date,
      expiresIn,
      signableHeaders: new Set(signedHeaders),
      unsignableHeaders: new Set(['x-amz-content-sha256']),
      unhoistableHeaders: new Set([...signedHeaders, 'x-amz-content-sha256']),
    }
  );
  return expected.query?.['X-Amz-Signature'] === params.get('X-Amz-Signature');
}

const readBody = (req: IncomingMessage) =>
  new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });

export function startFakeStorage(options: FakeStorageOptions): Promise<Server> {
  const objects = new Map<string, { body: Buffer; contentType: string }>();
  const prefix = `/${options.bucket}/`;

  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${options.port}`);
    res.setHeader('Access-Control-Allow-Origin', options.allowedOrigin);
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Allow-Methods': 'PUT, GET', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Max-Age': '60' });
      return res.end();
    }
    if (!url.pathname.startsWith(prefix)) return res.writeHead(404).end();
    const key = decodeURIComponent(url.pathname.slice(prefix.length));
    const bySdk = String(req.headers['authorization'] ?? '').includes(`Credential=${options.accessKeyId}/`);

    if (req.method === 'PUT') {
      const presigned = url.searchParams.has('X-Amz-Signature');
      if (presigned ? !(await signatureMatches(req, url, options)) : !bySdk) {
        req.resume();
        return res.writeHead(403, { 'Content-Type': 'application/xml' }).end('<Error><Code>SignatureDoesNotMatch</Code></Error>');
      }
      objects.set(key, { body: await readBody(req), contentType: String(req.headers['content-type'] ?? 'application/octet-stream') });
      return res.writeHead(200, { ETag: '"fake"' }).end();
    }

    const object = objects.get(key);
    if (req.method === 'HEAD') {
      if (!bySdk) return res.writeHead(403).end();
      return object ? res.writeHead(200, { 'Content-Length': object.body.length, 'Content-Type': object.contentType }).end() : res.writeHead(404).end();
    }
    if (req.method === 'GET' && object) {
      return res.writeHead(200, { 'Content-Type': object.contentType, 'Cross-Origin-Resource-Policy': 'cross-origin', 'X-Content-Type-Options': 'nosniff' }).end(object.body);
    }
    return res.writeHead(404).end();
  };

  const server = createServer((req, res) => {
    handle(req, res).catch(() => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });
  return new Promise((resolve) => server.listen(options.port, '127.0.0.1', () => resolve(server)));
}
