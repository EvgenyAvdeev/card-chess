{
const $=i=>document.getElementById(i),calm=matchMedia('(prefers-reduced-motion:reduce)').matches,wait=ms=>new Promise(r=>setTimeout(r,ms));
const SH={
P:'<circle cx="24" cy="15.500" r="7.500"/><path d="M19 22h10l4 16H15z"/>',
R:'<path d="M12 8h6v4h3V8h6v4h3V8h6v11l-4 3 2 16H14l2-16-4-3z"/>',
B:'<circle cx="24" cy="6.500" r="3"/><path d="M24 9c10 6 11 14 5 19l4 10H15l4-10c-6-5-5-13 5-19z"/>',
Q:'<path d="M9 13l8 8 2-13 5 11 5-11 2 13 8-8-5 25H14z"/><circle cx="9" cy="12" r="2.500"/><circle cx="19" cy="7.500" r="2.500"/><circle cx="29" cy="7.500" r="2.500"/><circle cx="39" cy="12" r="2.500"/>',
K:'<path d="M22 2h4v4h4v4h-4v5h-4v-5h-4V6h4z"/><path d="M24 16c-6-5-15-1-13 7 1 5 4 8 4 15h18c0-7 3-10 4-15 2-8-7-12-13-7z"/>',
N:'<path d="M15 38c0-8 8-10 8-15-4 1-6 4-10 4-4 0-5-4-3-7l6-8 1-7 6 4c10 1 13 11 11 29z"/>'};
const EY={P:[21,27,15],R:[20,28,26],B:[21,27,20],Q:[20,28,28],K:[20,28,26],N:[18,18,15]};
const pc=(t,c)=>{const f=c==='w'?'#fffdf6':'#2c2138',e=c==='w'?'#1d1626':'#fff4e0',y=EY[t];return`<svg viewBox="0 0 48 48" aria-hidden="true"><g fill="${f}" stroke="${c==='w'?'#1d1626':'#120c18'}" stroke-width="2" stroke-linejoin="round">${SH[t]}<rect x="10" y="37" width="28" height="7" rx="3"/></g><g fill="${e}"><circle cx="${y[0]}" cy="${y[2]}" r="1.700"/><circle cx="${y[1]}" cy="${y[2]}" r="1.700"/></g></svg>`};
const pip='<svg viewBox="8 4 32 42" aria-hidden="true"><g fill="#1d1626">'+SH.P+'<rect x="12" y="37" width="24" height="7" rx="3"/></g></svg>';
const REV='<svg viewBox="0 0 48 48" aria-hidden="true"><g fill="none" stroke="#1d1626" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21a16 16 0 0 1 28-7M39 27a16 16 0 0 1-28 7"/><path d="M38 4v11H27M10 44V33h11"/></g></svg>';
const SKIP='<svg viewBox="0 0 48 48" aria-hidden="true"><g fill="none" stroke="#1d1626" stroke-width="6"><circle cx="24" cy="24" r="17"/><path d="M12 36L36 12"/></g></svg>';
const face=k=>k.k==='num'?`<strong>${k.n}</strong><div class="pips">${pip.repeat(k.n)}</div>`:k.k==='rev'?REV:k.k==='skip'?SKIP:k.k==='wild'?'<strong>◈</strong>':`<strong>+${k.n}</strong>`;
const COL={r:'красная',y:'жёлтая',g:'зелёная',b:'синяя',w:''};
const title=k=>({num:'Число '+k.n,rev:'Переворот',skip:'Пропуск',wild:'Смена цвета',plus:'+'+k.n})[k.k];
const cardEl=k=>`<div class="card ${k.c}" role="img" aria-label="${title(k)} ${COL[k.c]}">${face(k)}</div>`;
const pl=(n,a,b,c)=>n%10===1&&n%100!==11?a:n%10>1&&n%10<5&&(n%100<11||n%100>14)?b:c;
$('rl').innerHTML=[[{c:'r',k:'num',n:3},'Число','Выполните столько шахматных ходов. Лимит повторов для одной фигуры задаётся при создании партии. Меньше нельзя, если ходы ещё есть. При 0 ход пропускается.'],
[{c:'b',k:'rev'},'Переворот','Доска поворачивается: фигуры соперника теперь ваши, а ваши — его, до следующего переворота. Вы сразу играете ещё одну карту, уже за новые фигуры. Если вы были под шахом, шах достаётся сопернику, и отвечает он.'],
[{c:'g',k:'plus',n:2},'+2 и +4','Верните до 2 или до 4 своих съеденных фигур на свободные клетки двух ближних к вам рядов (пешки — только на второй) и сделайте один обычный ход. Порядок любой.'],
[{c:'y',k:'skip'},'Пропуск','Сделайте один ход. Соперник свой ход пропускает, если ему не объявлен шах.'],
[{c:'w',k:'wild'},'Смена цвета','Красный: заберите чужую фигуру, кроме пешки и короля. Жёлтый: заберите две пешки. Зелёный: отдайте одну свою фигуру, кроме короля. Синий пока не используется. Выберите цвет, затем подсвеченные клетки. Если нет ни одной допустимой цели, сделайте обычный ход, если он возможен.']].map(([k,h,t])=>`<div>${cardEl(k)}<div><h3>${h}</h3><p>${t}</p></div></div>`).join('');
$('deck').innerHTML=pc('N','w');const BACK=`<div class="card back deck0" role="img" aria-label="Карта рубашкой вверх">${pc('N','w')}</div>`;
const KEY='card-chess-1';let S,mode='bot',sel=null,dropT=null,hist=[],busy=false,gen=0,shut=false,seen=null;
// Сеть: G — партия на сервере {id,me,seats:[{name,on}],n,undo}; me = -1, пока место не занято
let paintMode=null,paintSel=[];const resetPaint=()=>{paintMode=null;paintSel=[]};
let G=null,ws=null,netMsg='',pend=false,retry=0,rtimer=0;
const esc=t=>String(t).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const bt=$('board'),cells=[];
const bottom=()=>mode==='net'&&G?.me===1?1:0,view=()=>S.flip!==(bottom()===1);
for(let v=0;v<64;v++){const x=document.createElement('button');x.type='button';if((v>>3)+(v&7)&1)x.className='d';x.onclick=()=>tap(view()?63-v:v);bt.append(x);cells.push(x)}
const ready=()=>mode!=='net'||!!G&&G.me>=0&&!!G.seats[1];
const who=n=>mode==='bot'?['Вы','Бот'][n]:mode==='net'?(n===G?.me?'Вы':G?.seats[n]?.name||'Соперник'):'Игрок '+(n+1);
const cur=()=>E.owner(S,S.turn);
// away: сейчас ходит не тот, кто сидит за этим экраном
const away=()=>mode==='bot'?cur()===1:mode==='net'?!ready()||cur()!==G.me:false,covered=()=>mode==='two'&&S.hm&&seen!==cur();
function turnIndicator(){document.body.dataset.turn=CCScreens.active()!=='game'||!S||S.phase==='over'||!ready()||netMsg||covered()?'neutral':away()?'other':'mine'}
const NM={P:'пешка',N:'конь',B:'слон',R:'ладья',Q:'ферзь',K:'король'};
const targets=()=>S.phase!=='play'||away()?[]:dropT?E.drops(S,dropT):sel!==null&&S.left?E.moves(S,sel):[];
function say(){const me=who(cur()),you=me==='Вы',col=S.turn==='w'?'белыми':'чёрными',ch=S.phase!=='over'&&E.inCheck(S.b,S.turn);let a='',b='';
if(S.phase==='over')a='Партия окончена';
else if(mode==='net'&&!ready())a=G?.me<0?'Вас приглашают':G?'Ждём соперника':'Подключение';
else if(S.phase==='draw'){a=S.hm?(you?'Сыграйте карту':away()?me+' выбирает карту':me+', сыграйте карту'):away()?me+' тянет карту':you?'Тяните карту':me+', тяните карту';
const n=S.note;b=n==='rev'||n==='revcheck'?`Переворот! ${you?'Теперь вы играете':me+' теперь играет'} ${col}.`:n==='zero'?'Был 0, ход пропущен.':n==='skipped'?'Соперник пропускает ход.':S.log.length||S.hm?'':'Нажмите на колоду с конём.';
if(S.stuck)b+=(ch?' Шах, и ходов нет!':' Ходов нет!')+' Нужна карта, которая спасёт позицию.';else if(ch)b='Шах! '+b}
else if(S.phase==='wild'){a=away()?me+' меняет цвет':paintMode==='pawns'?(paintSel.length?'Выберите вторую пешку':'Выберите первую пешку'):paintMode?'Выберите фигуру на доске':'Выберите эффект цвета';b=away()?'':paintMode?'Подсвечены допустимые клетки.':'Короля перекрашивать нельзя.'}
else{const l=S.left,p=[];if(l)p.push(`${l} ${pl(l,'ход','хода','ходов')}`);if(S.drops)p.push(l?`возврат: до ${S.drops}`:`можно вернуть ${S.drops} ${pl(S.drops,'фигуру','фигуры','фигур')}`);
a=(you?'Осталось: ':me+': ')+p.join(', ');
b=ch?'Шах! Сначала защитите короля.':S.drops&&!away()?'Выберите жёлтую фигуру у доски и клетку для неё.':S.note==='nopaint'?'Нет целей для смены цвета: сделайте один ход.':S.note==='safecheck'?'Переворот запрещён при шахе: защитите короля.':l>1?(S.settings?.maxPerPiece>1?'Одной фигурой: до '+S.settings.maxPerPiece+' ходов за серию.':'Каждый ход — новой фигурой.'):S.card.k==='skip'?'После него соперник пропускает ход.':S.card.k==='plus'&&!S.drops&&!S.log.at(-1).mv.some(x=>x[0]==='+')?'Возвращать пока некого, только ход.':''}
$('say').textContent=a;$('sub').textContent=b.trim()}
function bar(el,n){const c=(n===0)===!S.flip?'w':'b',mine=S.phase==='play'&&S.turn===c&&S.drops>0&&!away(),had={},w=who(n);
$(el).innerHTML=`<span class="sw ${c}"></span><b>${esc(w)}${cur()===n&&S.phase!=='over'&&ready()?' ходит'+(w==='Вы'?'е':''):''}</b><div class="cap">${[...S.cap[c]].sort((a,b)=>'QRBNP'.indexOf(a)-'QRBNP'.indexOf(b)).map(t=>mine?had[t]?'':(had[t]=1,`<button type="button" data-t="${t}" class="${dropT===t?'on':''}" aria-label="Вернуть: ${NM[t]}">${pc(t,c)}</button>`):`<span title="Съедена: ${NM[t]}">${pc(t,c)}</span>`).join('')}</div>`;
$(el).querySelectorAll('button').forEach(x=>x.onclick=()=>{dropT=dropT===x.dataset.t?null:x.dataset.t;sel=null;render()})}
const mkBtn=(box,t,f,c='')=>{const x=document.createElement('button');x.type='button';x.className='btn '+c;x.textContent=t;x.onclick=f;box.append(x);return x};
function hand(){const H=$('hand'),scroll=H.querySelector('.row')?.scrollLeft||0;H.innerHTML='';if(!S.hm||S.phase==='over')return;const n=mode==='two'?cur():bottom(),my=S.phase==='draw'&&!away()&&!busy,cov=covered();
const p=document.createElement('p');p.textContent=mode==='two'?'Карты: '+who(n):'Ваши карты';const row=document.createElement('div');row.className='row';H.append(p,row);
if(S.hand[n][0]?.k==='hidden'){p.textContent='Карты';row.innerHTML=S.hand[n].map(()=>BACK).join('');return}
if(cov){row.innerHTML=S.hand[n].map(()=>BACK).join('');const a=document.createElement('div');a.style.marginTop='14px';mkBtn(a,'Показать карты',()=>{seen=cur();render()},'main');H.append(a);return}
S.hand[n].forEach((k,i)=>{const ok=!my||E.playable(S,k),x=document.createElement('button');x.type='button';x.className='card '+k.c+(ok?'':' no');x.innerHTML=face(k);x.disabled=!my||!ok;x.setAttribute('aria-label',`Сыграть: ${title(k)} ${COL[k.c]}`);x.onclick=()=>useCard(i);row.append(x)});row.scrollLeft=scroll}
function banner(){turnIndicator();const N=$('net');N.innerHTML='';let t='',bs=[],link='';
if(mode==='net'){if(netMsg)t=netMsg;else if(!G)t='Подключаемся к партии…';
else if(G.me<0){t=G.seats[0].name+' приглашает вас сыграть.';bs=[['Играть',()=>send({t:'take',name:nick()})]]}
else if(!G.seats[1]){t='Отправьте другу ссылку. Как только он войдёт, партия начнётся.';const x=document.createElement('input');x.type='text';x.readOnly=true;x.value=location.origin+'/g/'+G.id;x.setAttribute('aria-label','Ссылка на партию');x.onfocus=()=>x.select();link=x;bs=[['Скопировать',async e=>{const b=e.currentTarget;x.select();try{await navigator.clipboard.writeText(x.value)}catch{document.execCommand('copy')}b.textContent='Скопировано'}]]}
else{const o=G.seats[1-G.me];t=G.bot?'Партия с ботом · '+(S.settings.difficulty==='easy'?'лёгкий':'обычный'):`Партия с игроком ${o.name}${o.on?'':'. Сейчас не в сети, партия сохранена'}.`;if(S.phase!=='over')bs=[['Сдаться',resign]]}
if(!ready()||netMsg)bs.push(['В меню',()=>{location.href='/'}])}
N.hidden=!t;if(!t)return;const p=document.createElement('p');p.textContent=t;const a=document.createElement('div');a.className='acts';bs.forEach(b=>mkBtn(a,...b));N.append(p);if(link)N.append(link);N.append(a)}
function render(){const choices=S.phase==='wild'&&!away()?E.paints(S):[];const px=new Set(choices.filter(x=>x.mode===paintMode&&paintSel.every(i=>x.sq.includes(i))).flatMap(x=>x.sq));turnIndicator();const V=view(),tg=targets(),ck=E.inCheck(S.b,S.turn)?E.kingAt(S.b,S.turn):-1,act=S.phase==='play'&&S.left>0&&!away();
cells.forEach((x,v)=>{const i=V?63-v:v,p=S.b[i],t=tg.some(m=>m.to===i)||px.has(i),g=x.classList;
x.innerHTML=(p?pc(p.t,p.c):'')+(v>55?`<i class="f">${'abcdefgh'[i&7]}</i>`:'')+(v%8===0?`<i class="k">${8-(i>>3)}</i>`:'');
g.toggle('last',S.last.includes(i));g.toggle('sel',i===sel||paintSel.includes(i));g.toggle('to',t);g.toggle('hit',t&&!!p);g.toggle('chk',i===ck);g.toggle('done',!!p&&S.phase==='play'&&!E.mayMove(S,p));
x.setAttribute('aria-label',E.name(i)+(p?`, ${NM[p.t]}, ${p.c==='w'?'белые':'чёрные'}`:'')+(t?', можно сюда':''));x.style.cursor=t||act&&p&&p.c===S.turn?'pointer':'default'});
bar('p0',bottom());bar('p1',1-bottom());say();hand();banner();$('deck').hidden=S.hm;$('deck').disabled=S.phase!=='draw'||away()||busy;
const A=$('acts');A.innerHTML='';
if(S.phase==='wild'&&!away())for(const [id,label,style] of [['strong','Сильная','r'],['pawns','Две пешки','y'],['own','Своя','g'],['fourth','Резерв','b']]){
const b=mkBtn(A,label,()=>{paintMode=id;paintSel=[];render()},'paint-'+style);b.disabled=!choices.some(x=>x.mode===id)||pend;b.setAttribute('aria-pressed',String(paintMode===id));b.setAttribute('aria-label',({strong:'Красный: перекрасить сильную фигуру соперника',pawns:'Жёлтый: перекрасить две пешки соперника',own:'Зелёный: отдать свою фигуру',fourth:'Синий: пока недоступен'})[id]);}
if(S.phase==='play'&&!S.left&&!away())mkBtn(A,'Завершить ход',()=>{if(mode==='net')return send({t:'stop'});push();E.stop(S);done()},'main');
const undo=$('undoTurn'),canUndo=!busy&&S.phase!=='over'&&(mode==='net'?G?.undo&&!away():hist.length);
undo.disabled=!canUndo;undo.style.visibility=canUndo?'visible':'hidden';undo.onclick=()=>{if(undo.disabled)return;if(mode==='net')return send({t:'undo'});gen++;S=JSON.parse(hist.pop());shut=false;if(mode==='two')seen=cur();done()};
$('log').innerHTML=S.log.slice(-40).reverse().map(l=>`<li><b>${esc(who(l.who))}, ${l.c==='w'?'белые':'чёрные'}, ${title(l.card).toLowerCase()}:</b> ${esc(l.mv.join(', '))||(l.card.k==='rev'?'стороны поменялись':l.card.k==='num'&&!l.card.n?'пропуск':'…')}</li>`).join('')||'<li>Здесь появится запись партии.</li>';
const o=$('over');if(S.phase==='over'&&!shut){const q=S.res,mine=q.win!==undefined&&who(q.win)==='Вы';o.hidden=false;
o.innerHTML=`<h2>${q.why==='mate'?(mine?'Мат, вы победили':'Мат, победа: '+esc(who(q.win))):q.why==='resign'?(mine?'Соперник сдался, вы победили':'Вы сдались'):'Ничья'}</h2><p>${q.why==='mate'?'Мат поставили '+(q.c==='w'?'белые':'чёрные')+'.':q.why==='stale'?'Пат: ходов нет, а шаха тоже нет.':q.why==='quiet'?'60 ходов без взятий, ходов пешкой и возвратов.':''}</p><div class="row"></div>`;
const R=o.lastChild;mkBtn(R,'Сыграть ещё',()=>mode==='net'?send({t:'again'}):begin(mode,S.kind,S.hm,S.settings));mkBtn(R,'Посмотреть доску',()=>{shut=true;render()})}else o.hidden=true;CCScreens.game(S,G?.bot?'bot':mode,mode==='net'?(G?.me??-1):0,{owned:G?.owned,opponent:G?.seats?.[1-G.me]?.name,startedAt:G?.startedAt??S.startedAt,finishedAt:G?.finishedAt})}
function showCard(deal){const slot=$('card');slot.innerHTML=S.card?cardEl(S.card):'';slot.classList.toggle('is-empty',!S.card);slot.setAttribute('aria-label',S.card?'Текущая карта: '+title(S.card):'Карта пока не выбрана');if(deal)slot.firstChild?.classList.add('deal')}
// Локальная партия живёт в браузере, сетевая — только на сервере
function save(){if(mode!=='net')try{localStorage.setItem(KEY,JSON.stringify({S,mode}))}catch{}}
const push=()=>hist.push(JSON.stringify(S));
function done(){resetPaint();sel=dropT=null;showCard();render();save();robot()}
function slide(m){if(calm||m.drop)return;const V=view(),v=i=>V?63-i:i,go=(f,t)=>{const a=v(f),b=v(t),w=cells[0].offsetWidth,s=cells[b].querySelector('svg');cells[b].style.zIndex=3;s?.animate([{transform:`translate(${((a&7)-(b&7))*w}px,${((a>>3)-(b>>3))*w}px)`},{transform:'none'}],{duration:220,easing:'ease-out'}).finished.catch(()=>{}).then(()=>cells[b].style.zIndex='')};go(m.from,m.to);if(m.cas)go(...m.cas)}
function doMove(m){if(mode==='net'){sel=dropT=null;send(m.drop?{t:'drop',p:m.drop,to:m.to}:{t:'move',from:m.from,to:m.to,pro:m.pro});render();return}if(!away())push();E.act(S,m);sel=dropT=null;render();slide(m);save()}
function tap(i){if(S.phase==='wild'&&!busy&&!pend&&!away()&&paintMode){
if(paintSel.includes(i)){paintSel=paintSel.filter(n=>n!==i);render();return}
const sq=[...paintSel,i],choices=E.paints(S,paintMode).filter(x=>sq.every(j=>x.sq.includes(j)));if(!choices.length)return;
if(sq.length===choices[0].sq.length){if(mode==='net'){send({t:'wild',mode:paintMode,sq});resetPaint();render();return}push();if(E.paint(S,paintMode,sq))done();else hist.pop()}
else{paintSel=sq;render()}return}
if(busy||pend||S.phase!=='play'||away())return;const t=targets().filter(m=>m.to===i);
if(t.length>1){const o=$('over');o.hidden=false;o.innerHTML='<h2>Кем станет пешка?</h2><div class="row"></div>';t.forEach(m=>{const x=document.createElement('button');x.className='pc';x.innerHTML=pc(m.pro,S.turn);x.setAttribute('aria-label',NM[m.pro]);x.onclick=()=>{doMove(m);robot()};o.lastChild.append(x)});return}
if(t.length){doMove(t[0]);robot();return}
const p=S.b[i];dropT=null;sel=p&&p.c===S.turn&&i!==sel&&S.left&&E.mayMove(S,p)?i:null;render()}
// Поворот доски: крутим старую картинку, потом рисуем новую
async function spin(){turnIndicator();$('undoTurn').disabled=true;$('undoTurn').style.visibility='hidden';$('deck').disabled=true;$('acts').innerHTML=$('hand').innerHTML='';$('say').textContent='Переворот!';$('sub').textContent='Игроки меняются фигурами.';
if(calm)return;await wait(350);const o={duration:900,easing:'ease-in-out',fill:'forwards'},an=[bt.animate([{transform:'rotate(0)'},{transform:'rotate(180deg)'}],o)];bt.querySelectorAll('svg').forEach(s=>an.push(s.animate([{transform:'rotate(0)'},{transform:'rotate(-180deg)'}],o)));await wait(930);an.forEach(a=>a.cancel())}
async function take(i){const old=view();if(S.hm&&!away())push();else hist=[];if(!E.play(S,i)){hist.pop();return}
if(S.card.k==='rev'||S.phase==='over')hist=[];save();showCard(true);const g=gen;
if(view()!==old){busy=true;await spin();busy=false}if(g!==gen)return;if(mode==='two'&&S.card.k==='rev'&&S.note==='rev')seen=cur();
sel=dropT=null;showCard(false);render()}
async function useCard(i){if(busy||pend||S.phase!=='draw'||away()||covered())return;if(mode==='net')return send({t:'play',i});await take(i);robot()}
$('deck').onclick=()=>{if(!S.hm)useCard(0)};
let running=false;
function botCard(){if(!S.hm||S.settings?.difficulty!=='easy')return E.pick(S);const indices=S.hand[cur()].map((k,i)=>E.playable(S,k)?i:-1).filter(i=>i>=0);return indices[Math.floor(Math.random()*indices.length)]}
function botMove(){if(S.settings?.difficulty!=='easy')return E.best(S);const m=[...E.drops(S),...(S.left?E.moves(S):[])];return m[Math.floor(Math.random()*m.length)]}
async function robot(){if(running||mode!=='bot')return;running=true;try{while(CCScreens.active()==='game'&&mode==='bot'&&away()&&S.phase!=='over'){const g=gen;await wait(S.phase==='draw'?1000:650);if(CCScreens.active()!=='game'||g!==gen||mode!=='bot'||!away()||busy)continue;
if(S.phase==='draw'){const u=hist;await take(botCard());if(g===gen&&S.phase!=='draw')hist=[];continue}
if(S.phase==='wild'){const x=E.choosePaint(S,S.settings?.difficulty==='easy');if(x)E.paint(S,x.mode,x.sq);render();save();continue}
const m=botMove();if(!m)E.stop(S),render(),save();else doMove(m)}}finally{running=false}}
function begin(m,k,h,settings){if(mode==='net')leave();gen++;mode=m;S=E.start(k,h,settings);S.startedAt=Date.now();resetPaint();CCScreens.show('game');hist=[];shut=false;seen=null;done()}

// ---- Сеть: сервер ведёт партию, браузер только показывает её и просит сделать ход ----
const RK='card-chess-rooms',NK='card-chess-nick';
const ls=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},put=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
function cleanNick(v){return typeof v==='string'?v.replace(/[\p{C}]/gu,'').trim().slice(0,20):''}
let savedNick=cleanNick(ls(NK,''));
function randomNick(){const words=['Конь','Ферзь','Ладья','Шахматист','Игрок','Гроссмейстер','Слон'];const r=new Uint32Array(2);crypto.getRandomValues(r);return words[r[0]%words.length]+' '+(1000+r[1]%9000)}
function nick(){if(CCAccount.user)return CCAccount.user.nick;if(!savedNick){savedNick=randomNick();put(NK,savedNick)}return savedNick}
function setNick(v){savedNick=cleanNick(v)||nick();put(NK,savedNick);return savedNick}
const mem={};
const roomKey=()=>CCAccount.user?RK+':u:'+CCAccount.user.id:RK;
const known=()=>ls(roomKey(),{}),token=id=>known()[id]?.token||mem[id];
function remember(id,x){if(x.token)mem[id]=x.token;const k=known();k[id]={...k[id],...x,at:Date.now()};put(roomKey(),Object.fromEntries(Object.entries(k).sort((a,b)=>b[1].at-a[1].at).slice(0,20)))}
function forget(id){const k=known();delete k[id];put(roomKey(),k)}
function send(m){if(ws?.readyState!==1||pend)return;pend=true;ws.send(JSON.stringify({...m,n:G?.n}))}
function leave(){clearTimeout(rtimer);const w=ws;ws=null;w?.close();G=null;netMsg='';pend=false;document.title=TITLE;if(location.pathname!=='/')history.pushState(null,'','/')}
// first — первое сообщение после подключения: создать партию или войти в неё
function connect(first){clearTimeout(rtimer);pend=false;const w=ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws');let stop=false;
w.onopen=()=>w.send(JSON.stringify(G?.id?{t:'join',room:G.id,token:token(G.id)}:first));
w.onmessage=e=>{if(w!==ws)return;const m=JSON.parse(e.data);pend=false;
if(m.t==='seat'){remember(m.room,{token:m.token});if(location.pathname!=='/g/'+m.room)history.pushState(null,'','/g/'+m.room);return}
if(m.t==='error'){if(m.fatal){stop=true;if(m.gone&&m.room)forget(m.room);netMsg=m.text;G=null}else $('sub').textContent=m.text;banner();return}
if(m.t==='state'){retry=0;netMsg='';state(m)}};
w.onclose=ev=>{if(w!==ws||stop)return;if(ev.code===4001){location.assign('/');return}pend=false;netMsg='Связь прервалась, подключаемся снова…';banner();rtimer=setTimeout(()=>connect(first),Math.min(10000,500*2**retry++))}}
async function state(m){const same=G&&G.n===m.n&&G.me===m.me&&!!G.seats[1]===!!m.seats[1],presenceChanged=G&&JSON.stringify(G.seats)!==JSON.stringify(m.seats),was=G?S:null,old=view();G={id:m.room,bot:m.bot,owned:m.owned,startedAt:m.startedAt,finishedAt:m.finishedAt,me:m.me,seats:m.seats,n:m.n,undo:m.undo};
if(m.me>=0)remember(G.id,{opp:m.seats[1-m.me]?.name||'',over:m.S.phase==='over'});
if(same){turnIndicator();if(presenceChanged||$('net').textContent.includes('Связь прервалась')){banner();bar('p0',bottom());bar('p1',1-bottom())}return}
S=m.S;resetPaint();sel=dropT=null;shut=false;document.title=(S.phase!=='over'&&ready()&&!away()?'Ваш ход! ':'')+TITLE;showCard(!!was&&!!S.card&&S.log.length>was.log.length);if(busy)return;
if(was&&view()!==old&&S.card?.k==='rev'&&S.log.length>=was.log.length){busy=true;await spin();busy=false;showCard();render();return}
render();if(was&&S.card?.k!=='wild'&&S.last.length===2&&S.last.join()!==was.last.join())slide({from:S.last[0],to:S.last[1]})}
function enter(first){if(ws)leave();resetPaint();CCScreens.show('game');gen++;mode='net';G=null;netMsg='';S=E.start('bal',false);hist=[];shut=false;sel=dropT=null;showCard();render();connect(first)}
function resign(ev){const x=ev.currentTarget;if(x.dataset.sure)send({t:'resign'});else{x.dataset.sure=1;x.textContent='Точно сдаться?'}}
addEventListener('popstate',()=>location.reload());
// Бесплатный хостинг усыпляет сервис без запросов: пока сетевая партия открыта и не окончена, напоминаем о себе
setInterval(()=>{if(mode==='net'&&G&&S.phase!=='over')fetch('/healthz',{cache:'no-store'}).catch(()=>{})},5*60e3);
const TITLE=document.title,rm=location.pathname.match(/^\/g\/([\w-]{6,20})$/)?.[1];
const localGame=()=>{const d=ls(KEY,null);return d?.S?.b?.length===64&&Array.isArray(d.S.hand)&&['two','bot'].includes(d.mode)?d:null};
function resumeLocal(){const d=localGame();if(!d)return;if(mode==='net')leave();gen++;S=d.S;mode=d.mode;
E.upgrade(S);
hist=[];seen=null;shut=false;CCScreens.show('game');done()}
async function initialize(){await CCAccount.boot();
CCScreens.init({changed(){gen++;if(ws)leave();for(const key of Object.keys(mem))delete mem[key]},start(m,kind,config,name){if(m==='net'||m==='bot'&&CCAccount.user){enter({t:'create',opponent:m,kind,hm:config.handSize>0,settings:config,name:nick()})}else begin(m,kind,config.handSize>0,config)},
join(id){if(!/^[\w-]{6,20}$/.test(id))return;location.assign('/g/'+id)},resume:resumeLocal,
listRooms:known,localResume:()=>!CCAccount.user&&!!localGame(),nick,setNick});
if(rm)enter({t:'join',room:rm,token:token(rm)});else CCScreens.show('home');
}initialize();
}
