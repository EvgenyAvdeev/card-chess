// Показывает настоящую смену цвета в браузере на воспроизводимой позиции.
// PLAYWRIGHT/Chromium — необязательные инструменты разработчика; для сайта не нужны.
const A=require('node:assert/strict'),{chromium}=require('playwright'),os=require('node:os'),fs=require('node:fs/promises'),path=require('node:path'),{spawn}=require('node:child_process'),E=require('../public/engine');
(async()=>{let proc,b;const dir=await fs.mkdtemp(path.join(os.tmpdir(),'cc-color-ui-'));
try{proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:'0',DATA_DIR:dir},stdio:['ignore','pipe','inherit']});
const port=await new Promise((ok,no)=>{proc.once('error',no);proc.stdout.on('data',d=>{const m=String(d).match(/localhost:(\d+)/);if(m)ok(m[1])})});
b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
const pg=await b.newPage({viewport:{width:360,height:640},reducedMotion:'reduce'});const errors=[];pg.on('pageerror',e=>errors.push(String(e)));
const S=E.start('bal',true,{handSize:10,maxPerPiece:2,reverse:'safe',difficulty:'easy'});S.hand[0][0]={c:'w',k:'wild'};
await pg.goto('http://localhost:'+port,{waitUntil:'domcontentloaded'});await pg.evaluate(s=>localStorage.setItem('card-chess-1',JSON.stringify({S:s,mode:'two'})),S);await pg.reload({waitUntil:'domcontentloaded'});
await pg.locator('#homeResume').click();await pg.getByRole('button',{name:'Показать карты'}).click();await pg.getByRole('button',{name:/Сыграть: Смена цвета/}).first().click();A.equal(await pg.locator('.paint-b').isDisabled(),true);
await pg.locator('.paint-y').click();const sq=id=>pg.locator('#board button[aria-label^="'+id+',"]');
await sq('a7').click();const after1=await pg.evaluate(()=>JSON.parse(localStorage.getItem('card-chess-1')).S);A.equal(after1.b[8].c,'b');A.equal(after1.turn,'w');
await sq('b7').click();const after=await pg.evaluate(()=>JSON.parse(localStorage.getItem('card-chess-1')).S);
A.equal(after.b[8].c,'w');A.equal(after.b[9].c,'w');A.equal(after.turn,'b');A.deepEqual(errors,[]);console.log('OK: wild card → two separate pawn taps → atomic transfer → other turn; fourth disabled.');
}finally{await b?.close();if(proc&&proc.exitCode===null)await new Promise(r=>{proc.once('exit',r);proc.kill()});await fs.rm(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
