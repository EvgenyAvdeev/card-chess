'use strict';
const {DatabaseSync}=require('node:sqlite'), crypto=require('node:crypto'),{promisify}=require('node:util'),path=require('node:path');
const derive=promisify(crypto.scrypt),{summary}=require('./public/match-stats');
const DAY=864e5,TTL=30*DAY,OPTS={N:1<<15,r:8,p:3,maxmem:64*1024*1024},DUMMY=Buffer.alloc(64),DUMMY_SALT=crypto.randomBytes(16);
const err=(code,message)=>Object.assign(new Error(message),{code});
const cleanNick=x=>typeof x==='string'?Array.from(x.replace(/[\p{C}]/gu,'').trim()).slice(0,20).join(''):'';
const dbhash=x=>crypto.createHash('sha256').update(x).digest('hex');
function setup(dir){
 const db=new DatabaseSync(path.join(dir,'accounts.sqlite')); db.exec(`
 PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, login TEXT NOT NULL UNIQUE COLLATE NOCASE, nick TEXT NOT NULL,salt BLOB NOT NULL,hash BLOB NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,uid INTEGER NOT NULL REFERENCES users(id),expires INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
 CREATE TABLE IF NOT EXISTS results(uid INTEGER NOT NULL REFERENCES users(id),id TEXT NOT NULL,mode TEXT NOT NULL,result TEXT NOT NULL,at INTEGER NOT NULL,duration INTEGER,opponent TEXT,difficulty TEXT,source TEXT NOT NULL,PRIMARY KEY(uid,id));
 CREATE INDEX IF NOT EXISTS history_time ON results(uid,at DESC);
 `);
 const secure=process.env.NODE_ENV==='production'||process.env.PUBLIC_ORIGIN?.startsWith('https://'), cookieName=secure?'__Host-cc_session':'cc_session';
 const cookie=(val,age)=>cookieName+'='+val+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+(secure?'; Secure':'');
 const sessionKey=q=>{const p=(q.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='));const v=p?.slice(cookieName.length+1);return typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v)?dbhash(v):null};
 const user=q=>{const key=sessionKey(q);return key?db.prepare('SELECT u.id,u.login,u.nick FROM sessions s JOIN users u ON u.id=s.uid WHERE s.hash=? AND s.expires>?').get(key,Date.now())||null:null};
 const originOK=q=>{const o=q.headers.origin;if(!o)return false;try{const u=new URL(o);return ['http:','https:'].includes(u.protocol)&&u.origin===o&&(process.env.PUBLIC_ORIGIN?o===new URL(process.env.PUBLIC_ORIGIN).origin:u.host===q.headers.host)}catch{return false}};
 const session=(uid,q)=>{const v=crypto.randomBytes(32).toString('base64url'),now=Date.now();const old=sessionKey(q);if(old)db.prepare('DELETE FROM sessions WHERE hash=?').run(old);db.prepare('DELETE FROM sessions WHERE expires<=?').run(now);db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(dbhash(v),uid,now+TTL);return cookie(v,TTL/1000)};
 const limits=new Map();let busy=0;
 function limit(key,n,period){const now=Date.now();let a=limits.get(key);if(!a||now>=a.until){a={num:0,until:now+period};limits.set(key,a)}if(++a.num>n)throw err(429,'Слишком много попыток. Попробуйте позже.')}
 const reap=setInterval(()=>{const t=Date.now();for(const [k,v]of limits)if(t>=v.until)limits.delete(k)},60000);reap.unref();
 // Only use the socket peer by default. Allow an exact, operator-configured trusted proxy IP to provide the last hop.
 function peer(q){const direct=q.socket.remoteAddress||'unknown';if(process.env.TRUSTED_PROXY_IP&&direct===process.env.TRUSTED_PROXY_IP){const ip=String(q.headers['x-forwarded-for']||'').split(',').at(-1).trim();if(require('node:net').isIP(ip))return ip}return direct}
 const stats=(uid,offset=0)=>{
  const rows=db.prepare('SELECT id,mode,result,at FROM results WHERE uid=? ORDER BY at,id').all(uid);
  const history=db.prepare('SELECT id,mode,result,at,duration,opponent,difficulty,source FROM results WHERE uid=? ORDER BY at DESC,id DESC LIMIT 50 OFFSET ?').all(uid,offset);
  return {...summary(rows),history,more:offset+history.length<rows.length}
 };
 const insert=db.prepare('INSERT OR IGNORE INTO results(uid,id,mode,result,at,duration,opponent,difficulty,source) VALUES(?,?,?,?,?,?,?,?,?)');
 function imported(x){if(!x||typeof x.id!=='string'||!/^[-\w:]{1,100}$/.test(x.id)||!['bot','net','two'].includes(x.mode)||!(x.mode==='two'?x.result==='local':['win','loss','draw'].includes(x.result))||!Number.isSafeInteger(x.at)||x.at<0||x.at>Date.now()+300000)throw err(400,'Некорректная запись истории.');
 const duration=Number.isSafeInteger(x.duration)&&x.duration>=0&&x.duration<=366*DAY?x.duration:null;
 return [x.id,x.mode,x.result,x.at,duration,x.mode==='net'?cleanNick(x.opponent)||null:null,x.mode==='bot'&&['normal','easy'].includes(x.difficulty)?x.difficulty:null,'import']}
 function record(r){
  if(r.S.phase!=='over'||!r.S.res||!r.seats[1])return;
  const {gameId:id,res,settings}=r.S,at=r.finishedAt??=Date.now(),duration=Number.isFinite(r.startedAt)?Math.max(0,at-r.startedAt):null;
  db.exec('BEGIN');try{for(let i=0;i<2;i++){const uid=r.seats[i]?.accountId;if(!uid)continue;
   db.prepare("DELETE FROM results WHERE uid=? AND id=? AND source='import'").run(uid,id);
   insert.run(uid,id,r.bot?'bot':'net',res.win===undefined?'draw':res.win===i?'win':'loss',at,duration,r.bot?null:r.seats[1-i].name,r.bot?settings.difficulty:null,'server')
  }db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
 }
 async function body(q){if(!/^application\/json(?:;|$)/i.test(q.headers['content-type']||''))throw err(415,'Нужен JSON.');let n=0,buf=[];for await(const p of q){if((n+=p.length)>131072)throw err(413,'Слишком много данных.');buf.push(p)}try{const x=JSON.parse(Buffer.concat(buf).toString());if(!x||Array.isArray(x)||typeof x!=='object')throw 0;return x}catch{throw err(400,'Неверный формат.')}}
 async function handle(q,a){const u=new URL(q.url,'http://local'),p=u.pathname.slice(5);
 const send=(status,x,extra={})=>{a.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra});a.end(JSON.stringify(x))};
 try{const me=user(q);
 if(q.method==='GET'){
  if(p==='me')return send(200,{user:me});if(p!=='stats')throw err(404,'Не найдено.');if(!me)throw err(401,'Войдите в аккаунт.');
  let offset=Number(u.searchParams.get('offset')||0);if(!Number.isSafeInteger(offset)||offset<0)throw err(400,'Неверная страница.');return send(200,stats(me.id,offset))
 }
 if(q.method!=='POST')throw err(405,'Недопустимый метод.');if(!originOK(q))throw err(403,'Недопустимый источник запроса.');
 if(!['register','login','logout','nick','import'].includes(p))throw err(404,'Не найдено.');
 const x=await body(q);
 if(p==='register'||p==='login'){
  limit('ip:'+peer(q),45,600000);
  const login=typeof x.login==='string'?x.login.trim().toLowerCase():'',pwd=x.password;
  if(!/^[a-z0-9_]{3,30}$/.test(login)||typeof pwd!=='string'||pwd.length<1||Buffer.byteLength(pwd)>256||(p==='register'&&Array.from(pwd).length<10))throw err(400,'Логин: 3–30 латинских букв, цифр или _. Пароль: от 10 символов.');
  limit('name:'+login,18,600000);if(busy>=4)throw err(429,'Попробуйте чуть позже.');
  const found=db.prepare('SELECT * FROM users WHERE login=?').get(login);if(p==='register'&&found)throw err(409,'Логин уже занят.');
  const salt=p==='register'?crypto.randomBytes(16):found?.salt||DUMMY_SALT;let hash;busy++;try{hash=await derive(pwd,salt,64,OPTS)}finally{busy--}
  let acc;
  if(p==='register'){const nick=cleanNick(x.nick)||login;const result=db.prepare('INSERT OR IGNORE INTO users(login,nick,salt,hash) VALUES(?,?,?,?)').run(login,nick,salt,hash);if(!result.changes)throw err(409,'Логин уже занят.');acc={id:Number(result.lastInsertRowid),login,nick}}
  else {const ok=crypto.timingSafeEqual(hash,found?.hash||DUMMY);if(!ok||!found)throw err(401,'Неверный логин или пароль.');acc={id:found.id,login:found.login,nick:found.nick}}
  return send(p==='register'?201:200,{user:acc},{'Set-Cookie':session(acc.id,q)})
 }
 if(!me)throw err(401,'Войдите в аккаунт.');
 if(p==='logout'){db.prepare('DELETE FROM sessions WHERE hash=?').run(sessionKey(q));return send(200,{ok:true},{'Set-Cookie':cookie('',0)})}
 if(p==='nick'){const v=cleanNick(x.nick);if(!v)throw err(400,'Введите имя.');db.prepare('UPDATE users SET nick=? WHERE id=?').run(v,me.id);return send(200,{user:{...me,nick:v}})}
 if(x.consent!==true||!Array.isArray(x.rows)||x.rows.length>200)throw err(400,'Нужно согласие на перенос до 200 записей за запрос.');
 limit('import:'+me.id,120,60000);const clean=x.rows.map(imported);db.exec('BEGIN');let added=0;try{for(const r of clean)added+=Number(insert.run(me.id,...r).changes);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}send(200,{added})
 }catch(e){const code=Number.isInteger(e.code)&&e.code>=400&&e.code<500?e.code:500;if(code===500)console.error('Account request failed:',e.name);send(code,{error:code===500?'Не удалось сохранить данные.':e.message})}
 }
 return{user,originOK,handle,record}
}
module.exports={setup,cleanNick};
