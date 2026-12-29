// Проверка правил и настоящих сетевых партий на временном сервере: npm test
const assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process');
const WebSocket = require('ws'), E = require('../public/engine.js');
const rnd = a => a[Math.random() * a.length | 0], wait = ms => new Promise(r => setTimeout(r, ms));

function fen(f) {
  const S = E.start('bal', false), [p, t, c, e] = f.split(' '); S.b = Array(64).fill(null); let i = 0, id = 0;
  for (const x of p) { if (x === '/') continue; if (+x) { i += +x; continue; } S.b[i++] = { t: x.toUpperCase(), c: x === x.toUpperCase() ? 'w' : 'b', id: id++ }; }
  S.turn = t; S.cr = { wK: +c.includes('K'), wQ: +c.includes('Q'), bK: +c.includes('k'), bQ: +c.includes('q') }; if (e !== '-') S.ep = [(8 - e[1]) * 8 + 'abcdefgh'.indexOf(e[0])]; return S;
}
function perft(S, d) { let n = 0; for (const m of E.moves(S)) { if (d === 1) { n++; continue; } const T = structuredClone(S); Object.assign(T, { phase: 'play', left: 1, log: [{ mv: [] }], quiet: 0 }); E.act(T, m); n += perft(T, d - 1); } return n; }

class Player {
  constructor(port) { this.msgs = []; this.ws = new WebSocket(`ws://localhost:${port}/ws`); this.ws.on('message', d => { const m = JSON.parse(d); this.msgs.push(m); if (m.t === 'state') { this.s = m; this.check(m); } if (m.t === 'seat') this.seat = m; if (m.t === 'error') this.err = m; }); }
  open() { return new Promise((r, j) => { this.ws.on('open', r); this.ws.on('error', j); }); }
  check(m) { // сервер не должен показывать лишнего
    assert.deepEqual(m.S.deck, []); m.S.hand.forEach((h, i) => { if (i !== m.me) assert(h.every(k => k.k === 'hidden'), 'видна чужая рука'); else assert(h.every(k => k.k !== 'hidden')); });
    assert(!JSON.stringify(m).includes('token'));
  }
  async ask(m) { const n = this.msgs.length; this.err = null; this.ws.send(JSON.stringify(m)); for (let i = 0; i < 400 && this.msgs.length === n; i++) await wait(5); assert(this.msgs.length > n, 'нет ответа на ' + m.t); await wait(2); }
}
function serve(dir) { return new Promise(r => { const p = spawn(process.execPath, [path.join(__dirname, '../server.js')], { env: { ...process.env, PORT: 0, DATA_DIR: dir, RATE: 5000 }, stdio: ['ignore', 'pipe', 'inherit'] }); p.stdout.on('data', d => { const m = String(d).match(/localhost:(\d+)/); if (m) r({ p, port: +m[1] }); }); }); }
const next = (S, smart) => {
  if (S.phase === 'draw') { if (!S.hm) return { t: 'play' }; const h = S.hand[E.owner(S, S.turn)], ok = h.map((k, i) => i).filter(i => E.playable(S, h[i])); return { t: 'play', i: rnd(ok) }; }
  if (S.phase === 'wild') { const x = rnd(E.paints(S)); return { t: 'wild', mode: x.mode, sq: x.sq }; }
  if (smart) { const x = E.best(S); return !x ? { t: 'stop' } : x.drop ? { t: 'drop', p: x.drop, to: x.to } : { t: 'move', from: x.from, to: x.to, pro: x.pro }; }
  const m = S.left ? E.moves(S) : [], d = S.drops ? E.drops(S) : [];
  if (d.length && (!m.length || Math.random() < .5)) { const x = rnd(d); return { t: 'drop', p: x.drop, to: x.to }; }
  if (m.length) { const x = rnd(m); return { t: 'move', from: x.from, to: x.to, pro: x.pro }; }
  return { t: 'stop' };
};

(async () => {
  for (const [f, d, x] of [['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -', 4, 197281], ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -', 3, 97862], ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -', 4, 43238], ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -', 3, 9467]]) assert.equal(perft(fen(f), d), x);
  console.log('Правила шахмат: контрольные числа сошлись');

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-')); let { p, port } = await serve(dir);
  try {
    assert.equal((await fetch(`http://localhost:${port}/server.js`)).status, 404);
    assert.equal((await fetch(`http://localhost:${port}/g/abcdefgh`)).status, 200);
    for (const hm of [true, false]) for (let g = 0; g < 4; g++) {
      let A = new Player(port); await A.open(); await A.ask({ t: 'create', kind: 'bal', hm, name: '<b>Анна</b>' }); const room = A.seat.room;
      await A.ask({ t: 'play', i: 0, n: A.s.n }); assert(A.err, 'ход без соперника');
      let B = new Player(port); await B.open(); await B.ask({ t: 'join', room }); assert.equal(B.s.me, -1); await B.ask({ t: 'take', name: 'Борис' }); await wait(10); assert.equal(B.s.me, 1);
      const C = new Player(port); await C.open(); await C.ask({ t: 'join', room, token: 'чужой' }); assert(C.err?.fatal, 'третий вошёл'); C.ws.close();
      let steps = 0, undo = 0;
      while (A.s.S.phase !== 'over' && steps++ < (g ? 700 : 200)) {
        const o = E.owner(A.s.S, A.s.S.turn), me = [A, B][o], other = [B, A][o];
        if (steps % 20 === 0) { await other.ask({ t: 'play', i: 0, n: other.s.n }); assert(other.err, 'ход вне очереди'); await me.ask({ t: 'move', from: 0, to: 0, n: me.s.n }); assert(me.err, 'невозможный ход'); }
        if (g === 0 && steps === 30) { // перезапуск сервера посреди партии
          const seen = JSON.stringify(A.s.S.b); p.kill('SIGTERM'); await new Promise(r => p.on('exit', r)); ({ p, port } = await serve(dir));
          const ta = A.seat.token, tb = B.seat.token; A = new Player(port); B = new Player(port); await A.open(); await B.open(); await A.ask({ t: 'join', room, token: ta }); await B.ask({ t: 'join', room, token: tb }); await wait(10);
          A.seat = { token: ta }; assert.equal(JSON.stringify(A.s.S.b), seen); assert.equal(B.s.me, 1); continue;
        }
        await me.ask({ ...next(me.s.S, g > 0), n: me.s.n }); assert(!me.err, me.err?.text);
        if (me.s.undo && steps % 7 === 0) { const b = me.s.n; await me.ask({ t: 'undo', n: me.s.n }); assert(me.s.n > b); undo++; }
        await wait(1);
      }
      if (A.s.S.phase !== 'over') await A.ask({ t: 'resign', n: A.s.n });
      await wait(5); assert.equal(A.s.S.phase, 'over'); assert.deepEqual(A.s.S.b, B.s.S.b); const why = A.s.S.res.why;
      await B.ask({ t: 'again', n: B.s.n }); await wait(5); assert.equal(A.s.S.phase, 'draw');
      console.log(`Сетевая партия ${hm ? 'с рукой' : 'с колодой'}: действий ${steps}, отмен ${undo}, итог ${why}`); A.ws.close(); B.ws.close();
    }
    const D = new Player(port); await D.open(); for (const junk of ['{"t":"join","room":{}}', '{"t":"create","kind":"__proto__","name":5}', '{"t":"take"}', '{"t":"__proto__"}']) await D.ask(JSON.parse(junk));
    const closed = new Promise(r => D.ws.on('close', r)); D.ws.send('null'); await closed; assert.equal((await fetch(`http://localhost:${port}/healthz`)).status, 200);
    console.log('Мусорные сообщения сервер не роняют. Всё в порядке.');
  } finally { const gone = new Promise(r => p.on('exit', r)); p.kill(); await gone; fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
