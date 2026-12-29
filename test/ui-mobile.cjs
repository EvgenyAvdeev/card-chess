// Device-size smoke test. Uses Playwright and local Chromium when available.
// No browser packages are part of application runtime dependencies.
// node test/ui-mobile.cjs  (optionally CHROMIUM_PATH or SCREENSHOTS_DIR)
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {chromium}=require('playwright');
const executablePath=process.env.CHROMIUM_PATH;

const project=path.join(__dirname,'..');
const sizes=[{width:360,height:640},{width:390,height:844}];
const shotDir=process.env.SCREENSHOTS_DIR;
const errors=[];
const selector=page=>({
  create: page.locator('#homeCreate'),
  join: page.locator('#homeJoin'),
  profile:page.locator('#homeProfile'),
  rules:page.locator('#rulesButton'),
  start:page.locator('#setupForm button[type=submit]'),
});
async function screenshot(page,name){
  if(shotDir){await fs.mkdir(shotDir,{recursive:true});await page.screenshot({path:path.join(shotDir,name+'.png')});}
}
async function visible(locator){
  await locator.waitFor({state:'visible',timeout:4500}); 
}
async function inViewport(page,loc,label,allowScroll=false){
  await visible(loc); const box=await loc.boundingBox(),v=page.viewportSize();
  assert(box && box.width>0 && box.height>0,label+' missing geometry');
  assert(box.x>=-2 && box.x+box.width<=v.width+2,label+' overflows horizontally: '+JSON.stringify(box));
  if(!allowScroll) assert(box.y>=-2 && box.y+box.height<=v.height+2,label+' overflows vertically: '+JSON.stringify(box));
}
async function noDocumentOverflow(page,label){
  const dims=await page.evaluate(()=>({w:document.scrollingElement.scrollWidth,h:document.scrollingElement.scrollHeight,vw:innerWidth,vh:innerHeight}));
  assert(dims.w<=dims.vw+2,label+' horizontal page overflow: '+JSON.stringify(dims));
  assert(dims.h<=dims.vh+2,label+' vertical page overflow: '+JSON.stringify(dims));
}
async function fresh(browser,base,size){
  const context=await browser.newContext({viewport:size,deviceScaleFactor:1,isMobile:true,hasTouch:true,colorScheme:'light',reducedMotion:'reduce'});
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(String(e)));
  // Offline-font scenario: no third-party fetches. Core app runs without webfont.
  await page.route(/https?:\/\/(?!localhost:)/,r=>r.abort());
  await page.goto(base);
  return {context,page};
}
async function serve(dataDir){
  const proc=spawn(process.execPath,['server.js'],{cwd:project,env:{...process.env,PORT:'0',DATA_DIR:dataDir},stdio:['ignore','pipe','inherit']});
  const port=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('server start timeout')),10000);
    proc.stdout.on('data',d=>{
      const m=String(d).match(/localhost:(\d+)/);
      if(m){clearTimeout(timer);resolve(+m[1]);}
    });
    proc.once('exit',code=>{clearTimeout(timer);reject(Error('server exited '+code));});
    proc.once('error',reject);
  });
  return {proc,url:'http://localhost:'+port};
}
async function checkGame(page,label){
  await inViewport(page,page.locator('#board'),label+' board');
  assert.equal(await page.locator('#board button').count(),64);
  await inViewport(page,page.locator('#say'),label+' turn status');
  if(await page.locator('#hand').isVisible()) await inViewport(page,page.locator('#hand'),label+' hand');
  if(await page.locator('#deck').isVisible()) await inViewport(page,page.locator('#deck'),label+' deck');
  await noDocumentOverflow(page,label);
}
async function checkHome(page,label){
  const s=selector(page);
  await inViewport(page,s.create,label+' create');
  await inViewport(page,s.join,label+' join');
  await inViewport(page,s.profile,label+' profile');
  await noDocumentOverflow(page,label);
}
async function main(){
  const dataDir=await fs.mkdtemp(path.join(os.tmpdir(),'cc-mobile-ui-'));
  let service,browser;
  try{
    service=await serve(dataDir);
    browser=await chromium.launch({...(executablePath?{executablePath}:{}),headless:true,args:['--no-sandbox']});
    const base=service.url;
    for(const size of sizes){
      const label=size.width+'x'+size.height;
      const {context,page}=await fresh(browser,base,size);
      const s=selector(page);
      await checkHome(page,label);
      await screenshot(page,'home-'+label);
      await s.create.focus();
      await page.keyboard.press('Enter');
      await visible(page.locator('#setupScreen'));
      assert.equal(await page.locator('#handCount').inputValue(),'3');
      assert.equal(await page.locator('#maxPerPiece').inputValue(),'1');
      assert.equal(await page.locator('input[name=opponent]:checked').inputValue(),'bot');
      await inViewport(page,s.start,label+' setup submit');
      await noDocumentOverflow(page,label+' bot setup');
      await screenshot(page,'setup-'+label);
      await s.start.click();
      await checkGame(page,label+' bot default');
      assert.equal(await page.locator('#hand .card').count(),3);
      await s.rules.click();
      await visible(page.locator('#rulesDialog'));
      assert.match(await page.locator('#ruleSummary').innerText(),/Рука: 3 карт/);
      assert.match(await page.locator('#ruleSummary').innerText(),/Ходов фигурой: до 1/);
      await inViewport(page,page.locator('#rulesClose'),label+' rules close');
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#rulesDialog').isVisible(),false);
      await page.locator('#gameHome').click();
      await checkHome(page,label+' after game');
      await visible(page.locator('#homeResume'));
      await page.locator('#homeResume').click();
      await checkGame(page,label+' resume');
      await page.locator('#new').click();
      await visible(page.locator('#setupScreen'));
      await page.locator('#handCount').selectOption('10');
      await page.locator('#maxPerPiece').selectOption('2');
      await page.locator('#reverse').selectOption('safe');
      await page.locator('input[name=kind][value=full]').check();
      await s.start.click();
      await checkGame(page,label+' ten cards');
      assert.equal(await page.locator('#hand .card').count(),10);
      await page.locator('#hand .row').evaluate(el=>el.scrollLeft=el.scrollWidth);
      assert(await page.locator('#hand .row').evaluate(el=>el.scrollLeft>0),'не прокручивается длинная рука');
      await screenshot(page,'ten-cards-'+label);
      await page.locator('#new').click();
      await page.locator('input[name=opponent][value=two]').check();
      await s.start.click();
      await checkGame(page,label+' shared-screen hidden ten-card hand');
      await page.locator('#hand').getByRole('button',{name:'Показать карты'}).click();
      await checkGame(page,label+' shared-screen revealed ten-card hand');
      assert.equal(await page.locator('#hand .card').count(),10);
      await page.locator('#new').click();
      await page.locator('input[name=handMode][value=random]').check();
      await inViewport(page,s.start,label+' two-player submit');
      await noDocumentOverflow(page,label+' two-player setup');
      await s.start.click();
      await checkGame(page,label+' two-player random');
      assert(await page.locator('#deck').isVisible());
      assert.equal(await page.locator('#hand').isVisible(),false);
      await page.locator('#gameHome').click();
      await s.profile.click();
      await visible(page.locator('#profileStats'));
      await screenshot(page,'profile-'+label);
      await context.close();
      console.log('OK: '+label+' home keyboard entry, bot default, rules, resume, ten-card hand, random local two-player and profile');
    }
    for(const size of sizes){
    const label=size.width+'x'+size.height;
    const {context:A,page:a}=await fresh(browser,base,size);
    const {context:B,page:b}=await fresh(browser,base,size);
    await selector(a).create.click();
    await a.locator('input[name=opponent][value=net]').check();
    await a.locator('#setupNick').fill('Анна');
    await a.locator('#handCount').selectOption('10');
    await a.locator('#reverse').selectOption('off');
    await a.locator('#maxPerPiece').selectOption('2');
    await inViewport(a,selector(a).start,'friend setup submit');
    await noDocumentOverflow(a,'friend setup');
    await screenshot(a,'friend-setup-'+label);
    await selector(a).start.click();
    await visible(a.locator('#net input[readonly]'));
    await noDocumentOverflow(a,label+' waiting for friend');
    const url=await a.locator('#net input[readonly]').inputValue();
    const room=new URL(url).pathname.split('/').at(-1);
    assert.match(room,/^[\w-]{6,20}$/);
    await selector(b).join.click();
    await visible(b.locator('#joinForm'));
    await b.locator('#joinCode').fill('!');
    await b.locator('#joinForm button').click();
    await visible(b.locator('#joinError'));
    await b.locator('#joinCode').fill(room);
    await b.locator('#joinForm button').click();
    await b.locator('#net input:not([readonly])').fill('Борис');
    await b.locator('#net').getByRole('button',{name:'Играть',exact:true}).click();
    await b.locator('#net').getByRole('button',{name:'Сдаться',exact:true}).waitFor();
    await a.locator('#net').getByRole('button',{name:'Сдаться',exact:true}).waitFor();
    await checkGame(a,'network A');
    await checkGame(b,'network B');
    assert.equal(await a.locator('#hand .card').count(),10);
    assert.equal(await b.locator('#hand .card').count(),10);
    await screenshot(a,'network-A-'+label);
    await selector(a).rules.click();
    assert.match(await a.locator('#ruleSummary').innerText(),/Рука: 10 карт/);
    assert.match(await a.locator('#ruleSummary').innerText(),/Ходов фигурой: до 2/);
    assert.match(await a.locator('#ruleSummary').innerText(),/Без переворота/);
    await a.locator('#rulesClose').click();
    // Link entry in the same authenticated context reconnects to the room.
    await b.locator('#gameHome').click();
    await selector(b).join.click();
    await b.locator('#joinCode').fill(url);
    await b.locator('#joinForm button').click();
    await visible(b.locator('#board'));
    await b.locator('#net').getByRole('button',{name:'Сдаться',exact:true}).waitFor();
    assert.equal(await b.locator('#hand .card').count(),10);
    await b.reload();
    await b.locator('#net').getByRole('button',{name:'Сдаться',exact:true}).waitFor();
    assert.equal(await b.locator('#hand .card').count(),10);
    // Result and profile should record one finished party, not each visit to it.
    await b.locator('#net').getByRole('button',{name:'Сдаться',exact:true}).click();
    await b.locator('#net').getByRole('button',{name:'Точно сдаться?',exact:true}).click();
    await visible(a.locator('#over'));
    await visible(b.locator('#over'));
    await b.reload();
    await visible(b.locator('#over'));
    await b.locator('#gameHome').click();
    await selector(b).profile.click();
    await visible(b.locator('#profileStats'));
    assert.equal(await b.locator('#profileStats b').first().innerText(),'1');
    assert.equal(await b.locator('#profileHistory li').count(),1);
    await screenshot(b,'network-profile-'+label);
    console.log('OK: '+label+' network invitation, join by raw code and URL, rules synchronized, page reload, completed game counted once');
    await A.close();await B.close();
    }
  }finally{
    await browser?.close();
    if(service&&service.proc.exitCode===null) await new Promise(resolve=>{service.proc.once('exit',resolve);service.proc.kill('SIGTERM');});
    await fs.rm(dataDir,{recursive:true,force:true});
  }
  assert.deepEqual(errors,[],'browser page errors');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
