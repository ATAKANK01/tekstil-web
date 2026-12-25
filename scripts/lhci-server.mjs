import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const staticRoot = path.join(root, 'dist');
const port = Number(process.env.LHCI_PORT || 4173);
const host = '127.0.0.1';

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8'
};

const headersRaw = await fs.readFile(path.join(staticRoot, '_headers'), 'utf8').catch(() => '');
const globalBlock = headersRaw.split(/\r?\n\r?\n/)[0] || '';
const securityHeaders = Object.fromEntries(
  [...globalBlock.matchAll(/^\s{2}([A-Za-z][A-Za-z-]+):\s*(.+)$/gm)].map((m) => [m[1].toLowerCase(), m[2].trim()])
);

async function resolveFile(pathname) {
  const clean = decodeURIComponent(pathname).replace(/^\/+/, '');
  const candidates = !clean
    ? ['index.html']
    : clean.endsWith('/')
      ? [path.join(clean, 'index.html')]
      : [clean, `${clean}.html`, path.join(clean, 'index.html')];
  for (const rel of candidates) {
    const abs = path.resolve(staticRoot, rel);
    if (abs !== staticRoot && !abs.startsWith(`${staticRoot}${path.sep}`)) return null;
    try {
      const stat = await fs.stat(abs);
      if (stat.isFile()) return abs;
    } catch { /* try next candidate */ }
  }
  return null;
}

const server = http.createServer(async (request, response) => {
  const pathname = new URL(request.url || '/', `http://${host}:${port}`).pathname;
  const target = await resolveFile(pathname);
  if (!target) {
    const notFoundPath = path.join(staticRoot, pathname.startsWith('/en/') ? 'en/404.html' : '404.html');
    const body = await fs.readFile(notFoundPath).catch(() => 'Not found');
    response.writeHead(404, { 'content-type': 'text/html; charset=utf-8', ...securityHeaders });
    if (request.method === 'HEAD') response.end();
    else response.end(body);
    return;
  }
  const data = await fs.readFile(target);
  const isImmutable = pathname.startsWith('/assets/');
  response.writeHead(200, {
    'content-type': mime[path.extname(target).toLowerCase()] || 'application/octet-stream',
    'cache-control': isImmutable ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate',
    ...securityHeaders
  });
  if (request.method === 'HEAD') response.end();
  else response.end(data);
});

server.listen(port, host, () => {
  console.log(`LHCI server listening on http://${host}:${port}`);
});
