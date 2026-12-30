// Zero-dependency Node.js static file server for HomeCraft Tools
// Serves generated plain HTML5, CSS, JS, and assets from ./dist with Brotli/Gzip, ETag, and immutable caching
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.join(__dirname, 'dist');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  console.log('dist/index.html not found — running static build...');
  execFileSync(process.execPath, [path.join(__dirname, 'scripts', 'build.mjs')], {
    stdio: 'inherit',
  });
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const COMPRESSIBLE_EXTS = new Set(['.html', '.css', '.js', '.mjs', '.json', '.xml', '.txt', '.svg']);
const FINGERPRINTED_RE = /\.[a-f0-9]{8,}\.(css|js|mjs|webp|avif|jpg|jpeg|png|svg|woff2)$/i;
const VERSIONED_IMG_RE = /_\d{10,}\.(jpg|jpeg|png)$/i;
const OPT_IMG_RE = /[\\/]assets[\\/]images[\\/]opt[\\/]/i;

// Small in-memory cache of compressed buffers keyed by `${filePath}|${mtimeMs}|${encoding}`
const responseCache = new Map();
const MAX_CACHE_ENTRIES = 250;

function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; base-uri 'self'; object-src 'none'; form-action 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'"
  );
}

function resolveFile(urlPathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPathname);
  } catch {
    return null;
  }
  const normalized = path.posix.normalize(decoded);
  if (normalized.includes('\0')) return null;

  const relPath = normalized.replace(/^\/+/, '');
  const candidate = path.resolve(DIST_DIR, relPath);
  if (!candidate.startsWith(DIST_DIR + path.sep) && candidate !== DIST_DIR) {
    return null;
  }

  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return candidate;
  }

  const indexCandidate = path.join(candidate, 'index.html');
  if (
    indexCandidate.startsWith(DIST_DIR + path.sep) &&
    fs.existsSync(indexCandidate) &&
    fs.statSync(indexCandidate).isFile()
  ) {
    return indexCandidate;
  }

  return null;
}

function pickEncoding(acceptEncoding) {
  const header = String(acceptEncoding || '').toLowerCase();
  if (header.includes('br')) return 'br';
  if (header.includes('gzip')) return 'gzip';
  return null;
}

function getCacheControl(filePath, ext) {
  if (ext === '.html' || ext === '.xml' || ext === '.txt') {
    return 'public, max-age=0, must-revalidate';
  }
  const base = path.basename(filePath);
  if (FINGERPRINTED_RE.test(base) || VERSIONED_IMG_RE.test(base) || OPT_IMG_RE.test(filePath)) {
    return 'public, max-age=31536000, immutable';
  }
  return 'public, max-age=3600, must-revalidate';
}

function computeWeakEtag(stat, rawBuf) {
  if (rawBuf) {
    const hash = crypto.createHash('sha1').update(rawBuf).digest('hex').slice(0, 16);
    return `W/"${stat.size.toString(16)}-${hash}"`;
  }
  return `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
}

function etagMatches(ifNoneMatch, etag) {
  if (!ifNoneMatch) return false;
  const raw = String(ifNoneMatch).trim();
  if (raw === '*') return true;
  return raw.split(',').some((tag) => tag.trim() === etag || tag.trim().replace(/^W\//, '') === etag.replace(/^W\//, ''));
}

function getCachedCompressed(filePath, stat, encoding) {
  const key = `${filePath}|${stat.mtimeMs}|${encoding || 'raw'}`;
  const hit = responseCache.get(key);
  if (hit) return hit;

  const rawBuf = fs.readFileSync(filePath);
  const etag = computeWeakEtag(stat, rawBuf);
  let body = rawBuf;
  let contentEncoding = null;

  if (encoding === 'br') {
    body = zlib.brotliCompressSync(rawBuf, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 },
    });
    contentEncoding = 'br';
  } else if (encoding === 'gzip') {
    body = zlib.gzipSync(rawBuf, { level: 6 });
    contentEncoding = 'gzip';
  }

  const entry = { body, etag, contentEncoding };
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    responseCache.delete(oldestKey);
  }
  responseCache.set(key, entry);
  return entry;
}

function sendFileResponse(req, res, filePath, statusCode = 200) {
  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const cacheControl = statusCode === 404 ? 'no-cache' : getCacheControl(filePath, ext);
  const compressible = COMPRESSIBLE_EXTS.has(ext) && stat.size >= 256;
  const encoding = compressible ? pickEncoding(req.headers['accept-encoding']) : null;

  if (compressible) {
    const { body, etag, contentEncoding } = getCachedCompressed(filePath, stat, encoding);
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', cacheControl);

    if (statusCode === 200 && etagMatches(req.headers['if-none-match'], etag)) {
      res.writeHead(304);
      res.end();
      return;
    }

    const headers = {
      'Content-Type': mime,
      'Content-Length': body.length,
    };
    if (contentEncoding) headers['Content-Encoding'] = contentEncoding;

    res.writeHead(statusCode, headers);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    res.end(body);
    return;
  }

  const etag = computeWeakEtag(stat, null);
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', cacheControl);

  if (statusCode === 200 && etagMatches(req.headers['if-none-match'], etag)) {
    res.writeHead(304);
    res.end();
    return;
  }

  res.writeHead(statusCode, {
    'Content-Type': mime,
    'Content-Length': stat.size,
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end('Internal Server Error');
  });
  stream.pipe(res);
}

const server = http.createServer((req, res) => {
  setSecurityHeaders(res);

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  const rawUrl = req.url || '/';
  const pathname = rawUrl.split('?')[0].split('#')[0] || '/';
  const filePath = resolveFile(pathname);

  if (filePath) {
    sendFileResponse(req, res, filePath, 200);
    return;
  }

  const notFoundPage = path.join(DIST_DIR, '404.html');
  if (fs.existsSync(notFoundPage)) {
    sendFileResponse(req, res, notFoundPage, 404);
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('404 Not Found');
});

server.listen(PORT, HOST, () => {
  console.log(`HomeCraft Tools static server running at http://${HOST}:${PORT}`);
});
