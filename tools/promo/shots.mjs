// Maakt referentie-screenshots van de echte app (alleen lokaal, met demolijst).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(process.env.PUPPETEER_DIR, 'x.js'));
const puppeteer = require('puppeteer-core');
const out = path.join(here, 'out', 'ref'); mkdirSync(out, { recursive: true });
const W = [["la maison","het huis"],["la bibliothèque","de bibliotheek"],["le vélo","de fiets"],["la fenêtre","het raam"],["la cuisine","de keuken"],["la voiture","de auto"],["la chaise","de stoel"],["la pomme","de appel"],["l'écureuil","de eekhoorn"],["la grenouille","de kikker"],["le tournevis","de schroevendraaier"],["le pamplemousse","de grapefruit"]];
const mk = (id, title, subject, words) => ({ id, title, langFrom: subject, langTo: 'nederlands', subject, icon: 'fa-book', isPublic: false, createdAt: new Date().toISOString(), words: words.map((w, i) => ({ id: id + 'w' + i, term: w[0], definition: w[1], stats: { correct: 3, wrong: i % 3 } })) });
const lists = [mk('demo1', 'Frans H3', 'frans', W), mk('demo2', 'Duits Kapitel 4', 'duits', [['der Hund', 'de hond']]), mk('demo3', 'English Unit 2', 'engels', [['the dog', 'de hond']])];
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
for (const [vw, vh, tag] of [[1440, 900, 'd'], [430, 932, 'm']]) {
  const p = await b.newPage(); await p.setViewport({ width: vw, height: vh, deviceScaleFactor: 2 });
  await p.goto('http://127.0.0.1:8765/', { waitUntil: 'domcontentloaded' });
  await p.evaluate(l => { localStorage.clear(); localStorage.setItem('wordLists', JSON.stringify(l)); }, lists);
  await p.goto('http://127.0.0.1:8765/', { waitUntil: 'networkidle2' });
  const snap = async n => { await new Promise(r => setTimeout(r, 700)); await p.screenshot({ path: path.join(out, `${tag}-${n}.png`) }); };
  await snap('home');
  await p.evaluate(() => window.scrollTo(0, 600)); await snap('home2'); await p.evaluate(() => window.scrollTo(0, 0));
  await p.evaluate(() => showListDetail('demo1')); await snap('list');
  await p.evaluate(() => { document.querySelector('.study-modes, .mode-card')?.scrollIntoView(); }); await snap('modes');
  await p.evaluate(() => { startStudyMode('typing'); confirmStartStudy(); }); await snap('typing');
  await p.keyboard.type('de bibliotheek'); await snap('typing2'); await p.keyboard.press('Enter'); await snap('typing3');
  await p.evaluate(() => { showListDetail('demo1'); startStudyMode('connect'); }); await snap('connect');
  await p.evaluate(() => { showListDetail('demo1'); startStudyMode('cards'); confirmStartStudy(); }); await snap('cards');
  await p.evaluate(() => { showListDetail('demo1'); startEmergencyCram && startEmergencyCram(); }); await snap('cram');
  await p.evaluate(() => { try { showComplete(); } catch (e) {} }); await snap('complete');
  await p.close();
}
await b.close(); console.log('ok');
