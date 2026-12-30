const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events'),WS=require('ws');
test('bot and human rooms record authenticated server results once, including rematch',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cc-net-')),proc=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'0',DATA_DIR:dir},stdio:['ignore','pipe','inherit']});
 const clients=[];t.after(async()=>{for(const c of clients)c.terminate();if(proc.exitCode===null){proc.kill();await once(proc,'exit')}fs.rmSync(dir,{recursive:true,force:true})});
 const [buf]=await once(proc.stdout,'data');const base='http://localhost:'+buf.toString().match(/localhost:(\d+)/)[1];
 async function reg(login){return (await fetch(base+'/api/register',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({login,password:'fixture-passphrase',nick:login})})).headers.get('set-cookie').split(';')[0]}
 async function client(cookie){const ws=new WS(base.replace('http','ws')+'/ws',{headers:{Origin:base,...cookie&&{Cookie:cookie}}});clients.push(ws);const msgs=[];ws.on('message',d=>msgs.push(JSON.parse(d)));await once(ws,'open');return {ws,send(m){ws.send(JSON.stringify(m))},async wait(pred){for(let i=0;i<200;i++){const idx=msgs.findIndex(pred);if(idx>=0)return msgs.splice(idx,1)[0];await new Promise(r=>setTimeout(r,10))}throw Error('Missing response')}}}
 const ca=await reg('alpha'),cb=await reg('bravo'),A=await client(ca),B=await client(cb),guest=await client();
 const stats=async c=>(await fetch(base+'/api/stats',{headers:{Cookie:c}})).json();
 const create={t:'create',kind:'bal',hm:true,settings:{handSize:3,maxPerPiece:1,reverse:'always',difficulty:'easy'}};
 A.send({...create,opponent:'bot'});let s=await A.wait(m=>m.t==='state');a.equal(s.bot,true);a.equal(s.owned,true);a.ok(s.startedAt);a.equal(s.seats[0].name,'alpha');const botSeat=await A.wait(m=>m.t==='seat');
 A.send({t:'play',i:0,n:s.n});s=await A.wait(m=>m.t==='state'&&m.n>s.n);A.send({t:'resign',n:s.n});s=await A.wait(m=>m.t==='state'&&m.S.phase==='over');a.ok(s.finishedAt>=s.startedAt);
 let st=await stats(ca);a.equal(st.count,1);a.equal(st.history[0].source,'server');a.equal(st.history[0].difficulty,'easy');a.equal(st.history[0].result,'loss');
 A.send({t:'again',n:s.n});let next=await A.wait(m=>m.t==='state'&&m.S.gameId!==s.S.gameId);A.send({t:'resign',n:next.n});await A.wait(m=>m.t==='state'&&m.S.phase==='over');a.equal((await stats(ca)).count,2);
 guest.send({t:'join',room:botSeat.room,token:botSeat.token});a.equal((await guest.wait(m=>m.t==='error')).fatal,true);
 A.send(create);const seat=await A.wait(m=>m.t==='seat');await A.wait(m=>m.t==='state'&&m.room===seat.room);
 B.send({t:'join',room:seat.room});await B.wait(m=>m.t==='state');B.send({t:'take',name:'spoofedName'});const full=await B.wait(m=>m.t==='state'&&m.me===1);
 B.send({t:'resign',n:full.n});await B.wait(m=>m.t==='state'&&m.S.phase==='over');st=await stats(ca);a.equal(st.count,3);a.equal(st.series.net.pct,100);a.equal(st.history[0].opponent,'bravo');a.equal((await stats(cb)).history[0].result,'loss');
});
