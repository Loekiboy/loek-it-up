// Rendert promo.html frame-voor-frame met headless Chrome en encodeert met ffmpeg.
// Gebruik:
//   node render.mjs stills <9x16|16x9> [loop] t1 t2 ...   -> out/stills/<ar>-t.png
//   node render.mjs video  <9x16|16x9> [loop] [fps]        -> out/frames-<ar>.mp4
// Video wordt parallel gerenderd: WORKERS Chrome-instanties (standaard: helft van de CPU-threads, max 10)
// renderen elk een aaneengesloten stuk met een eigen x264-encoder; daarna worden de stukken
// zonder herencoderen aan elkaar geplakt.
// Start zelf een statische server op de projectroot.
// PUPPETEER_DIR = map met node_modules/puppeteer-core
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(process.env.PUPPETEER_DIR ? path.join(process.env.PUPPETEER_DIR, 'x.js') : import.meta.url);
const puppeteer = require('puppeteer-core');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const out = path.join(here, 'out');
mkdirSync(path.join(out, 'stills'), { recursive: true });

let [mode = 'stills', ar = '9x16', ...args] = process.argv.slice(2);
const loop = args[0] === 'loop'; if (loop) args.shift();
const [w, h] = ar === '16x9' ? [1920, 1080] : [1080, 1920];
// eigen statische server op de projectroot (geen externe server nodig)
const http = await import('node:http');
const { readFile } = await import('node:fs/promises');
const root = path.resolve(here, '..', '..');
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.mp3': 'audio/mpeg' };
const server = http.createServer(async (req, res) => {
  try {
    const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!p.startsWith(root)) throw 0;
    const data = await readFile(p);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p).toLowerCase()] || 'application/octet-stream' }); res.end(data);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/tools/promo/promo.html?render&ar=${ar}${loop ? '&loop' : ''}`;

async function openPage() {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--force-color-profile=srgb', '--hide-scrollbars'] });
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.error('PAGE ERROR', e.message));
  await page.goto(url, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => Promise.all([...document.images].map(i => i.decode().catch(() => {}))));
  return { browser, page };
}

if (mode === 'stills') {
  const { browser, page } = await openPage();
  for (const a of args) {
    const t = parseFloat(a);
    await page.evaluate(t => render(t), t);
    await page.screenshot({ path: path.join(out, 'stills', `${ar}-${t.toFixed(2)}.png`) });
  }
  await browser.close();
} else {
  const fps = parseInt(args[0] || '60', 10);
  const workers = parseInt(process.env.WORKERS || Math.min(10, Math.max(1, Math.floor(os.cpus().length / 2))), 10);
  const { browser: b0, page: p0 } = await openPage();
  const dur = await p0.evaluate(() => window.DURATION); await b0.close();
  const n = Math.round(dur * fps), per = Math.ceil(n / workers);
  const tmp = path.join(out, `parts-${ar}`); rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });
  const threads = Math.max(1, Math.floor(os.cpus().length / workers));
  let done = 0; const t0 = Date.now();
  console.log(`${n} frames, ${workers} workers`);
  const job = async k => {
    const a = k * per, b = Math.min(n, a + per); if (a >= b) return null;
    const file = path.join(tmp, `part${String(k).padStart(2, '0')}.mp4`);
    const { browser, page } = await openPage();
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-pix_fmt', 'yuv420p', '-tune', 'animation', '-threads', String(threads), file],
      { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let i = a; i < b; i++) {
      await page.evaluate(t => render(t), i / fps);
      const buf = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: w, height: h }, optimizeForSpeed: true });
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if (++done % 60 === 0) process.stdout.write(`\r${done}/${n}  (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    }
    ff.stdin.end(); await new Promise(r => ff.on('close', r)); await browser.close();
    return file;
  };
  const parts = (await Promise.all(Array.from({ length: workers }, (_, k) => job(k)))).filter(Boolean);
  const list = path.join(tmp, 'list.txt');
  writeFileSync(list, parts.map(f => `file '${f.replace(/\\/g, '/')}'`).join('\n'));
  await new Promise(r => spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', path.join(out, `frames-${ar}.mp4`)], { stdio: 'inherit' }).on('close', r));
  console.log(`\nklaar in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
server.close();
