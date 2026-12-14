import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, 'dist');
const INDEX_HTML = path.join(DIST_DIR, 'index.html');

const PORT = Number(process.env.PORT) || 3000;
const API_UPSTREAM = (process.env.API_UPSTREAM || 'http://3.88.233.218').replace(/\/+$/, '');
const UPSTREAM_URL = new URL(API_UPSTREAM);
const UPSTREAM_CLIENT = UPSTREAM_URL.protocol === 'https:' ? https : http;
const PROXY_TIMEOUT_MS = 60_000;

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.otf': 'font/otf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function proxyApiRequest(req, res) {
  const upstreamPath =
    UPSTREAM_URL.pathname === '/'
      ? req.url || '/'
      : `${UPSTREAM_URL.pathname.replace(/\/+$/, '')}${req.url || '/'}`;

  const headers = { ...req.headers };
  headers.host = UPSTREAM_URL.host;
  delete headers.connection;
  delete headers['keep-alive'];

  const remoteIp = req.socket.remoteAddress;
  if (remoteIp) {
    headers['x-forwarded-for'] = headers['x-forwarded-for']
      ? `${headers['x-forwarded-for']}, ${remoteIp}`
      : remoteIp;
  }
  if (!headers['x-forwarded-proto']) {
    headers['x-forwarded-proto'] = 'https';
  }

  const proxyReq = UPSTREAM_CLIENT.request(
    {
      protocol: UPSTREAM_URL.protocol,
      hostname: UPSTREAM_URL.hostname,
      port: UPSTREAM_URL.port || (UPSTREAM_URL.protocol === 'https:' ? 443 : 80),
      method: req.method,
      path: upstreamPath,
      headers,
      timeout: PROXY_TIMEOUT_MS,
    },
    (proxyRes) => {
      const responseHeaders = { ...proxyRes.headers };
      delete responseHeaders['transfer-encoding'];
      res.writeHead(proxyRes.statusCode || 502, responseHeaders);
      proxyRes.pipe(res);
    },
  );

  proxyReq.on('timeout', () => {
    proxyReq.destroy(new Error('Upstream request timed out'));
  });

  proxyReq.on('error', (err) => {
    if (res.headersSent) {
      res.destroy(err);
      return;
    }
    sendJson(res, 502, {
      message: 'Unable to reach backend service',
      error: err.message,
    });
  });

  req.on('aborted', () => {
    proxyReq.destroy();
  });

  req.pipe(proxyReq);
}

function serveFile(req, res, filePath, isHtml) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const isImmutable = !isHtml && filePath.includes(`${path.sep}_expo${path.sep}static${path.sep}`);
  const cacheControl = isHtml
    ? 'no-cache'
    : isImmutable
      ? 'public, max-age=31536000, immutable'
      : 'public, max-age=3600';

  fs.stat(filePath, (statErr, stats) => {
    if (statErr || !stats.isFile()) {
      sendJson(res, 404, { message: 'Not found' });
      return;
    }

    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': contentType,
      'Content-Length': stats.size,
      'Cache-Control': cacheControl,
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) {
        sendJson(res, 500, { message: 'Failed to read static asset' });
      } else {
        res.destroy();
      }
    });
    stream.pipe(res);
  });
}

function handleStaticRequest(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 405, { message: 'Method not allowed' });
    return;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    sendJson(res, 400, { message: 'Bad request' });
    return;
  }

  const relativePath = decodedPath.replace(/^\/+/, '');
  const candidate = path.resolve(DIST_DIR, relativePath || 'index.html');

  if (candidate !== DIST_DIR && !candidate.startsWith(`${DIST_DIR}${path.sep}`)) {
    sendJson(res, 403, { message: 'Forbidden' });
    return;
  }

  fs.stat(candidate, (err, stats) => {
    if (!err && stats.isFile()) {
      serveFile(req, res, candidate, candidate === INDEX_HTML);
      return;
    }

    if (path.extname(decodedPath)) {
      sendJson(res, 404, { message: 'Not found' });
      return;
    }

    serveFile(req, res, INDEX_HTML, true);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (url.pathname === '/health') {
    sendJson(res, 200, { status: 'ok' });
    return;
  }

  if (url.pathname === '/api/v1' || url.pathname.startsWith('/api/v1/')) {
    proxyApiRequest(req, res);
    return;
  }

  handleStaticRequest(req, res, url.pathname);
});

server.listen(PORT, () => {
  process.stdout.write(
    `StitchFlow web server listening on port ${PORT} (API_UPSTREAM=${API_UPSTREAM})\n`,
  );
});

function shutdown() {
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
