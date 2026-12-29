// Карточные шахматы: раздаёт страницу и ведёт сетевые партии.
// Вся партия живёт здесь. Игроку уходит только то, что ему положено видеть.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { WebSocketServer } = require('ws');
const E = require('./public/engine.js');

const PORT = +(process.env.PORT ?? 3000);
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const RATE = +(process.env.RATE || 10); // сообщений в секунду с одного подключения
const DAY = 864e5, KEEP = 14 * DAY, KEEP_EMPTY = DAY, MAX_ROOMS = +(process.env.MAX_ROOMS || 5000);

// ---------- Партии ----------
// room: { id, seats: [{ name, token }, …], S, n, at, hist }
const rooms = new Map(), dirty = new Set();
fs.mkdirSync(DATA, { recursive: true });
const file = id => path.join(DATA, id + '.json');
for (const f of fs.readdirSync(DATA)) {
  if (!f.endsWith('.json')) continue;
  try { const r = JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); E.upgrade(r.S,'legacy-'+r.id); rooms.set(r.id, { ...r, hist: [], socks: new Set() }); }
  catch (e) { console.error('Не прочитан файл партии', f, e.message); }
}
function flush() {
  for (const id of dirty) {
    const r = rooms.get(id); dirty.delete(id); if (!r) continue;
    try {
      const { hist, socks, ...keep } = r;
      fs.writeFileSync(file(id) + '.tmp', JSON.stringify(keep)); fs.renameSync(file(id) + '.tmp', file(id));
    } catch (e) { console.error('Не сохранена партия', id, e.message); dirty.add(id); break; }
  }
}
function sweep() {
  for (const r of rooms.values()) if (!r.socks.size && Date.now() - r.at > (r.seats[1] ? KEEP : KEEP_EMPTY)) { rooms.delete(r.id); dirty.delete(r.id); fs.rm(file(r.id), { force: true }, () => {}); }
}
const touch = r => { r.n++; r.at = Date.now(); dirty.add(r.id); };
const rid = n => crypto.randomBytes(n).toString('base64url');
const clean = v => (typeof v === 'string' ? v : '').replace(/[\p{C}]/gu, '').trim().slice(0, 20) || 'Игрок';
function newGame(kind, hm, settings) { const S = E.start(Object.hasOwn(E.DECKS, kind) ? kind : 'bal', hm !== false, settings); S.flip = crypto.randomInt(2) === 1; return S; }

// Колоду не отдаём никому, чужую руку — только числом карт
function visible(r, seat) {
  const { deck, hand, ...S } = r.S;
  return { ...S, deck: [], hand: hand.map((h, i) => i === seat ? h : h.map(() => ({ c: 'w', k: 'hidden' }))) };
}
const tell = (ws, m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
function cast(r) {
  const on = i => [...r.socks].some(w => w.seat === i);
  const seats = r.seats.map((s, i) => s && { name: s.name, on: on(i) });
  for (const w of r.socks) tell(w, { t: 'state', room: r.id, me: w.seat, n: r.n, seats, undo: r.hist.length > 0, S: visible(r, w.seat) });
}

// ---------- Действия игрока ----------
function action(r, seat, m) {
  const S = r.S, full = r.seats[1];
  if (!full) return 'Соперник ещё не вошёл.';
  if (m.t === 'again') { if (S.phase !== 'over') return 'Партия ещё идёт.'; r.S = newGame(S.kind, S.hm, S.settings); r.hist = []; return; }
  if (S.phase === 'over') return 'Партия окончена.';
  if (m.t === 'resign') { S.phase = 'over'; S.res = { win: 1 - seat, c: E.owner(S, 'w') === 1 - seat ? 'w' : 'b', why: 'resign' }; r.hist = []; return; }
  if (E.owner(S, S.turn) !== seat) return 'Сейчас ход соперника.';
  if (m.t === 'undo') { if (!r.hist.length) return 'Отменять нечего.'; r.S = JSON.parse(r.hist.pop()); return; }
  const before = JSON.stringify(S), turn = S.turn, bad = 'Так пойти нельзя.';
  if (m.t === 'play') { if (S.phase !== 'draw' || S.hm && !Number.isInteger(m.i) || !E.play(S, m.i)) return 'Эту карту сейчас сыграть нельзя.'; }
  else if (m.t === 'wild') { if (!E.paint(S, m.mode, m.sq)) return bad; }
  else if (m.t === 'stop') { if (S.phase !== 'play' || S.left) return 'Сначала сделайте все ходы.'; E.stop(S); }
  else if (m.t === 'move') {
    const x = S.phase === 'play' && S.left && E.moves(S).find(q => q.from === m.from && q.to === m.to && q.pro === m.pro);
    if (!x) return bad; E.act(S, x);
  } else if (m.t === 'drop') {
    const x = S.phase === 'play' && S.drops && E.drops(S).find(q => q.drop === m.p && q.to === m.to);
    if (!x) return bad; E.act(S, x);
  } else return 'Неизвестная команда.';
  // Отменить можно только внутри своего хода и только если не открылась новая карта
  if (S.phase === 'draw' || S.phase === 'over' || S.turn !== turn || m.t === 'play' && !S.hm) r.hist = []; else r.hist.push(before);
}

// ---------- HTTP ----------
const PUB = path.join(__dirname, 'public');
const FILES = { '/': ['index.html', 'text/html'], '/theme-init.js':['theme-init.js','text/javascript'],'/screens.js':['screens.js','text/javascript'],'/mobile.css':['mobile.css','text/css'],'/manifest.webmanifest':['manifest.webmanifest','application/manifest+json'],'/app-icon-192.png':['app-icon-192.png','image/png'],'/app-icon-512.png':['app-icon-512.png','image/png'],'/engine.js': ['engine.js', 'text/javascript'], '/app.js': ['app.js', 'text/javascript'], '/icon.svg': ['icon.svg', 'image/svg+xml'] };
const HEAD = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-cache',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self'; manifest-src 'self'; connect-src 'self' ws: wss:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};
const server = http.createServer((q, a) => {
  const p = q.url.split('?')[0];
  if (p === '/healthz') return a.writeHead(200).end('ok');
  const f = FILES[/^\/g\/[\w-]{6,20}$/.test(p) ? '/' : p];
  if (!f || !['GET', 'HEAD'].includes(q.method)) return a.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Не найдено');
  fs.readFile(path.join(PUB, f[0]), (e, d) => e ? a.writeHead(500).end() : a.writeHead(200, { ...HEAD, 'Content-Type': f[1] + '; charset=utf-8' }).end(q.method === 'HEAD' ? undefined : d));
});

// ---------- WebSocket ----------
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048 });
wss.on('connection', ws => {
  ws.alive = true; ws.seat = -1; ws.room = null; ws.budget = RATE * 3; ws.made = 0;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('close', () => { const r = ws.room; if (r) { r.socks.delete(ws); cast(r); } });
  ws.on('message', raw => {
    if (--ws.budget < 0) return ws.close(1008, 'Слишком часто');
    let m; try { m = JSON.parse(raw); } catch { return ws.close(1003); }
    if (!m || typeof m !== 'object') return ws.close(1003);
    try { handle(ws, m); } catch (e) { console.error('Ошибка обработки', m.t, e); tell(ws, { t: 'error', text: 'Ошибка на сервере. Попробуйте ещё раз.' }); }
  });
});
function sit(ws, r, seat) { if (ws.room && ws.room !== r) { ws.room.socks.delete(ws); cast(ws.room); } ws.room = r; ws.seat = seat; r.socks.add(ws); }
function handle(ws, m) {
  if (m.t === 'create') {
    if (!E.config(m.settings===undefined?{}:m.settings,m.hm!==false)) return tell(ws,{t:'error',fatal:true,text:'Недопустимые настройки партии.'});
    if (rooms.size >= MAX_ROOMS || ++ws.made > 10) return tell(ws, { t: 'error', fatal: true, text: 'Сейчас слишком много партий. Попробуйте позже.' });
    const r = { id: rid(8), seats: [{ name: clean(m.name), token: rid(24) }, null], S: newGame(m.kind, m.hm, m.settings), n: 0, at: 0, hist: [], socks: new Set() };
    rooms.set(r.id, r); touch(r); sit(ws, r, 0); tell(ws, { t: 'seat', room: r.id, token: r.seats[0].token }); return cast(r);
  }
  if (m.t === 'join') {
    const r = typeof m.room === 'string' && rooms.get(m.room);
    if (!r) return tell(ws, { t: 'error', fatal: true, gone: true, room: String(m.room).slice(0, 20), text: 'Такой партии нет или она удалена.' });
    const seat = typeof m.token === 'string' ? r.seats.findIndex(s => s && s.token === m.token) : -1;
    if (seat < 0 && r.seats[1]) return tell(ws, { t: 'error', fatal: true, text: 'В этой партии уже играют двое.' });
    sit(ws, r, seat); return cast(r);
  }
  const r = ws.room; if (!r) return tell(ws, { t: 'error', text: 'Сначала войдите в партию.' });
  if (m.t === 'take') {
    if (ws.seat >= 0) return cast(r);
    if (r.seats[1]) return tell(ws, { t: 'error', fatal: true, text: 'В этой партии уже играют двое.' });
    r.seats[1] = { name: clean(m.name), token: rid(24) }; ws.seat = 1; touch(r); tell(ws, { t: 'seat', room: r.id, token: r.seats[1].token });
    for (const w of r.socks) if (w.seat < 0) { r.socks.delete(w); w.room = null; tell(w, { t: 'error', fatal: true, text: 'В этой партии уже играют двое.' }); }
    return cast(r);
  }
  if (ws.seat < 0) return tell(ws, { t: 'error', text: 'Сначала займите место.' });
  if (m.n !== r.n) return cast(r); // нажали по устаревшей картинке — просто присылаем свежую
  const err = action(r, ws.seat, m);
  if (err) return tell(ws, { t: 'error', text: err });
  touch(r); cast(r);
}

setInterval(flush, 1000).unref();
setInterval(sweep, 36e5).unref(); sweep();
setInterval(() => { for (const w of wss.clients) w.budget = Math.min(RATE * 3, w.budget + RATE); }, 1000).unref();
setInterval(() => { for (const w of wss.clients) { if (!w.alive) { w.terminate(); continue; } w.alive = false; w.ping(); } }, 30000).unref();
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { flush(); process.exit(0); });
server.listen(PORT, () => console.log(`Карточные шахматы: http://localhost:${server.address().port}, партий: ${rooms.size}`));
