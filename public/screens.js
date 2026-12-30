/* Single-page mobile shell. All game decisions remain in engine/app/server. */
window.CCScreens=(()=>{
const $=id=>document.getElementById(id);
const sections=Object.fromEntries(['home','setup','join','profile','game'].map(n=>[n,$(n+'Screen')]));
const decks={bal:['Обычная','Числа 1–4 · 4 переворота'],wildest:['Бурная','Числа 1–4 · 8 переворотов'],full:['Полная','Числа 0–9 · 108 карт']};
const reverseNames={always:'Переворот разрешён',safe:'Переворот только без шаха',off:'Без переворота'};
let api={},active='home',last=null;
const value=n=>document.querySelector(`input[name="${n}"]:checked`)?.value;
const make=(tag,txt,cls)=>{const x=document.createElement(tag);if(txt!==undefined)x.textContent=txt;if(cls)x.className=cls;return x};
function profile(){CCAccount.refresh()}
function rooms(){
 const raw=api.listRooms?.()||{}, entries=Array.isArray(raw)?raw:Object.entries(raw);
 const visible=entries.filter(e=>Array.isArray(e)&&e[0]&&typeof e[1]==='object').sort((a,b)=>(b[1].at||0)-(a[1].at||0)).slice(0,8);
 $('rooms').replaceChildren();$('recentRooms').hidden=!visible.length;
 for(const[id,x]of visible){const li=make('li'),btn=make('button','Открыть','btn');btn.onclick=()=>api.join(id);li.append(make('span',(x.opp||'Ожидает друга')+(x.over?' · окончена':'')),btn);$('rooms').append(li)}
}
function show(n){
 if(!sections[n])return;const changed=active!==n;active=n;
 for(const[k,el]of Object.entries(sections))el.hidden=k!==n;
 document.body.dataset.screen=n;
 if(n!=='game')document.body.dataset.turn='neutral';
 if(changed){sections[n].scrollTop=0;if(n==='profile')$('profileBody').scrollTop=0;updateViewport()}
 if(n==='home')$('homeResume').hidden=!api.localResume?.();
 if(n==='join'){rooms();$('joinError').hidden=true}
 if(n==='profile'){profile();$('themeChoice').value=CCTheme.preference();$('profileNick').value=api.nick();$('profileNameStatus').textContent='Будет видно друзьям в новых сетевых партиях.'}
 if(n==='setup')updateForm();
}
function updateForm(){
 const m=value('opponent');
 $('botDifficulty').hidden=m!=='bot';
 $('handCountRow').hidden=value('handMode')!=='hand';
 $('deckHint').textContent=decks[value('kind')||'bal'][1];
}
function config(){return{handSize:value('handMode')==='hand'?+$('handCount').value:0,maxPerPiece:+$('maxPerPiece').value,reverse:$('reverse').value,difficulty:$('difficulty').value}}
function rules(s){const c=s?.settings||s?.config||config();
 const h=c.handSize??(s?.hm?3:0),max=c.maxPerPiece??1,rev=c.reverse||'always',kind=s?.kind||value('kind')||'bal';
 const text=[decks[kind]?.[0]||'Обычная',h?`Рука: ${h} карт`:'Случайная карта',`Ходов фигурой: до ${max}`,reverseNames[rev]||reverseNames.always];
 $('ruleSummary').replaceChildren(...text.map(t=>make('span',t)));
}
function openRules(s){rules(s);$('rulesDialog').showModal()}
function joinCode(v){v=v.trim();if(/^[\w-]{6,20}$/.test(v))return v;
 try{const u=new URL(v,location.origin);return u.pathname.match(/^\/g\/([\w-]{6,20})\/?$/)?.[1]||null}catch{return null}}
// Keep ordinary CSS dynamic heights and only adjust for a visual overlay.
// A focused profile input should scroll within the inner list, not the document.
let viewportFrame=0;
function revealProfileInput(){
 if(active!=='profile')return;
 const el=document.activeElement,body=$('profileBody');
 if(!el||!body?.contains(el)||!el.matches('input:not([type=hidden]),textarea'))return;
 const view=body.getBoundingClientRect(),r=el.getBoundingClientRect(),pad=10;
 if(r.bottom>view.bottom-pad)body.scrollTop+=r.bottom-view.bottom+pad;
 if(r.top<view.top+pad)body.scrollTop-=view.top+pad-r.top;
}
function updateViewport(){
 const vv=window.visualViewport,root=document.documentElement;
 const overlay=!!vv&&Math.abs(vv.scale-1)<.01&&vv.height<window.innerHeight-1;
 if(overlay)root.style.setProperty('--app-height',Math.floor(vv.height)+'px');
 else root.style.removeProperty('--app-height');
 // Only profile has the keyboard-panning correction; game and setup keep their
 // existing dynamic viewport logic. Absolute page coordinates include Safari's
 // non-zero visualViewport offsetTop and any automatic document pan.
 if(overlay&&active==='profile'){
  const pageTop=Number.isFinite(vv.pageTop)?vv.pageTop:(window.scrollY||0)+(vv.offsetTop||0);
  root.dataset.profileKeyboard='1';
  root.style.setProperty('--profile-keyboard-top',Math.round(pageTop)+'px');
  root.style.setProperty('--profile-keyboard-height',Math.floor(vv.height)+'px');
 }else{
  delete root.dataset.profileKeyboard;root.style.removeProperty('--profile-keyboard-top');root.style.removeProperty('--profile-keyboard-height');
 }
 cancelAnimationFrame(viewportFrame);viewportFrame=requestAnimationFrame(revealProfileInput);
}

function init(callbacks){
 updateViewport();window.addEventListener('resize',updateViewport,{passive:true});window.visualViewport?.addEventListener('resize',updateViewport,{passive:true});window.visualViewport?.addEventListener('scroll',updateViewport,{passive:true});$('profileBody').addEventListener('focusin',updateViewport);$('profileBody').addEventListener('focusout',updateViewport);

 api=callbacks;CCAccount.init(api);
 $('homeCreate').onclick=()=>show('setup');$('homeJoin').onclick=()=>show('join');$('homeProfile').onclick=()=>show('profile');$('homeResume').onclick=()=>api.resume();
 document.querySelectorAll('[data-home]').forEach(x=>x.onclick=()=>show('home'));
 $('gameHome').onclick=()=>show('home');$('new').onclick=()=>show('setup');
 $('setupRules').onclick=()=>openRules(null);$('rulesButton').onclick=()=>openRules(last);
 $('rulesClose').onclick=()=>$('rulesDialog').close();
 api.nick();
 $('themeChoice').value=CCTheme.preference();$('themeChoice').onchange=e=>CCTheme.set(e.target.value);
 $('profileNameForm').onsubmit=async e=>{e.preventDefault();try{$('profileNick').value=CCAccount.user?await CCAccount.setNick($('profileNick').value):api.setNick($('profileNick').value);$('profileNameStatus').textContent='Имя сохранено. Будет видно в новых сетевых партиях.'}catch(err){$('profileNameStatus').textContent=err.message}};
 $('setupForm').addEventListener('change',updateForm);
 $('setupForm').onsubmit=e=>{e.preventDefault();api.start(value('opponent'),value('kind'),config(),api.nick())};
 $('joinForm').onsubmit=e=>{e.preventDefault();const id=joinCode($('joinCode').value);if(!id){$('joinError').textContent='Нужна ссылка на комнату или её код.';$('joinError').hidden=false;return}$('joinError').hidden=true;api.join(id)};
 show('home');
}
function game(S,mode,seat,meta={}){
 last=S;
 sections.game.dataset.phase=S?.phase||"";sections.game.dataset.mode=mode||"";
 if(S?.phase==='over'&&S.res&&S.gameId&&(mode!=='net'||seat===0||seat===1)){
  if(meta.owned||(CCAccount.user&&mode!=='two'))return;
  const local=mode==='two',my=mode==='bot'?0:seat,at=meta.finishedAt??Date.now();
  CCAccount.localResult(String(S.gameId),{mode,at,result:local?'local':S.res.win===undefined?'draw':S.res.win===my?'win':'loss',opponent:meta.opponent||null,difficulty:mode==='bot'?S.settings?.difficulty||null:null,duration:Number.isFinite(meta.startedAt)?Math.max(0,at-meta.startedAt):null});
  if(active==='profile')profile();
 }
}
return{init,show,game,active:()=>active}
})();
