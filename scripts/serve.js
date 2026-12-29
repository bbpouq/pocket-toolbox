// Local preview: npm start, then open the address it prints. /sub/ mimics a GitHub Pages project address.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../site', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff': 'font/woff' };

/** setRates puts text in place of rates.json; null takes it away, and undefined goes back to the file. */
export function serve(port = 0, version = String(Date.now())) {
  let rates;
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/sub(?=\/)/, '');
    const file = path.endsWith('/') ? `${path}index.html` : path;
    if (file === '/rates.json' && rates !== undefined) { res.writeHead(rates === null ? 404 : 200, { 'content-type': 'application/json' }).end(rates ?? ''); return; }
    try {
      let body = await readFile(join(root, file));
      if (file === '/sw.js') body = String(body).replace("VERSION = 'dev'", `VERSION = '${version}'`);
      res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
    } catch { res.writeHead(404).end('Not found'); }
  });
  return new Promise((ok) => { server.listen(port, '127.0.0.1', () => ok({ server, url: `http://localhost:${server.address().port}/sub/`, setVersion: (v) => { version = v; }, setRates: (text) => { rates = text; } })); });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`Open ${(await serve(Number(process.env.PORT ?? 8080))).url}`);
