const {test}=require('node:test'), a=require('node:assert/strict'), fs=require('node:fs'), os=require('node:os'), path=require('node:path'), {spawn}=require('node:child_process'), {once}=require('node:events');
test('real account and import boundaries',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cc-account-')),proc=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'0',DATA_DIR:dir},stdio:['ignore','pipe','inherit']});
 t.after(async()=>{if(proc.exitCode===null){proc.kill();await once(proc,'exit')}fs.rmSync(dir,{recursive:true,force:true})});
 const [buf]=await once(proc.stdout,'data');const base='http://localhost:'+buf.toString().match(/localhost:(\d+)/)[1];
 const post=(path,body,c='',origin=base)=>fetch(base+'/api/'+path,{method:'POST',headers:{Origin:origin,Cookie:c,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const get=(p,c='')=>fetch(base+'/api/'+p,{headers:{Cookie:c}}); const reg={login:'Test_Player',password:'long-sample-test-pass',nick:'Ладья'};
 a.equal((await get('me')).status,200);a.equal((await get('stats')).status,401);
 a.equal((await post('register',reg,'','https://other.invalid')).status,403);
 const r=await post('register',reg);a.equal(r.status,201);const cookie=r.headers.get('set-cookie').split(';')[0];a.match(r.headers.get('set-cookie'),/HttpOnly/i);
 a.equal((await post('register',{...reg,login:'TEST_PLAYER'})).status,409);
 a.equal((await (await get('stats',cookie)).json()).count,0);
 const rows=[{id:'legacy-one',at:1730000000000,mode:'bot',result:'win',verified:true}];
 a.equal((await post('import',{rows},cookie)).status,400);
 a.equal((await (await post('import',{consent:true,rows},cookie)).json()).added,1);
 a.equal((await (await post('import',{consent:true,rows},cookie)).json()).added,0);
 const stats=await (await get('stats',cookie)).json();a.equal(stats.count,1);a.equal(stats.history[0].source,'import');a.equal(stats.history[0].duration,null);
 a.equal((await post('logout',{},cookie)).status,200);a.equal((await get('stats',cookie)).status,401);
 a.equal((await post('login',{login:'test_player',password:'wrong-password'})).status,401);
 const log=await post('login',{...reg,login:'test_player'});a.equal(log.status,200);const c2=log.headers.get('set-cookie').split(';')[0];a.notEqual(c2,cookie);
 const rr=await post('register',{...reg,login:'other_player'});a.equal((await (await get('stats',rr.headers.get('set-cookie').split(';')[0])).json()).count,0);
});

test('account history and login persist across real process restart and browsers',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cc-account-restart-'));let server,base;
 const boot=async()=>{server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'0',DATA_DIR:dir},stdio:['ignore','pipe','inherit']});const [buf]=await once(server.stdout,'data');base='http://localhost:'+buf.toString().match(/localhost:(\d+)/)[1]};
 const stop=async()=>{if(server&&server.exitCode===null&&!server.signalCode){server.kill();await once(server,'exit')}};
 t.after(async()=>{await stop();fs.rmSync(dir,{recursive:true,force:true})});await boot();
 const post=(route,body,c='')=>fetch(base+'/api/'+route,{method:'POST',headers:{Origin:base,Cookie:c,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const fixture={login:'restart_test',password:'test-fixture-raise-63',nick:'Конь'};const r=await post('register',fixture);a.equal(r.status,201);const old=r.headers.get('set-cookie').split(';')[0];
 a.equal((await post('import',{consent:true,rows:[{id:'one',at:1700000000000,mode:'net',result:'draw',opponent:'Ладья',duration:12000}]},old)).status,200);
 await stop();await boot();
 const stats=async cookie=>(await fetch(base+'/api/stats',{headers:{cookie}})).json();
 a.equal((await stats(old)).count,1);const newer=await post('login',fixture);a.equal(newer.status,200);const second=newer.headers.get('set-cookie').split(';')[0],s=await stats(second);
 a.equal(s.history[0].opponent,'Ладья');a.equal(s.history[0].duration,12000);a.equal(s.history[0].result,'draw');a.equal(s.history[0].source,'import');
});
