#!/usr/bin/env node
// =====================================================
// Loek it Up — deploy naar Webreus via FTP(S)
//
//   node deploy.mjs            uploadt alleen gewijzigde bestanden
//   node deploy.mjs --dry      laat zien wat er geüpload zou worden
//   node deploy.mjs --all      uploadt alles opnieuw
//
// Instellingen staan in .deploy.env (zie .deploy.env.example).
// Gebruikt curl (zit standaard in Windows 10/11). Verwijdert nooit iets op de server.
// =====================================================

import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = new Set(process.argv.slice(2));
const DRY = args.has('--dry');
const ALL = args.has('--all');
// --only=api/,app.js  → alleen bestanden die met een van deze paden beginnen
const ONLY = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const STATE_FILE = '.deploy-state.json';

// Bestanden/mappen die NIET naar de server gaan
const EXCLUDE = [
    /^\.git/, /^\.claude\//, /^\.deploy/, /^\.vscode\//, /^node_modules\//,
    /^flutter\//, /^supabase\//, /^supabase-.*\.sql$/, /^tools\//,
    /^extension\//, /^examples\//, /^fix_.*\.(js|py)$/, /^inject_helper\.js$/,
    /^deploy\.mjs$/, /^package(-lock)?\.json$/, /(^|\/)README\.md$/i,
    /^pebble\/(?!config\/)/, // alleen de instellingenpagina van de Pebble-app gaat online
    /^api\/config\.sample\.php$/, /^api\/supabase-export\.json$/, /^CLAUDE\.md$/,
];

function loadEnv() {
    if (!existsSync('.deploy.env')) {
        console.error('Geen .deploy.env gevonden. Kopieer .deploy.env.example naar .deploy.env en vul je FTP-gegevens in.');
        process.exit(1);
    }
    const env = {};
    for (const line of readFileSync('.deploy.env', 'utf8').split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
        if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
    for (const k of ['FTP_HOST', 'FTP_USER', 'FTP_PASS', 'FTP_DIR']) {
        if (!env[k]) { console.error(`${k} ontbreekt in .deploy.env`); process.exit(1); }
    }
    return env;
}

function listFiles() {
    const out = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8' });
    const files = out.split('\0').filter(Boolean).filter(f => existsSync(f));
    // config.php staat in .gitignore maar moet wél mee
    if (existsSync('api/config.php')) files.push('api/config.php');
    return [...new Set(files)]
        .filter(f => !EXCLUDE.some(rx => rx.test(f)))
        .filter(f => ONLY.length === 0 || ONLY.some(p => f === p || f.startsWith(p)))
        .sort();
}

const hashFile = f => createHash('sha1').update(readFileSync(f)).digest('hex');
const encPath = p => p.split('/').map(encodeURIComponent).join('/');
const cfgQuote = s => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';

const env = loadEnv();
const state = existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, 'utf8')) : {};
const files = listFiles();
const changed = files.filter(f => ALL || state[f] !== hashFile(f));

if (changed.length === 0) {
    console.log('Alles is al up-to-date.');
    process.exit(0);
}

console.log(`${changed.length} bestand(en) te uploaden:`);
changed.forEach(f => console.log('  ' + f));
if (DRY) process.exit(0);

const secure = (env.FTP_SECURE || 'true') !== 'false';
const base = `ftp://${env.FTP_HOST}${env.FTP_PORT ? ':' + env.FTP_PORT : ''}/${env.FTP_DIR.replace(/^\/+|\/+$/g, '')}/`;
const tmp = mkdtempSync(join(tmpdir(), 'loek-deploy-'));

try {
    // Inloggegevens via een tijdelijk curl-configbestand, zodat ze niet in de proceslijst staan
    const common = [
        `user = ${cfgQuote(env.FTP_USER + ':' + env.FTP_PASS)}`,
        'ftp-create-dirs',
        'fail',
        'silent',
        'show-error',
        'ftp-pasv',
        ...(secure ? ['ssl-reqd'] : []),
        ...(env.FTP_INSECURE === 'true' ? ['insecure'] : []),
    ];

    // Webreus weigert soms (FTP 451) als er meerdere uploads over één verbinding gaan.
    // Daarom: batch proberen; lukt dat niet, dan elk bestand los (eigen verbinding), met retries.
    const BATCH = 10;
    const RETRIES = 3;
    const sleep = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
    const cfgFile = join(tmp, 'curl.cfg');
    const runCurl = files => {
        const cfg = [...common];
        for (const f of files) {
            cfg.push(`upload-file = ${cfgQuote(f)}`);
            cfg.push(`url = ${cfgQuote(base + encPath(f))}`);
        }
        writeFileSync(cfgFile, cfg.join('\n') + '\n', { mode: 0o600 });
        return spawnSync('curl', ['-K', cfgFile], { stdio: ['ignore', 'inherit', 'pipe'], encoding: 'utf8' });
    };
    let done = 0;
    for (let i = 0; i < changed.length; i += BATCH) {
        const batch = changed.slice(i, i + BATCH);
        let r = runCurl(batch);
        if (r.status !== 0) {
            for (const f of batch) {
                for (let attempt = 1; attempt <= RETRIES; attempt++) {
                    r = runCurl([f]);
                    if (r.status === 0) break;
                    if (attempt < RETRIES) sleep(5000 * attempt);
                }
                if (r.status !== 0) {
                    console.error(`  ✗ ${f}`);
                    break;
                }
            }
        }
        if (r.status !== 0) {
            process.stderr.write(r.stderr || '');
            console.error(`\nUpload mislukt (curl exit ${r.status}). Bestanden tot nu toe zijn opgeslagen in ${STATE_FILE}.`);
            if (r.status === 35 || r.status === 60) console.error('Tip: TLS-probleem. Probeer FTP_INSECURE=true of het servernaam-adres van Webreus als FTP_HOST.');
            if (r.status === 67) console.error('Tip: inloggen geweigerd, controleer FTP_USER/FTP_PASS.');
            process.exitCode = 1;
            break;
        }
        for (const f of batch) state[f] = hashFile(f);
        writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
        done += batch.length;
        console.log(`  ✓ ${done}/${changed.length}`);
    }
} finally {
    rmSync(tmp, { recursive: true, force: true });
}

if (!process.exitCode) console.log('\nKlaar! Deploy voltooid.');
