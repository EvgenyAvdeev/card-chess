/* Single-page mobile shell. All game decisions remain in engine/app/server. */
window.CCScreens=(()=>{
const $=id=>document.getElementById(id);
const sections=Object.fromEntries(['home','setup','join','profile','game'].map(n=>[n,$(n+'Screen')]));
const STATS='card-chess-profile-v2';
const decks={bal:['Обычная','Числа 1–4 · 4 переворота'],wildest:['Бурная','Числа 1–4 · 8 переворотов'],full:['Полная','Числа 0–9 · 108 карт']};
const reverseNames={always:'Переворот разрешён',safe:'Переворот только без шаха',off:'Без переворота'};
let api={},active='home',last=null;
const value=n=>document.querySelector(`input[name="${n}"]:checked`)?.value;
const make=(tag,txt,cls)=>{const x=document.createElement(tag);if(txt!==undefined)x.textContent=txt;if(cls)x.className=cls;return x};
const read=()=>{try{const x=JSON.parse(localStorage.getItem(STATS)||'{}');return x&&typeof x==='object'&&!Array.isArray(x)?x:{}}catch{return{}}};
const write=(x)=>{try{localStorage.setItem(STATS,JSON.stringify(x))}catch{}};
function profile(){
 const entries=Object.values(read()).sort((a,b)=>b.at-a.at), personal=entries.filter(x=>x.result!=='local');
 $('profileStats').replaceChildren(...[
  ['Завершено',entries.length],['Победы',personal.filter(x=>x.result==='win').length],['Поражения',personal.filter(x=>x.result==='loss').length],['Ничьи',personal.filter(x=>x.result==='draw').length]
 ].map(([label,n])=>{let d=make('div');d.append(make('b',n),make('span',label));return d}));
 $('profileHistory').replaceChildren();
 if(!entries.length){$('profileHistory').append(make('li','Завершите первую игру, чтобы увидеть статистику.'));return}
 for(const x of entries.slice(0,50)){const li=make('li'),labels={bot:'С ботом',net:'С другом онлайн',two:'Вдвоём на экране'},results={win:'Победа',loss:'Поражение',draw:'Ничья',local:'Завершена'};
 li.append(make('span',labels[x.mode]||'Партия'),make('b',results[x.result]||'Завершена'),make('small',new Date(x.at).toLocaleDateString('ru-RU')));$('profileHistory').append(li)}
}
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
 if(changed){sections[n].scrollTop=0;updateViewport()}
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
// Safari and other mobile browsers shrink only the visual viewport for the keyboard.
// Let the open screen itself scroll; never move the document or compensate when zoomed.
function updateViewport(){const vv=window.visualViewport;
 if(vv&&Math.abs(vv.scale-1)<.01)document.documentElement.style.setProperty('--app-height',Math.floor(vv.height)+'px');
 else document.documentElement.style.removeProperty('--app-height')}
function init(callbacks){
 updateViewport();window.addEventListener('resize',updateViewport,{passive:true});window.visualViewport?.addEventListener('resize',updateViewport,{passive:true});

 api=callbacks;
 $('homeCreate').onclick=()=>show('setup');$('homeJoin').onclick=()=>show('join');$('homeProfile').onclick=()=>show('profile');$('homeResume').onclick=()=>api.resume();
 document.querySelectorAll('[data-home]').forEach(x=>x.onclick=()=>show('home'));
 $('gameHome').onclick=()=>show('home');$('new').onclick=()=>show('setup');
 $('setupRules').onclick=()=>openRules(null);$('rulesButton').onclick=()=>openRules(last);
 $('rulesClose').onclick=()=>$('rulesDialog').close();
 api.nick();
 $('themeChoice').value=CCTheme.preference();$('themeChoice').onchange=e=>CCTheme.set(e.target.value);
 $('profileNameForm').onsubmit=e=>{e.preventDefault();$('profileNick').value=api.setNick($('profileNick').value);$('profileNameStatus').textContent='Имя сохранено. Будет видно в новых сетевых партиях.'};
 $('setupForm').addEventListener('change',updateForm);
 $('setupForm').onsubmit=e=>{e.preventDefault();api.start(value('opponent'),value('kind'),config(),api.nick())};
 $('joinForm').onsubmit=e=>{e.preventDefault();const id=joinCode($('joinCode').value);if(!id){$('joinError').textContent='Нужна ссылка на комнату или её код.';$('joinError').hidden=false;return}$('joinError').hidden=true;api.join(id)};
 show('home');
}
function game(S,mode,seat){
 last=S;
 sections.game.dataset.phase=S?.phase||"";sections.game.dataset.mode=mode||"";
 if(S?.phase==='over'&&S.res&&S.gameId&&(mode!=='net'||seat===0||seat===1)){
  const all=read(),id=String(S.gameId);
  if(!Object.hasOwn(all,id)){const local=mode==='two',my=mode==='bot'?0:seat;all[id]={mode,at:Date.now(),result:local?'local':S.res.win===undefined?'draw':S.res.win===my?'win':'loss'};write(all);if(active==='profile')profile()}
 }
}
return{init,show,game,active:()=>active}
})();
