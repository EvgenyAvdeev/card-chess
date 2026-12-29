// Layout/appearance regression: selected card stable, undo, persistent theme.
// CHROMIUM_PATH=/path/to/chromium node test/ui-layout-theme.cjs
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {chromium}=require('playwright');
const E=require('../public/engine.js');
const project=path.join(__dirname,'..');
const sizes=[{width:360,height:640},{width:390,height:844},{width:1280,height:800}];
const errors=[];
async function serve(dataDir){
  const child=spawn(process.execPath,['server.js'],{cwd:project,env:{...process.env,PORT:'0',DATA_DIR:dataDir},stdio:['ignore','pipe','inherit']});
  const port=await new Promise((ok,no)=>{
    child.once('error',no);
    child.once('exit',code=>no(Error('server stopped '+code)));
    child.stdout.on('data',d=>{const m=String(d).match(/localhost:(\d+)/);if(m)ok(m[1])});
  });
  return {child,url:'http://localhost:'+port};
}
async function fresh(browser,url,size){
  const context=await browser.newContext({viewport:size,isMobile:size.width<=390,hasTouch:size.width<=390,reducedMotion:'reduce',colorScheme:'light'});
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route(/https?:\/\/(?!localhost:)/,r=>r.abort());
  await page.goto(url);
  return {context,page};
}
async function seed(page){
  const S=E.start('bal',true,{handSize:10,maxPerPiece:2,reverse:'off',difficulty:'easy'});
  S.hand[0][0]={c:'r',k:'num',n:2};
  await page.evaluate(S=>localStorage.setItem('card-chess-1',JSON.stringify({S,mode:'bot'})),S);
  await page.reload();
  await page.locator('#homeResume').click();
}
const state=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('card-chess-1')).S);
async function geom(page){
  return page.evaluate(()=>{
    const rect=sel=>{
      const el=document.querySelector(sel);
      if(!el)return null;
      const r=el.getBoundingClientRect();
      return {x:r.x,y:r.y,w:r.width,h:r.height};
    };
    return Object.fromEntries(['#hand .row','#chosenSlot','#card','#hand .card','#card .card','#say','#undoTurn'].map(sel=>[sel,rect(sel)]));
  });
}
function stable(a,b,label){
  for(const sel of ['#hand .row','#chosenSlot','#card']){
    assert(a[sel]&&b[sel]);
    for(const k of ['x','y','w','h'])
      assert(Math.abs(a[sel][k]-b[sel][k])<=1.5,label+' geometry changed '+sel+' '+k+': '+JSON.stringify([a[sel],b[sel]]));
  }
}
function inspectGeometry(g,label){
  assert(g['#undoTurn']&&g['#undoTurn'].w>0&&g['#undoTurn'].h>0,label+' undo reserved even unavailable');
  assert(g['#say'],label+' status');
  assert(g['#undoTurn'].x>=g['#say'].x+g['#say'].w-2,label+' undo not on right of status: '+JSON.stringify(g));
  assert(Math.abs((g['#undoTurn'].y+g['#undoTurn'].h/2)-(g['#say'].y+g['#say'].h/2))<20,label+' undo not on same row: '+JSON.stringify(g));
  const ratio=g['#card'].w/g['#hand .card'].w;
  assert(ratio>=1.35&&ratio<=1.65,label+' chosen slot width ratio '+ratio);
  if(g['#card .card']){
    const actual=g['#card .card'].w/g['#hand .card'].w;
    assert(actual>=1.35&&actual<=1.65,label+' actual chosen card width ratio '+actual);
  }
}
async function screenFits(page,label){
  const d=await page.evaluate(()=>{
    const s=[...document.querySelectorAll('.screen')].find(x=>!x.hidden);
    return {outer:document.scrollingElement.scrollHeight,vh:innerHeight,height:s.clientHeight,scroll:s.scrollHeight};
  });
  assert(d.outer<=d.vh+2,label+' document overflow: '+JSON.stringify(d));
  assert(d.scroll<=d.height+2,label+' screen unnecessarily scrolls: '+JSON.stringify(d));
}
const rgb=v=>(v.match(/[\d.]+/g)||[]).slice(0,3).map(Number);
function lum(value){
  const a=rgb(value).map(v=>{const s=v/255;return s<=.04045?s/12.92:((s+.055)/1.055)**2.4});
  assert.equal(a.length,3,'computed RGB color '+value);
  return a[0]*.2126+a[1]*.7152+a[2]*.0722;
}
function contrast(a,b){const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
async function palette(page){
  return page.evaluate(()=>{
    const style=el=>{const c=getComputedStyle(el);return{bg:c.backgroundColor,fg:c.color,scheme:c.colorScheme,gradient:c.backgroundImage}};
    return {root:style(document.documentElement),body:style(document.body),game:style(document.getElementById('gameScreen')),
      theme:document.documentElement.dataset.theme,meta:document.querySelector('meta[name=theme-color]').content};
  });
}
async function theme(page,value){
  await page.locator('#themeChoice').waitFor({state:'visible',timeout:4500});
  await page.locator('#themeChoice').selectOption(value);
  await page.waitForFunction(v=>document.documentElement.dataset.theme===v,value,{timeout:4500});
  const p=await palette(page);
  assert.equal(p.root.scheme,value);
  assert(contrast(p.body.bg,p.body.fg)>=4.5,'body contrast '+JSON.stringify(p));
  assert(value==='dark'?lum(p.body.bg)<.18:lum(p.body.bg)>.5,'theme is visibly '+value);
  const native=p.meta;
  const hex=native.match(/^#([0-9a-f]{6})$/i);
  if(hex){
    const c=hex[1].match(/../g).map(v=>parseInt(v,16));assert.deepEqual(p.body.bg.match(/\d+/g).map(Number),c,'native status bar matches opaque page palette');
    assert(value==='dark'?lum('rgb('+c.join(',')+')')<.18:lum('rgb('+c.join(',')+')')>.5);
  }else{
    assert(value==='dark'?lum(native)<.18:lum(native)>.5);
  }
  return p;
}
async function profile(page){
  await page.locator('#homeProfile').click();
  await page.locator('#profileScreen').waitFor();
}
async function checkContrast(page,selector){
  const c=await page.locator(selector).evaluate(el=>({bg:getComputedStyle(el).backgroundColor,fg:getComputedStyle(el).color}));
  assert(contrast(c.bg,c.fg)>=4.5,selector+' contrast: '+JSON.stringify(c));
}
async function local(browser,base,size){
  const label=size.width+'x'+size.height;
  const {context,page}=await fresh(browser,base,size);
  await seed(page);
  assert.equal(await page.locator('#card .card').count(),0);
  const before=await geom(page),initial=await state(page);
  inspectGeometry(before,label);
  assert(!await page.locator('#undoTurn').isVisible(),'unavailable undo hidden');
  await screenFits(page,label+' before draw');
  const draw=()=>page.locator('#hand').getByRole('button',{name:/Сыграть: Число 2 красная/}).first().click();
  await draw();
  await page.locator('#card .card').waitFor();
  const drawn=await geom(page);
  inspectGeometry(drawn,label);
  stable(before,drawn,label+' drawn');
  await screenFits(page,label+' after draw');
  await page.locator('#undoTurn').click();
  const undone=await state(page);
  assert.deepEqual(undone.b,initial.b);
  assert.deepEqual(undone.hand,initial.hand);
  assert.equal(undone.card,null);
  stable(before,await geom(page),label+' undo card');
  await draw();
  await page.locator('#board button[aria-label^="e2,"]').click();
  await page.locator('#board button[aria-label^="e4"]').click();
  const moved=await state(page);
  assert.equal(moved.b[36].t,'P');
  assert.equal(moved.left,1);
  stable(drawn,await geom(page),label+' after move');
  await page.locator('#undoTurn').click();
  const prior=await state(page);
  assert.deepEqual(prior.b,initial.b);
  assert.equal(prior.left,2);
  assert.equal(prior.card.n,2);
  stable(drawn,await geom(page),label+' undo move');

  await page.locator('#gameHome').click();
  await profile(page);
  const dark=await theme(page,'dark');
  await checkContrast(page,'#profileNick');
  await page.reload();
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
  assert.equal((await palette(page)).body.bg,dark.body.bg,'dark persists on full reload');
  await checkContrast(page,'#homeJoin');
  await page.locator('#homeResume').click();
  const darkGame=await palette(page);
  assert.equal(darkGame.body.bg,dark.body.bg,'card colors independent from dark body');
  assert.notEqual(darkGame.game.gradient,'none','own-turn gradient still present in dark');
  await page.locator('#rulesButton').click();
  await checkContrast(page,'#rulesDialog');
  await page.locator('#rulesClose').click();
  await page.locator('#gameHome').click();
  await profile(page);
  const light=await theme(page,'light');
  assert.notEqual(light.body.bg,dark.body.bg);
  await page.reload();
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');
  assert.equal((await palette(page)).body.bg,light.body.bg,'light persists on full reload');
  await context.close();
  console.log('OK: '+label+' chosen card stable, +50% width, reserved undo, undo card/move, dark/light profile/theme persistence');
}
async function main(){
  const dataDir=await fs.mkdtemp(path.join(os.tmpdir(),'cc-layout-theme-'));let server,browser;
  try{
    server=await serve(dataDir);
    browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
    for(const size of sizes)await local(browser,server.url,size);
    assert.deepEqual(errors,[]);
  }finally{
    await browser?.close();
    if(server&&server.child.exitCode===null)await new Promise(resolve=>{server.child.once('exit',resolve);server.child.kill('SIGTERM');});
    await fs.rm(dataDir,{force:true,recursive:true});
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
