// Rendert web/index.html frame-voor-frame (headless Chrome) en zet er de audio onder.
//   node render.mjs [fps=30] [van] [tot]      -> ../build/in-this-town.mp4
//   node render.mjs stills t1 t2 ...         -> ../build/stills/*.png
// WORKERS=n om het aantal parallelle Chrome-instanties te kiezen.
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { startServer, LAUNCH, pageUrl } from './snap.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const build = path.resolve(here, '..', 'build');
const W = 1080, H = 1920;
const server = await startServer();
const url = pageUrl(server, 'index.html', '?render');

async function openPage() {
  const browser = await puppeteer.launch(LAUNCH);
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.error('PAGE ERROR', e.message));
  page.on('console', m => { if (m.type() === 'error') console.error('console.error', m.text()); });
  await page.goto(url, { waitUntil: 'networkidle0' });
  await page.evaluate(() => window.ready);
  await page.evaluate(() => document.fonts.ready);
  return { browser, page };
}

const args = process.argv.slice(2);
if (args[0] === 'stills') {
  const dir = path.join(build, 'stills'); mkdirSync(dir, { recursive: true });
  const { browser, page } = await openPage();
  for (const a of args.slice(1)) {
    const t = parseFloat(a);
    await page.evaluate(t => window.render(t), t);
    const f = path.join(dir, `t${t.toFixed(2).padStart(6, '0')}.png`);
    await page.screenshot({ path: f }); console.log(f);
  }
  await browser.close();
} else {
  const fps = parseInt(args[0] || '30', 10);
  const { browser: b0, page: p0 } = await openPage();
  const dur = await p0.evaluate(() => window.DURATION); await b0.close();
  const from = args[1] ? parseFloat(args[1]) : 0, to = args[2] ? parseFloat(args[2]) : dur;
  const f0 = Math.round(from * fps), n = Math.round(to * fps) - f0;
  const workers = parseInt(process.env.WORKERS || 3, 10);
  const per = Math.ceil(n / workers);
  const tmp = path.join(build, 'parts'); rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });
  let done = 0; const t0 = Date.now();
  console.log(`${n} frames @${fps}fps, ${workers} workers`);
  const BATCH = 30;
  const job = async k => {
    const a = k * per, b = Math.min(n, a + per); if (a >= b) return null;
    const file = path.join(tmp, `part${String(k).padStart(2, '0')}.h264`);
    const { browser, page } = await openPage();
    await page.evaluate(fps => window.encStart(fps), fps);
    const chunks = [];
    for (let i = a; i < b; i += BATCH) {
      const m = Math.min(BATCH, b - i);
      // eerste frame van elk deel is een keyframe (i % 60 of deelstart)
      chunks.push(Buffer.from(await page.evaluate((i, m, f0) => window.encBatch(i, m, f0), i, m, f0), 'base64'));
      done += m; process.stdout.write(`\r${done}/${n}  (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    }
    chunks.push(Buffer.from(await page.evaluate(() => window.encTake(true)), 'base64'));
    writeFileSync(file, Buffer.concat(chunks));
    await browser.close();
    return file;
  };
  const parts = (await Promise.all(Array.from({ length: workers }, (_, k) => job(k)))).filter(Boolean);
  const all = path.join(tmp, 'all.h264');
  writeFileSync(all, Buffer.concat(parts.map(f => readFileSync(f))));
  const frames = path.join(build, 'frames.mp4');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-fflags', '+genpts', '-r', String(fps), '-i', all, '-c', 'copy', '-video_track_timescale', String(fps * 1000), frames], { stdio: 'inherit' });
  const audio = path.join(build, 'audio.wav');
  const out = path.join(build, from === 0 && to === dur ? 'in-this-town.mp4' : `preview-${from}-${to}.mp4`);
  if (existsSync(audio)) {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', frames, '-ss', String(from), '-t', String(to - from), '-i', audio,
      '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', out], { stdio: 'inherit' });
  }
  console.log(`\nklaar in ${((Date.now() - t0) / 1000).toFixed(0)} s -> ${out}`);
}
server.close();
