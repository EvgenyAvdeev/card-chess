// Deterministic UI regression: actual card and chess move clicks, not a mock DOM.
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
async function turn(page,expected){
  await page.waitForFunction(value=>document.body.dataset.turn===value,expected,{timeout:4500});
}
async function boardStyle(page){
  return page.evaluate(()=>['.bw','#board','#board button:first-child','#board button.d'].map(sel=>{
    const css=getComputedStyle(document.querySelector(sel));
    return [css.backgroundColor,css.borderColor,css.boxShadow,css.outlineColor]
  }));
}
async function gradient(page){return page.locator('#gameScreen').evaluate(el=>getComputedStyle(el).backgroundImage)}
async function rootBg(page){return page.locator('body').evaluate(el=>getComputedStyle(el).backgroundColor)}
async function assertSlot(page,{empty=false,hand=true}={}){
  await page.locator('.hand-strip').waitFor();
  const slot=page.locator('#card');
  assert.equal(await slot.count(),1);
  assert(await slot.isVisible(),'fixed card slot must have a box, including before first turn');
  assert.equal(await slot.locator('.card').count(),empty?0:1,'empty slot before draw, one actual card after draw');
  assert.equal(await slot.locator('.card.back').count(),0,'no dummy back placeholder');
  const box=await slot.boundingBox(),v=page.viewportSize();
  assert(box.width>0&&box.height>0);
  assert(box.x>=0&&box.x+box.width<=v.width+1,'card slot clipped by viewport');
  if(hand){
    const row=page.locator('#hand .row'),r=await row.boundingBox();
    assert(box.x>=r.x+r.width-2,'card is fixed to right of hand, not after its overflow');
    const horizontal=await row.evaluate(el=>{
      const scrolls=el.scrollWidth>el.clientWidth;
      el.scrollLeft=el.scrollWidth;
      return {scrolls,offset:el.scrollLeft,vertical:el.scrollHeight>el.clientHeight+1};
    });
    const after=await slot.boundingBox();
    assert(Math.abs(after.x-box.x)<1,'card slot moved while scrolling hand');
    assert(!horizontal.vertical,'hand must not become vertically scrolling');
    if(v.width<=390) assert(horizontal.scrolls&&horizontal.offset>0,'10-card hand requires horizontal scrolling');
    await row.evaluate(el=>el.scrollLeft=0);
  }
}
async function noDocumentScroll(page){
  const m=await page.evaluate(()=>({
    viewport:[innerWidth,innerHeight],document:[document.scrollingElement.scrollWidth,document.scrollingElement.scrollHeight],
    xy:[scrollX,scrollY]
  }));
  assert(m.document.every((n,i)=>n<=m.viewport[i]+1),'document scroll: '+JSON.stringify(m));
  assert.deepEqual(m.xy,[0,0]);
}
async function fixture(browser,base,size,mode,hand){
  const context=await browser.newContext({viewport:size,isMobile:size.width<=390,hasTouch:size.width<=390,reducedMotion:'reduce',colorScheme:'light'});
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route(/https?:\/\/(?!localhost:)/,r=>r.abort());
  await page.goto(base);
  const S=E.start('bal',hand,{handSize:hand?10:0,maxPerPiece:2,reverse:'off',difficulty:'easy'});
  if(hand) S.hand[0][0]={c:'r',k:'num',n:1};else S.deck[S.deck.length-1]={c:'r',k:'num',n:1};
  await page.evaluate(({S,mode})=>localStorage.setItem('card-chess-1',JSON.stringify({S,mode})),{S,mode});
  await page.reload();
  await turn(page,'neutral');
  const bg=await rootBg(page);
  await page.locator('#homeResume').click();
  return {context,page,bg};
}
async function makeMove(page,hand){
  if(hand) await page.locator('#hand').getByRole('button',{name:/Сыграть: Число 1 красная/}).first().click();
  else await page.locator('#deck').click();
  await assertSlot(page,{hand:hand&&await page.locator('#hand').isVisible()});
  await page.locator('#board button[aria-label^="e2,"]').click();
  await page.locator('#board button[aria-label^="e4"]').click();
  const state=await page.evaluate(()=>JSON.parse(localStorage.getItem('card-chess-1')).S);
  assert.equal(state.b[36].t,'P','e2→e4 applied');
  assert.equal(state.b[36].c,'w');
  assert.equal(state.b[52],null);
}
async function main(){
  const dataDir=await fs.mkdtemp(path.join(os.tmpdir(),'cc-turn-ui-'));let server,browser;
  try{
    server=await serve(dataDir);
    browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
    for(const size of sizes){
      const label=size.width+'x'+size.height;
      const {context,page,bg}=await fixture(browser,server.url,size,'bot',true);
      await turn(page,'mine');
      await assertSlot(page,{empty:true});
      const myStyle=await boardStyle(page);
      const myGradient=await gradient(page); assert.notEqual(myGradient,'none','own turn gradient is visible on the entire game screen');
      assert.equal(await rootBg(page),bg,'game background stable before draw');
      await makeMove(page,true);
      await turn(page,'other');
      const otherStyle=await boardStyle(page);
      assert.notEqual(await gradient(page),myGradient);
      assert.equal(await gradient(page),'none');
      assert.notDeepEqual(myStyle,otherStyle,'board turn highlighting must actually change');
      assert.equal(await rootBg(page),bg,'red card must not recolor the rest of page');
      await noDocumentScroll(page);
      await page.locator('#gameHome').click();
      await turn(page,'neutral');
      assert.equal(await rootBg(page),bg);
      assert.equal(await gradient(page),'none','no hidden game gradient in menu');
      const neutralStyle=await boardStyle(page);
      assert.deepEqual(neutralStyle,otherStyle,'menu must remove turn highlighting');
      assert.equal(await page.locator('#homeJoin .tile-icon svg').count(),1,'join icon is SVG, not font-fallback arrow');
      await noDocumentScroll(page);
      await context.close();

      const t=await fixture(browser,server.url,size,'two',false);
      await turn(t.page,'mine');
      await assertSlot(t.page,{empty:true,hand:false});
      assert(await t.page.locator('#deck').isVisible(),'random draw available');
      await makeMove(t.page,false);
      await assertSlot(t.page,{hand:false});
      assert(await t.page.locator('#deck').isVisible(),'next random draw available');
      await noDocumentScroll(t.page);
      await t.context.close();
      const p=await fixture(browser,server.url,size,'two',true);
      await turn(p.page,'neutral');
      assert.equal(await gradient(p.page),'none','covered hand is neutral');
      await p.page.getByRole('button',{name:'Показать карты'}).click();
      await turn(p.page,'mine');
      assert.notEqual(await gradient(p.page),'none');
      await makeMove(p.page,true);
      await turn(p.page,'neutral');
      assert.equal(await gradient(p.page),'none','pass device resets highlighting');
      await p.context.close();
      console.log('OK: '+label+' bot and two-player actual clicks, stable card slot, hand scrolling, turn styles, home reset');
    }
    assert.deepEqual(errors,[]);
  }finally{
    await browser?.close();
    if(server&&server.child.exitCode===null)await new Promise(resolve=>{server.child.once('exit',resolve);server.child.kill('SIGTERM');});
    await fs.rm(dataDir,{force:true,recursive:true});
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
