// Screenshot-hulpje voor de modules: start een statische server op de repo-root,
// opent een pagina in headless Chrome en maakt screenshots op gegeven tijden.
//   node snap.mjs <pagina.html relatief aan web/> <uitmap> [t1 t2 ...]
// De pagina moet window.render(t) hebben (en optioneel window.ready, een Promise).
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..', '..', '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.css': 'text/css', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
export async function startServer() {
  const server = http.createServer(async (req, res) => {
    try {
      const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
      if (!p.startsWith(root)) throw 0;
      const data = await readFile(p);
      res.writeHead(200, { 'Content-Type': MIME[path.extname(p).toLowerCase()] || 'application/octet-stream' }); res.end(data);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return server;
}
export const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const LAUNCH = { executablePath: CHROME, headless: true, args: ['--force-color-profile=srgb', '--hide-scrollbars', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] };
export function pageUrl(server, rel, query = '') {
  const webRel = path.relative(root, path.join(here, rel)).split(path.sep).map(encodeURIComponent).join('/');
  return `http://127.0.0.1:${server.address().port}/${webRel}${query}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [rel, outDir, ...ts] = process.argv.slice(2);
  const server = await startServer();
  const browser = await puppeteer.launch(LAUNCH);
  const page = await browser.newPage();
  await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.error('PAGE ERROR', e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warn') console.error('console.' + m.type(), m.text()); });
  await page.goto(pageUrl(server, rel, '?render'), { waitUntil: 'networkidle0' });
  await page.evaluate(() => window.ready || null);
  await mkdir(outDir, { recursive: true });
  for (const t of (ts.length ? ts : ['0'])) {
    await page.evaluate(t => window.render(t), parseFloat(t));
    const f = path.join(outDir, `${path.basename(rel, '.html')}-${t}.png`);
    await page.screenshot({ path: f });
    console.log(f);
  }
  await browser.close(); server.close();
}
