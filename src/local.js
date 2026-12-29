import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';

const types = {
  '.html':'text/html; charset=utf-8', '.htm':'text/html; charset=utf-8',
  '.js':'text/javascript; charset=utf-8', '.mjs':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.json':'application/json', '.wasm':'application/wasm',
  '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.gif':'image/gif',
  '.svg':'image/svg+xml', '.webp':'image/webp', '.avif':'image/avif', '.ico':'image/x-icon',
  '.woff':'font/woff', '.woff2':'font/woff2', '.ttf':'font/ttf', '.mp4':'video/mp4',
  '.webm':'video/webm', '.mp3':'audio/mpeg', '.ogg':'audio/ogg', '.wav':'audio/wav',
  '.glb':'model/gltf-binary', '.gltf':'model/gltf+json',
};
function inside(root, path) {
  const rel = relative(root, path);
  return !(rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel));
}

export async function siteFor(target) {
  if (/^https?:\/\//i.test(target)) {
    const url = new URL(target);
    if (url.username || url.password) throw new Error('URLs with embedded credentials are not supported.');
    return { url: url.href, label: publicUrl(url.href), close: async () => {} };
  }
  const root = await realpath(resolve(target));
  if (!(await stat(root)).isDirectory()) throw new Error('Pass a website URL or a folder containing index.html.');
  const server = createServer(async (req, res) => {
    try {
      if (!['GET','HEAD'].includes(req.method)) {
        res.writeHead(405).end();
        return;
      }
      const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (pathname.includes('\\') || pathname.includes('\0') ||
          pathname.includes(':') || pathname.split('/').some(part => part.startsWith('.'))) {
        res.writeHead(403).end();
        return;
      }
      let path = await realpath(resolve(root, '.' + pathname));
      if (!inside(root, path)) { res.writeHead(403).end(); return; }
      if ((await stat(path)).isDirectory()) path = await realpath(resolve(path, 'index.html'));
      if (!inside(root, path) || !(await stat(path)).isFile()) { res.writeHead(404).end(); return; }
      res.writeHead(200, { 'Content-Type': types[extname(path).toLowerCase()] ?? 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff' });
      if (req.method === 'HEAD') res.end();
      else createReadStream(path).on('error', () => res.destroy()).pipe(res);
    } catch {
      if (res.headersSent) res.destroy();
      else res.writeHead(404).end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return {
    url: 'http://127.0.0.1:' + server.address().port + '/',
    label: null,
    close: async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); },
  };
}

export function publicUrl(raw, base) {
  try {
    const url = new URL(raw);
    if (!['http:','https:'].includes(url.protocol)) return url.protocol;
    if (base && url.origin === new URL(base).origin && url.hostname === '127.0.0.1') return url.pathname;
    return url.origin + url.pathname;
  } catch {
    return '(URL unavailable)';
  }
}
