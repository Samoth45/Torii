// V-05 local server: serves the test page for any path, a bundle, a runtime config with the DSN
// (read from the environment, never written to disk) and a fake API that answers 500.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

export async function startServer(port = 0) {
  const dsn = process.env.V05_SENTRY_DSN;
  if (!dsn) throw new Error('Missing environment variable V05_SENTRY_DSN');
  const bundle = await build({
    entryPoints: [new URL('./src/page.js', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')],
    bundle: true,
    format: 'iife',
    write: false,
    sourcemap: false,
    target: 'es2022',
  });
  const bundleJs = bundle.outputFiles[0].text;
  const html = await readFile(new URL('./src/index.html', import.meta.url), 'utf8');
  const config = `window.__V05_CONFIG = ${JSON.stringify({ dsn, release: 'v05-check@1.0.0' })};`;

  const server = http.createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    if (path === '/bundle.js') return send(res, 200, 'text/javascript', bundleJs);
    if (path === '/config.js') return send(res, 200, 'text/javascript', config);
    if (path.startsWith('/api/')) {
      req.resume();
      return send(res, 500, 'application/json', JSON.stringify({ error: { code: 'INTERNAL' } }));
    }
    if (path === '/favicon.ico') return send(res, 404, 'text/plain', '');
    return send(res, 200, 'text/html; charset=utf-8', html);
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  return { server, origin: `http://localhost:${server.address().port}` };
}

function send(res, status, type, body) {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(body);
}
