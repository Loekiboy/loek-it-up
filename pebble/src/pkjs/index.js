// Loek it Up voor Pebble: telefoon-deel (PebbleKit JS, ES5).
// Protocol en gedrag: zie pebble/SPEC.md.

var keys = require('message_keys');

var API_BASE = 'https://loek.oerlemans.tv/loek-it-up/api/?action=';
var CONFIG_URL = 'https://loek.oerlemans.tv/loek-it-up/pebble/config/';
var VERSION = '1.0.0';

var US = '\x1f';
var RS = '\x1e';
var CHUNK_BYTES = 900;
var XHR_TIMEOUT = 15000;
var SAVE_DELAY = 4000;
var RETRY_DELAY = 60000;

var T_LISTS = 1, T_WORDS = 2, T_STATUS = 3, T_SETTINGS = 4, T_ERROR = 5;
var T_GET_LISTS = 10, T_GET_WORDS = 11, T_RESULT = 12, T_SESSION_END = 13, T_SET_PREFS = 14;

var DEFAULT_SETTINGS = {
  Direction: 0,
  Shuffle: 1,
  Vibrate: 1,
  ReminderHour: -1,
  ReminderMinute: 0,
  Accent: 0xFFD93D
};

// ---------- opslag ----------

function lsGet(key, def) {
  try {
    var raw = localStorage.getItem(key);
    if (raw === null || raw === undefined || raw === '') return def;
    return JSON.parse(raw);
  } catch (e) {
    return def;
  }
}

function lsSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    console.log('localStorage schrijven mislukt (' + key + ')');
    return false;
  }
}

function lsRemove(key) {
  try { localStorage.removeItem(key); } catch (e) {}
}

function getToken() {
  var t = lsGet('loek_token', '');
  return typeof t === 'string' ? t : '';
}

function getEmail() {
  var t = lsGet('loek_email', '');
  return typeof t === 'string' ? t : '';
}

function parseAccent(v) {
  if (typeof v === 'string') {
    var s = v.replace(/^#/, '').replace(/^0x/i, '');
    if (/^[0-9a-fA-F]{6}$/.test(s)) return parseInt(s, 16);
    return DEFAULT_SETTINGS.Accent;
  }
  if (typeof v === 'number' && v >= 0 && v <= 0xFFFFFF) return Math.floor(v);
  return DEFAULT_SETTINGS.Accent;
}

function intIn(v, min, max, def) {
  var n = parseInt(v, 10);
  if (isNaN(n) || n < min || n > max) return def;
  return n;
}

function normalizeSettings(s) {
  s = s || {};
  return {
    Direction: intIn(s.Direction, 0, 2, DEFAULT_SETTINGS.Direction),
    Shuffle: s.Shuffle === undefined ? DEFAULT_SETTINGS.Shuffle : (s.Shuffle ? 1 : 0),
    Vibrate: s.Vibrate === undefined ? DEFAULT_SETTINGS.Vibrate : (s.Vibrate ? 1 : 0),
    ReminderHour: intIn(s.ReminderHour, -1, 23, DEFAULT_SETTINGS.ReminderHour),
    ReminderMinute: intIn(s.ReminderMinute, 0, 59, DEFAULT_SETTINGS.ReminderMinute),
    Accent: parseAccent(s.Accent)
  };
}

function getSettings() {
  return normalizeSettings(lsGet('loek_settings', {}));
}

function stringArray(a) {
  var out = [];
  if (!a || !a.length) return out;
  for (var i = 0; i < a.length; i++) {
    if (typeof a[i] === 'string' && a[i]) out.push(a[i]);
  }
  return out;
}

function getShown() {
  return stringArray(lsGet('loek_shown', []));
}

function isLocalId(id) {
  return typeof id === 'string' && id.indexOf('local-') === 0;
}

// Lokale lijsten (zonder account): volledige lijst-objecten in serverformaat.
function getLocal() {
  var a = lsGet('loek_local', []);
  var out = [];
  if (!a || !a.length) return out;
  for (var i = 0; i < a.length; i++) {
    if (a[i] && typeof a[i] === 'object' && typeof a[i].id === 'string' && a[i].id) out.push(a[i]);
  }
  return out;
}

function setLocal(arr) {
  if (arr.length) lsSet('loek_local', arr);
  else lsRemove('loek_local');
}

// ---------- tekst en bytes ----------

// Aantal UTF-8-bytes van een JS-string (lone surrogates tellen als 3 bytes, net als U+FFFD).
function utf8len(s) {
  var n = 0;
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length &&
             s.charCodeAt(i + 1) >= 0xDC00 && s.charCodeAt(i + 1) <= 0xDFFF) {
      n += 4;
      i++;
    } else n += 3;
  }
  return n;
}

// Haalt scheidingstekens en stuurtekens weg zodat het record-formaat heel blijft.
function clean(s) {
  if (s === null || s === undefined) return '';
  s = String(s);
  s = s.replace(/[\x00-\x1f\x7f]+/g, ' ');
  s = s.replace(/\s+/g, ' ');
  return s.replace(/^ /, '').replace(/ $/, '');
}

// Kapt af op max bytes (UTF-8-veilig, nooit midden in een teken) met "…".
function truncBytes(s, max) {
  s = clean(s);
  if (utf8len(s) <= max) return s;
  var ell = '…';
  var budget = max - 3;
  var out = '';
  var used = 0;
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    var piece = s.charAt(i);
    var b;
    if (c < 0x80) b = 1;
    else if (c < 0x800) b = 2;
    else if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length &&
             s.charCodeAt(i + 1) >= 0xDC00 && s.charCodeAt(i + 1) <= 0xDFFF) {
      piece = s.substr(i, 2);
      b = 4;
      i++;
    } else if (c >= 0xD800 && c <= 0xDFFF) {
      continue; // los surrogaat: overslaan
    } else b = 3;
    if (used + b > budget) break;
    out += piece;
    used += b;
  }
  out = out.replace(/ +$/, '');
  return out + ell;
}

// Verdeelt records over stukken van maximaal maxBytes. Elk stuk: {start, count, text}.
function chunkRecords(records, maxBytes) {
  var chunks = [];
  var cur = [];
  var curBytes = 0;
  var start = 0;
  for (var i = 0; i < records.length; i++) {
    var b = utf8len(records[i]);
    var extra = cur.length ? b + 1 : b;
    if (cur.length && curBytes + extra > maxBytes) {
      chunks.push({ start: start, count: cur.length, text: cur.join(RS) });
      start = i;
      cur = [];
      curBytes = 0;
      extra = b;
    }
    cur.push(records[i]);
    curBytes += extra;
  }
  if (cur.length) chunks.push({ start: start, count: cur.length, text: cur.join(RS) });
  return chunks;
}

// ---------- voortgang (zelfde regels als app.js) ----------

function statsOf(w) {
  var s = (w && w.stats) || {};
  var c = Number(s.correct);
  var x = Number(s.wrong);
  return { correct: isNaN(c) || c < 0 ? 0 : c, wrong: isNaN(x) || x < 0 ? 0 : x };
}

function masteryOf(w) {
  var s = statsOf(w);
  var total = s.correct + s.wrong;
  if (total === 0) return 'new';
  if (s.correct >= 5 && s.correct / total >= 0.8) return 'mastered';
  return 'learning';
}

function calcProgress(list) {
  var words = (list && list.words) || [];
  if (!words.length) return { status: 'not_started', progressPct: 0, totalCorrect: 0, totalWrong: 0 };
  var mastered = 0, learning = 0, tc = 0, tw = 0;
  for (var i = 0; i < words.length; i++) {
    var m = masteryOf(words[i]);
    if (m === 'mastered') mastered++;
    else if (m === 'learning') learning++;
    var s = statsOf(words[i]);
    tc += s.correct;
    tw += s.wrong;
  }
  var status = 'not_started';
  if (mastered === words.length) status = 'completed';
  else if (learning > 0 || mastered > 0 || list.last_studied) status = 'in_progress';
  return { status: status, progressPct: Math.round(mastered / words.length * 100), totalCorrect: tc, totalWrong: tw };
}

function searchText(list) {
  var parts = [];
  var words = list.words || [];
  for (var i = 0; i < words.length; i++) parts.push(words[i].term + ' ' + words[i].definition);
  return parts.join(' ').slice(0, 2000);
}

// ---------- netwerk ----------

// cb(err, data). err = {status, message, network}
function api(method, action, body, cb) {
  var done = false;
  function finish(err, data) {
    if (done) return;
    done = true;
    cb(err, data);
  }
  var xhr = new XMLHttpRequest();
  var url = API_BASE + action;
  try {
    xhr.open(method, url, true);
    xhr.timeout = XHR_TIMEOUT;
    xhr.setRequestHeader('Content-Type', 'application/json');
    var token = getToken();
    if (token) xhr.setRequestHeader('X-Loek-Token', token);
  } catch (e) {
    finish({ status: 0, message: 'Geen verbinding.', network: true });
    return;
  }
  xhr.onload = function () {
    var data = null;
    try { data = JSON.parse(xhr.responseText); } catch (e) { data = null; }
    console.log('API ' + action + ' -> ' + xhr.status);
    if (xhr.status >= 200 && xhr.status < 300 && data) {
      finish(null, data);
    } else {
      var msg = (data && data.error) ? data.error : 'Serverfout (' + xhr.status + ').';
      finish({ status: xhr.status, message: msg, network: xhr.status === 0 || xhr.status >= 500 });
    }
  };
  xhr.onerror = function () {
    console.log('API ' + action + ' netwerkfout');
    finish({ status: 0, message: 'Geen verbinding.', network: true });
  };
  xhr.ontimeout = function () {
    console.log('API ' + action + ' time-out');
    finish({ status: 0, message: 'Time-out.', network: true });
  };
  setTimeout(function () {
    if (!done) {
      try { xhr.abort(); } catch (e) {}
      finish({ status: 0, message: 'Time-out.', network: true });
    }
  }, XHR_TIMEOUT + 3000);
  try {
    xhr.send(method === 'POST' ? JSON.stringify(body || {}) : null);
  } catch (e) {
    finish({ status: 0, message: 'Geen verbinding.', network: true });
  }
}

// ---------- verzendwachtrij ----------

var queue = [];
var sending = false;

function makeMsg(type, fields) {
  var m = {};
  m[keys.Type] = type;
  if (fields) {
    for (var k in fields) {
      if (fields.hasOwnProperty(k)) m[keys[k]] = fields[k];
    }
  }
  return m;
}

function enqueue(type, fields) {
  queue.push({ msg: makeMsg(type, fields), type: type, listId: fields && fields.ListId, nacks: 0 });
  pump();
}

function dropQueued(type, listId) {
  var out = [];
  for (var i = 0; i < queue.length; i++) {
    var it = queue[i];
    var inFlight = sending && i === 0;
    var match = it.type === type && (listId === undefined || it.listId === listId);
    if (match && !inFlight) continue;
    out.push(it);
  }
  queue = out;
}

// Leegt de wachtrij, behalve het bericht dat nu onderweg is.
function clearQueue() {
  queue = sending && queue.length ? [queue[0]] : [];
}

function removeItem(it) {
  for (var i = 0; i < queue.length; i++) {
    if (queue[i] === it) { queue.splice(i, 1); return; }
  }
}

function pump() {
  if (sending || !queue.length) return;
  sending = true;
  var it = queue[0];
  Pebble.sendAppMessage(it.msg, function () {
    removeItem(it);
    sending = false;
    pump();
  }, function () {
    it.nacks++;
    if (it.nacks > 3) {
      console.log('Bericht type ' + it.type + ' opgegeven na 3 nieuwe pogingen; wachtrij geleegd.');
      queue = [];
      sending = false;
      return;
    }
    setTimeout(function () {
      sending = false;
      pump();
    }, 300);
  });
}

function sendStatus(status, text) {
  var f = { Status: status };
  if (text) f.Text = truncBytes(text, 60);
  dropQueued(T_STATUS);
  enqueue(T_STATUS, f);
}

function sendError(text, listId) {
  var f = { Text: truncBytes(text, 60) };
  if (listId) f.ListId = listId;
  enqueue(T_ERROR, f);
}

function sendSettings() {
  var s = getSettings();
  dropQueued(T_SETTINGS);
  enqueue(T_SETTINGS, s);
}

// ---------- horloge-info ----------

function detectPlatform() {
  try {
    if (Pebble.getActiveWatchInfo) {
      var info = Pebble.getActiveWatchInfo();
      if (info && info.platform) return String(info.platform).toLowerCase();
    }
  } catch (e) {}
  return 'aplite';
}

function platformLimits() {
  var p = detectPlatform();
  if (p === 'aplite') return { words: 150, text: 60, platform: p };
  return { words: 500, text: 100, platform: p };
}

// ---------- lijsten ----------

var lists = null;            // laatst bekende lijsten (cache, inclusief lokale resultaten)
var lastListSig = null;      // handtekening van wat het horloge als laatste kreeg
var cacheTimer = null;

function loadCache() {
  var c = lsGet('loek_lists', null);
  return (c && c.length !== undefined) ? c : null;
}

function saveCacheNow() {
  if (cacheTimer) { clearTimeout(cacheTimer); cacheTimer = null; }
  if (lists) lsSet('loek_lists', lists);
}

function saveCacheSoon() {
  if (cacheTimer) return;
  cacheTimer = setTimeout(function () {
    cacheTimer = null;
    if (lists) lsSet('loek_lists', lists);
  }, 1500);
}

function findList(arr, id) {
  if (!arr) return null;
  for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
  return null;
}

function tsOf(s) {
  if (!s) return 0;
  var t = Date.parse(s);
  return isNaN(t) ? 0 : t;
}

function defaultSort(a, b) {
  var la = tsOf(a.last_studied), lb = tsOf(b.last_studied);
  if (la !== lb) return lb - la;
  return tsOf(b.created_at) - tsOf(a.created_at);
}

// Lijsten die naar het horloge gaan: alleen die in `shown` (whitelist), in de gekozen volgorde.
function visibleLists() {
  var shown = getShown();
  var order = stringArray(lsGet('loek_order', []));
  var all = (lists || []).concat(getLocal());
  var vis = [];
  var seen = {};
  var i;
  for (i = 0; i < all.length; i++) {
    if (shown.indexOf(all[i].id) !== -1 && !seen[all[i].id]) {
      vis.push(all[i]);
      seen[all[i].id] = true;
    }
  }
  vis.sort(defaultSort);
  if (order.length) {
    var ordered = [];
    var used = {};
    for (i = 0; i < order.length; i++) {
      var l = findList(vis, order[i]);
      if (l && !used[l.id]) { ordered.push(l); used[l.id] = true; }
    }
    for (i = 0; i < vis.length; i++) {
      if (!used[vis[i].id]) ordered.push(vis[i]);
    }
    vis = ordered;
  }
  return vis;
}

function abbrLang(s) {
  s = clean(s);
  return s.length > 3 ? s.substr(0, 3) + '.' : s;
}

function subtitleFor(list) {
  var from = clean(list.lang_from), to = clean(list.lang_to);
  var sub;
  if (from && to) {
    sub = from + ' → ' + to;
    if (utf8len(sub) > 32) sub = abbrLang(from) + ' → ' + abbrLang(to);
  } else if (from || to) {
    sub = from || to;
  } else {
    sub = clean(list.subject);
  }
  return truncBytes(sub, 32);
}

function listRecord(list) {
  var words = list.words || [];
  var p = calcProgress(list);
  return [
    clean(list.id),
    truncBytes(list.title || 'Naamloos', 40),
    subtitleFor(list),
    String(words.length),
    String(p.progressPct),
    truncBytes(list.lang_from, 16),
    truncBytes(list.lang_to, 16)
  ].join(US);
}

function buildListRecords() {
  var vis = visibleLists();
  var recs = [];
  for (var i = 0; i < vis.length; i++) recs.push(listRecord(vis[i]));
  return recs;
}

function sendLists(force) {
  var recs = buildListRecords();
  var sig = recs.join(RS);
  if (!force && sig === lastListSig) return false;
  lastListSig = sig;
  dropQueued(T_LISTS);
  if (!recs.length) {
    enqueue(T_LISTS, { Index: 0, Count: 0 });
    return true;
  }
  var chunks = chunkRecords(recs, CHUNK_BYTES);
  for (var i = 0; i < chunks.length; i++) {
    enqueue(T_LISTS, { Index: chunks[i].start, Count: recs.length, Text: chunks[i].text });
  }
  return true;
}

// ---------- snapshot index -> woord ----------

function wordKey(w, i) {
  return (w && w.id !== undefined && w.id !== null && w.id !== '') ? String(w.id) : '#' + i;
}

function loadSnaps() {
  var s = lsGet('loek_snap', null);
  if (!s || !s.map) s = { order: [], map: {} };
  return s;
}

function saveSnapshot(listId, keyList, n) {
  var s = loadSnaps();
  s.map[listId] = { keys: keyList, n: n };
  var idx = s.order.indexOf(listId);
  if (idx !== -1) s.order.splice(idx, 1);
  s.order.push(listId);
  while (s.order.length > 6) {
    var old = s.order.shift();
    delete s.map[old];
  }
  lsSet('loek_snap', s);
}

function sendWords(list) {
  var lim = platformLimits();
  var all = list.words || [];
  var n = Math.min(all.length, lim.words);
  var recs = [];
  var snapKeys = [];
  for (var i = 0; i < n; i++) {
    var w = all[i];
    var st = statsOf(w);
    recs.push([
      truncBytes(w.term, lim.text),
      truncBytes(w.definition, lim.text),
      String(Math.floor(st.correct)),
      String(Math.floor(st.wrong))
    ].join(US));
    snapKeys.push(wordKey(w, i));
  }
  saveSnapshot(list.id, snapKeys, all.length);
  dropQueued(T_WORDS, list.id);
  if (!recs.length) {
    enqueue(T_WORDS, { ListId: list.id, Index: 0, Count: 0 });
    return;
  }
  var chunks = chunkRecords(recs, CHUNK_BYTES);
  for (var j = 0; j < chunks.length; j++) {
    enqueue(T_WORDS, { ListId: list.id, Index: chunks[j].start, Count: recs.length, Text: chunks[j].text });
  }
}

// ---------- pending (nog niet opgeslagen resultaten) ----------
// loek_pending = { listId: { d: { wordKey: {c, w} }, n: woordenaantal, ls: ISO } }

function getPending() {
  var p = lsGet('loek_pending', {});
  return (p && typeof p === 'object') ? p : {};
}

function setPending(p) {
  var any = false;
  for (var k in p) if (p.hasOwnProperty(k)) { any = true; break; }
  if (any) lsSet('loek_pending', p);
  else lsRemove('loek_pending');
}

function hasPending() {
  var p = getPending();
  for (var k in p) if (p.hasOwnProperty(k)) return true;
  return false;
}

// Telt de delta's van een lijst op bij de woorden (nooit onder 0). Geeft aantal aangepaste woorden.
function mergePending(list, p) {
  var words = list.words || [];
  var changed = 0;
  var d = p.d || {};
  for (var i = 0; i < words.length; i++) {
    var key = wordKey(words[i], i);
    if (key.charAt(0) === '#' && p.n !== words.length) continue; // lijst is veranderd
    var delta = d[key];
    if (!delta) continue;
    var s = words[i].stats;
    if (!s || typeof s !== 'object') s = words[i].stats = { correct: 0, wrong: 0 };
    s.correct = Math.max(0, (Number(s.correct) || 0) + (delta.c || 0));
    s.wrong = Math.max(0, (Number(s.wrong) || 0) + (delta.w || 0));
    changed++;
  }
  if (p.ls) list.last_studied = p.ls;
  return changed;
}

function applyPendingToLists(arr) {
  var pend = getPending();
  for (var id in pend) {
    if (!pend.hasOwnProperty(id)) continue;
    var l = findList(arr, id);
    if (l) mergePending(l, pend[id]);
  }
}

// Resultaat op een lokale lijst: direct in loek_local, geen server of pending.
function addResultLocal(listId, key, snapN, dc, dw) {
  var loc = getLocal();
  var list = findList(loc, listId);
  if (!list) return;
  var words = list.words || [];
  for (var i = 0; i < words.length; i++) {
    if (wordKey(words[i], i) === key && !(key.charAt(0) === '#' && snapN !== words.length)) {
      var s = words[i].stats;
      if (!s || typeof s !== 'object') s = words[i].stats = { correct: 0, wrong: 0 };
      s.correct = Math.max(0, (Number(s.correct) || 0) + dc);
      s.wrong = Math.max(0, (Number(s.wrong) || 0) + dw);
      break;
    }
  }
  list.last_studied = new Date().toISOString();
  setLocal(loc);
}

function addResult(listId, index, known) {
  var snaps = loadSnaps();
  var snap = snaps.map[listId];
  if (!snap || index < 0 || index >= snap.keys.length) {
    console.log('RESULT genegeerd: onbekende lijst of index');
    return;
  }
  var key = snap.keys[index];
  var dc = 0, dw = 0;
  if (known === 1) dc = 1;
  else if (known === 0) dw = 1;
  else if (known === -1) dc = -1;
  else if (known === -2) dw = -1;
  else return;

  if (isLocalId(listId)) {
    addResultLocal(listId, key, snap.n, dc, dw);
    return;
  }

  var pend = getPending();
  var p = pend[listId];
  if (!p) p = pend[listId] = { d: {}, n: snap.n, ls: null };
  p.n = snap.n;
  p.ls = new Date().toISOString();
  var e = p.d[key] || { c: 0, w: 0 };
  e.c += dc;
  e.w += dw;
  if (e.c === 0 && e.w === 0) delete p.d[key];
  else p.d[key] = e;
  setPending(pend);

  // ook direct in de cache, zodat opnieuw ophalen meteen de nieuwe stats geeft
  var list = findList(lists, listId);
  if (list && list.words) {
    var words = list.words;
    for (var i = 0; i < words.length; i++) {
      if (wordKey(words[i], i) === key && !(key.charAt(0) === '#' && snap.n !== words.length)) {
        var s = words[i].stats;
        if (!s || typeof s !== 'object') s = words[i].stats = { correct: 0, wrong: 0 };
        s.correct = Math.max(0, (Number(s.correct) || 0) + dc);
        s.wrong = Math.max(0, (Number(s.wrong) || 0) + dw);
        break;
      }
    }
    list.last_studied = p.ls;
    saveCacheSoon();
  }
  scheduleSave(SAVE_DELAY);
}

function markStudied(listId, n) {
  if (!n) return;
  if (isLocalId(listId)) {
    var loc = getLocal();
    var ll = findList(loc, listId);
    if (ll) { ll.last_studied = new Date().toISOString(); setLocal(loc); }
    return;
  }
  var pend = getPending();
  var snap = loadSnaps().map[listId];
  var p = pend[listId];
  if (!p) p = pend[listId] = { d: {}, n: snap ? snap.n : 0, ls: null };
  p.ls = new Date().toISOString();
  setPending(pend);
  var list = findList(lists, listId);
  if (list) { list.last_studied = p.ls; saveCacheSoon(); }
}

// ---------- opslaan naar server ----------

var saveTimer = null;
var retryTimer = null;
var flushing = false;
var flushAgain = false;

function scheduleSave(ms) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(function () {
    saveTimer = null;
    flush();
  }, ms);
}

function scheduleRetry() {
  if (retryTimer) return;
  retryTimer = setTimeout(function () {
    retryTimer = null;
    flush();
  }, RETRY_DELAY);
}

function subtractPending(listId, snap) {
  var pend = getPending();
  var cur = pend[listId];
  if (!cur) return;
  var k;
  for (k in snap.d) {
    if (!snap.d.hasOwnProperty(k)) continue;
    var e = cur.d[k];
    if (!e) continue;
    e.c -= snap.d[k].c;
    e.w -= snap.d[k].w;
    if (e.c === 0 && e.w === 0) delete cur.d[k];
  }
  var left = false;
  for (k in cur.d) if (cur.d.hasOwnProperty(k)) { left = true; break; }
  if (!left) delete pend[listId];
  setPending(pend);
}

function buildPayload(list, nowIso) {
  if (nowIso) list.last_studied = nowIso;
  var p = calcProgress(list);
  var payload = {
    title: list.title,
    lang_from: list.lang_from,
    lang_to: list.lang_to,
    subject: list.subject,
    icon: list.icon,
    words: list.words,
    is_public: !!list.is_public,
    search_text: searchText(list),
    status: p.status,
    progress_pct: p.progressPct,
    total_correct: p.totalCorrect,
    total_wrong: p.totalWrong,
    last_studied: list.last_studied || null
  };
  if (list.id) payload.id = list.id;
  return payload;
}

function flush() {
  if (!getToken() || !hasPending()) return;
  if (flushing) { flushAgain = true; return; }
  flushing = true;
  var snapshot = JSON.parse(JSON.stringify(getPending()));
  var ids = [];
  for (var k in snapshot) if (snapshot.hasOwnProperty(k)) ids.push(k);

  api('GET', 'lists', null, function (err, data) {
    if (err) {
      flushing = false;
      handleApiError(err);
      if (getToken()) scheduleRetry();
      return;
    }
    var fresh = data.lists || [];
    var failed = false;
    var savedAny = false;
    var queued = ids.slice();

    function finish() {
      flushing = false;
      if (savedAny || !failed) {
        applyPendingToLists(fresh);
        lists = fresh;
        saveCacheNow();
        if (lastListSig !== null) sendLists(false);
      }
      if (failed && hasPending() && getToken()) scheduleRetry();
      if (flushAgain) {
        flushAgain = false;
        flush();
      }
    }

    function next() {
      if (!queued.length) { finish(); return; }
      var id = queued.shift();
      var p = snapshot[id];
      var list = findList(fresh, id);
      if (!list) {
        console.log('Lijst bestaat niet meer op de server; resultaten vervallen.');
        subtractPending(id, p);
        next();
        return;
      }
      mergePending(list, p);
      var payload = buildPayload(list, new Date().toISOString());
      api('POST', 'list_save', payload, function (err2, res) {
        if (err2) {
          failed = true;
          if (err2.status === 401) { flushing = false; handleApiError(err2); return; }
          if (err2.network) { finish(); return; }
          next();
          return;
        }
        savedAny = true;
        subtractPending(id, p);
        if (res && res.list) {
          for (var i = 0; i < fresh.length; i++) {
            if (fresh[i].id === id) { fresh[i] = res.list; break; }
          }
        }
        next();
      });
    }
    next();
  });
}

// ---------- uitloggen en fouten ----------

function logoutLocal(clearAll) {
  lsRemove('loek_token');
  if (clearAll) {
    lsRemove('loek_email');
    lsRemove('loek_pending');
  }
  lsRemove('loek_lists');
  lsRemove('loek_snap');
  lists = null;
  lastListSig = null;
  clearQueue();
  sendLists(true);
  sendStatus(getLocal().length ? 0 : 1);
}

function handleApiError(err) {
  if (err && err.status === 401) {
    console.log('Token ongeldig; uitgelogd.');
    logoutLocal(false);
  }
}

// ---------- migratie van lokale lijsten naar het account ----------

var migrating = false;

function replaceId(arr, oldId, newId) {
  var out = [];
  for (var i = 0; i < arr.length; i++) {
    var v = arr[i] === oldId ? newId : arr[i];
    if (out.indexOf(v) === -1) out.push(v);
  }
  return out;
}

// Na een geslaagde upload: lokale id overal vervangen door de server-id.
function replaceLocalId(oldId, newId) {
  var loc = getLocal();
  var rest = [];
  for (var i = 0; i < loc.length; i++) if (loc[i].id !== oldId) rest.push(loc[i]);
  setLocal(rest);
  lsSet('loek_shown', replaceId(getShown(), oldId, newId));
  lsSet('loek_order', replaceId(stringArray(lsGet('loek_order', [])), oldId, newId));
  var snaps = loadSnaps();
  if (snaps.map[oldId]) {
    snaps.map[newId] = snaps.map[oldId];
    delete snaps.map[oldId];
    snaps.order = replaceId(snaps.order, oldId, newId);
    lsSet('loek_snap', snaps);
  }
}

// cb(aantalGemigreerd). Een lijst die mislukt blijft lokaal staan en wordt later opnieuw geprobeerd.
function migrateLocal(cb) {
  cb = cb || function () {};
  if (!getToken() || migrating) { cb(0); return; }
  var todo = [];
  var loc = getLocal();
  for (var i = 0; i < loc.length; i++) todo.push(loc[i].id);
  if (!todo.length) { cb(0); return; }
  migrating = true;
  var done = 0;
  function next() {
    if (!todo.length || !getToken()) { migrating = false; cb(done); return; }
    var id = todo.shift();
    var list = findList(getLocal(), id);
    if (!list) { next(); return; }
    var copy = JSON.parse(JSON.stringify(list));
    delete copy.id;
    var payload = buildPayload(copy, null);
    payload.is_public = false;
    api('POST', 'list_save', payload, function (err, res) {
      if (err) {
        console.log('Migratie van ' + id + ' mislukt: ' + err.message);
        if (err.status === 401) handleApiError(err);
        if (err.status === 401 || err.network) { migrating = false; cb(done); return; }
        next();
        return;
      }
      var newId = res && res.list ? res.list.id : null;
      if (newId === null || newId === undefined || newId === '') { next(); return; }
      replaceLocalId(id, String(newId));
      done++;
      next();
    });
  }
  next();
}

function refreshLists() {
  api('GET', 'lists', null, function (err, data) {
    if (err) { handleApiError(err); return; }
    var fresh = data.lists || [];
    applyPendingToLists(fresh);
    lists = fresh;
    saveCacheNow();
    sendLists(true);
  });
}

// ---------- synchroniseren ----------

var syncing = false;

function sync() {
  var token = getToken();
  sendSettings();
  if (!token) {
    lists = null;
    lastListSig = null;
    sendLists(true);
    sendStatus(getLocal().length ? 0 : 1);
    return;
  }
  sendStatus(3);
  lastListSig = null;
  var cached = loadCache();
  if (cached) {
    lists = cached;
    applyPendingToLists(lists);
  }
  if (cached || getLocal().length) sendLists(true);
  if (syncing) return;
  syncing = true;
  api('GET', 'lists', null, function (err, data) {
    syncing = false;
    if (err) {
      if (err.status === 401) { handleApiError(err); return; }
      console.log('Vers ophalen mislukt: ' + err.message);
      sendStatus(2);
      flush();
      return;
    }
    var fresh = data.lists || [];
    applyPendingToLists(fresh);
    lists = fresh;
    saveCacheNow();
    sendLists(lastListSig === null);
    sendStatus(0);
    flush();
    migrateLocal(function (n) { if (n) refreshLists(); });
  });
}

// ---------- berichten van het horloge ----------

function field(payload, name) {
  if (payload[name] !== undefined) return payload[name];
  var k = keys[name];
  return payload[k];
}

function handleGetWords(listId) {
  if (!listId) return;
  var list = findList(lists, listId) || findList(getLocal(), listId);
  if (list) { sendWords(list); return; }
  if (isLocalId(listId)) { sendError('Lijst niet gevonden', listId); return; }
  if (!getToken()) { sendStatus(1); return; }
  api('GET', 'lists', null, function (err, data) {
    if (err) {
      handleApiError(err);
      if (err.status !== 401) sendError('Telefoon: ' + (err.network ? 'geen verbinding' : 'fout'), listId);
      return;
    }
    lists = data.lists || [];
    applyPendingToLists(lists);
    saveCacheNow();
    var l = findList(lists, listId);
    if (l) sendWords(l);
    else sendError('Lijst niet gevonden', listId);
  });
}

function onAppMessage(e) {
  var payload = (e && e.payload) || {};
  var type = parseInt(field(payload, 'Type'), 10);
  var listId = field(payload, 'ListId');
  if (listId !== undefined && listId !== null) listId = String(listId);

  if (type === T_GET_LISTS) {
    sync();
  } else if (type === T_GET_WORDS) {
    handleGetWords(listId);
  } else if (type === T_RESULT) {
    addResult(listId, parseInt(field(payload, 'Index'), 10), parseInt(field(payload, 'Known'), 10));
  } else if (type === T_SESSION_END) {
    markStudied(listId, parseInt(field(payload, 'Count'), 10) || 0);
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    saveCacheNow();
    flush();
  } else if (type === T_SET_PREFS) {
    // Richting/Schudden gewijzigd op het horloge: onthouden, zodat de volgende start het niet terugzet.
    var st = getSettings();
    st.Direction = intIn(field(payload, 'Direction'), 0, 2, st.Direction);
    st.Shuffle = parseInt(field(payload, 'Shuffle'), 10) ? 1 : 0;
    lsSet('loek_settings', st);
  } else {
    console.log('Onbekend berichttype: ' + type);
  }
}

// ---------- instellingenpagina ----------

function localSummary() {
  var loc = getLocal();
  var out = [];
  for (var i = 0; i < loc.length; i++) {
    var l = loc[i];
    out.push({
      id: l.id,
      title: l.title || '',
      lang_from: l.lang_from || '',
      lang_to: l.lang_to || '',
      count: (l.words || []).length,
      pct: calcProgress(l).progressPct
    });
  }
  return out;
}

function onShowConfiguration() {
  var state = {
    token: getToken(),
    email: getEmail(),
    settings: getSettings(),
    shown: getShown(),
    order: stringArray(lsGet('loek_order', [])),
    local: localSummary(),
    platform: detectPlatform(),
    version: VERSION
  };
  var url = CONFIG_URL + '?v=' + encodeURIComponent(VERSION) + '#' + encodeURIComponent(JSON.stringify(state));
  Pebble.openURL(url);
}

function parseConfigResponse(raw) {
  if (!raw) return null;
  var tries = [];
  try { tries.push(decodeURIComponent(raw)); } catch (e) {}
  tries.push(raw);
  for (var i = 0; i < tries.length; i++) {
    try {
      var o = JSON.parse(tries[i]);
      if (o && typeof o === 'object') return o;
    } catch (e2) {}
  }
  return null;
}

function onWebViewClosed(e) {
  var r = parseConfigResponse(e && e.response);
  if (!r) { console.log('Instellingen gesloten zonder wijzigingen.'); return; }

  var oldEmail = getEmail();
  if (typeof r.token === 'string') {
    var newToken = r.token;
    var newEmail = typeof r.email === 'string' ? r.email : '';
    if (!newToken) {
      // uitgelogd via de pagina
      lsRemove('loek_token');
      lsRemove('loek_email');
      lsRemove('loek_pending');
      lsRemove('loek_lists');
      lsRemove('loek_snap');
      lists = null;
    } else {
      if (newEmail && oldEmail && newEmail.toLowerCase() !== oldEmail.toLowerCase()) {
        // ander account: oude cache en resultaten horen daar niet bij
        lsRemove('loek_pending');
        lsRemove('loek_lists');
        lsRemove('loek_snap');
        lists = null;
      }
      lsSet('loek_token', newToken);
      if (newEmail) lsSet('loek_email', newEmail);
    }
  }
  if (r.settings && typeof r.settings === 'object') {
    lsSet('loek_settings', normalizeSettings(r.settings));
  }
  if (r.addLocal && r.addLocal.length) {
    var loc = getLocal();
    for (var a = 0; a < r.addLocal.length; a++) {
      var nl = r.addLocal[a];
      if (!nl || typeof nl !== 'object' || !isLocalId(nl.id) || findList(loc, nl.id)) continue;
      if (!nl.words || nl.words.length === undefined) nl.words = [];
      loc.push(nl);
    }
    setLocal(loc);
  }
  if (r.shown && r.shown.length !== undefined) lsSet('loek_shown', stringArray(r.shown));
  if (r.order && r.order.length !== undefined) lsSet('loek_order', stringArray(r.order));
  var removed = stringArray(r.removeLocal);
  if (removed.length) {
    var keep = [];
    var cur = getLocal();
    var m;
    for (m = 0; m < cur.length; m++) if (removed.indexOf(cur[m].id) === -1) keep.push(cur[m]);
    setLocal(keep);
    var strip = function (arr) {
      var o = [];
      for (var q = 0; q < arr.length; q++) if (removed.indexOf(arr[q]) === -1) o.push(arr[q]);
      return o;
    };
    lsSet('loek_shown', strip(getShown()));
    lsSet('loek_order', strip(stringArray(lsGet('loek_order', []))));
  }

  clearQueue();
  sync();
}

// ---------- start ----------

Pebble.addEventListener('ready', function () {
  console.log('Loek it Up telefoon-deel gestart (v' + VERSION + ', ' + detectPlatform() + ')');
  lists = null;
  lastListSig = null;
  sync();
});

Pebble.addEventListener('appmessage', onAppMessage);
Pebble.addEventListener('showConfiguration', onShowConfiguration);
Pebble.addEventListener('webviewclosed', onWebViewClosed);
