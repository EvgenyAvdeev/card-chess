// Проверка нового протокола настроек, изоляции рук и сохранения комнаты.
// node test/room-settings.cjs
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const WebSocket = require('ws');
const E = require('../public/engine.js');
const dir = path.join(__dirname, '..');
const clients = new Set();

async function serve(dataDir) {
  const proc = spawn(process.execPath, ['server.js'], {
    cwd: dir, env: { ...process.env, PORT: '0', DATA_DIR: dataDir, RATE: '100' },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  const port = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error('test server did not start')), 10000);
    proc.stdout.on('data', d => {
      const match = String(d).match(/localhost:(\d+)/);
      if (match) { clearTimeout(timeout); resolve(+match[1]); }
    });
    proc.once('exit', code => { clearTimeout(timeout); reject(Error('test server exit: ' + code)); });
    proc.once('error', reject);
  });
  return { proc, port };
}
async function stopServer(server) {
  if (!server || server.proc.exitCode !== null) return;
  await new Promise(resolve => {
    server.proc.once('exit', resolve);
    server.proc.kill('SIGTERM');
  });
}
class Player {
  constructor(port) {
    this.ws = new WebSocket('ws://localhost:' + port + '/ws');
    this.msgs = [];
    this.ws.on('message', data => this.msgs.push(JSON.parse(data)));
    clients.add(this);
  }
  async open() {
    await new Promise((resolve, reject) => {
      this.ws.once('open', resolve);
      this.ws.once('error', reject);
    });
    return this;
  }
  get state() { return this.msgs.filter(m=>m.t==='state').at(-1); }
  send(m) { const i = this.msgs.length; this.ws.send(JSON.stringify(m)); return i; }
  async until(predicate, start=0) {
    for(let i=0;i<500;i++) {
      const m = this.msgs.slice(start).find(predicate);
      if (m) return m;
      await new Promise(r=>setTimeout(r,10));
    }
    throw Error('Timed out waiting for server answer');
  }
  async ask(m, predicate) {
    return this.until(predicate, this.send(m));
  }
  async close() {
    clients.delete(this);
    if(this.ws.readyState===WebSocket.CLOSED) return;
    await new Promise(resolve=>{
      this.ws.once('close',resolve);
      this.ws.terminate();
    });
  }
}
function checkPrivate(message, optionalOwnSize) {
  const { S, me }=message;
  assert.deepEqual(S.deck, [], 'колода скрыта');
  assert(!JSON.stringify(message).includes('token'), 'токены не передаются');
  for(let i=0;i<2;i++) {
    if(i===me) {
      assert(S.hand[i].every(k=>k.k!=='hidden'), 'своя рука открыта');
      if(optionalOwnSize!==undefined) assert.equal(S.hand[i].length,optionalOwnSize);
    }else{
      assert(S.hand[i].every(k=>k.k==='hidden'), 'чужая рука скрыта');
    }
  }
}

async function main() {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(),'card-chess-settings-test-'));
  let server;
  try {
    server = await serve(dataDir);
    let A = await new Player(server.port).open();
    const settings = { handSize:10, maxPerPiece:2, reverse:'safe', difficulty:'normal' };
    for(const bad of [{handSize:1},{handSize:11},{handSize:2.5},{maxPerPiece:0},{maxPerPiece:10},{reverse:'invalid'}]) {
      const response = await A.ask({t:'create',kind:'full',settings:{...settings,...bad}}, m=>m.t==='error'||m.t==='seat');
      assert.equal(response.t,'error','сервер принял недопустимые настройки: '+JSON.stringify(bad));
    }
    await A.close();
    A = await new Player(server.port).open();
    const createIndex=A.send({t:'create',kind:'full',settings,name:'Анна'});
    const {room, token:tokenA}=await A.until(m=>m.t==='seat',createIndex);
    const created=await A.until(m=>m.t==='state',createIndex);
    for(const [key,val] of Object.entries(settings)) assert.equal(created.S.settings[key],val);
    assert.equal(created.S.kind,'full');
    assert.equal(created.S.hm,true);
    checkPrivate(created,10);
    assert.equal((await fetch('http://localhost:'+server.port+'/g/'+room)).status,200);

    let B=await new Player(server.port).open();
    const invited=await B.ask({t:'join',room},m=>m.t==='state');
    assert.equal(invited.me,-1);
    checkPrivate(invited);
    const takeIndex=B.send({t:'take',name:'Борис'});
    const {token:tokenB}=await B.until(m=>m.t==='seat',takeIndex);
    const seated=await B.until(m=>m.t==='state'&&m.me===1,takeIndex);
    await A.until(m=>m.t==='state'&&!!m.seats[1],createIndex);
    checkPrivate(seated,10);
    assert.deepEqual(A.state.S.settings,B.state.S.settings);

    const player=E.owner(A.state.S,A.state.S.turn)===A.state.me?A:B;
    const before=player.state;
    const index=before.S.hand[before.me].findIndex(k=>E.playable(before.S,k));
    assert(index>=0);
    const stale=await player.ask({t:'play',i:index,n:before.n-1},m=>m.t==='state');
    assert.equal(stale.n,before.n,'устаревший запрос не меняет номер состояния');
    assert.deepEqual(stale.S.b,before.S.b);
    assert.deepEqual(stale.S.hand,before.S.hand);

    // Reconnect, then restart server while game is still in progress.
    await B.close();
    B=await new Player(server.port).open();
    const rejoined=await B.ask({t:'join',room,token:tokenB},m=>m.t==='state');
    assert.equal(rejoined.me,1);
    checkPrivate(rejoined,10);
    assert.deepEqual(rejoined.S.settings,seated.S.settings);
    await A.close(); await B.close();
    await stopServer(server);
    server=await serve(dataDir);
    A=await new Player(server.port).open();
    B=await new Player(server.port).open();
    const sa=await A.ask({t:'join',room,token:tokenA},m=>m.t==='state');
    const sb=await B.ask({t:'join',room,token:tokenB},m=>m.t==='state');
    await A.until(m=>m.t==='state'&&m.seats[1]?.on);
    assert.deepEqual(sa.S.settings,sb.S.settings);
    assert.deepEqual(sa.S.settings,created.S.settings);
    assert.deepEqual(sa.S.b,created.S.b);
    checkPrivate(sa,10); checkPrivate(sb,10);
    const savedId=sa.S.gameId;
    assert.equal(typeof savedId,'string','стабильный идентификатор партии');
    assert.equal(savedId,created.S.gameId);
    await A.ask({t:'resign',n:A.state.n},m=>m.t==='state'&&m.S.phase==='over');
    await B.until(m=>m.t==='state'&&m.S.phase==='over');
    const rematch=await B.ask({t:'again',n:B.state.n},m=>m.t==='state'&&m.S.phase==='draw');
    assert.deepEqual(rematch.S.settings,created.S.settings);
    assert.notEqual(rematch.S.gameId,savedId,'новая партия — новый идентификатор');
    checkPrivate(rematch,10);

    // Original invitation and create payload remain valid for older clients.
    const C=await new Player(server.port).open();
    const legacyIndex=C.send({t:'create',kind:'bal',hm:false,name:'Старый клиент'});
    const legacy=await C.until(m=>m.t==='state',legacyIndex);
    assert.equal(legacy.S.hm,false);
    assert.equal(legacy.S.settings.handSize,0);
    assert.equal(legacy.S.settings.maxPerPiece,1);
    checkPrivate(legacy,0);
    console.log('OK: validation; 10-card hands; private state; invitation; stale revision; reconnect; restart; rematch; legacy create');
  } finally {
    await Promise.all([...clients].map(x=>x.close()));
    await stopServer(server);
    await fs.rm(dataDir,{recursive:true,force:true});
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
