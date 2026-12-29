// Правила игры, общие для сервера и браузера. Клетки 0..63, 0 = a8, 63 = h1. Этот блок не трогает страницу.
const E=(()=>{
const R=i=>i>>3,C=i=>i&7,on=(r,c)=>r>=0&&r<8&&c>=0&&c<8,opp=c=>c==='w'?'b':'w';
const DI=[[1,1],[1,-1],[-1,1],[-1,-1]],OR=[[1,0],[-1,0],[0,1],[0,-1]],KN=[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]];
const SL={B:DI,R:OR,Q:[...DI,...OR]};
const name=i=>'abcdefgh'[C(i)]+(8-R(i));
const rnd=n=>{const a=new Uint32Array(1);crypto.getRandomValues(a);return a[0]%n};
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=rnd(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
// Состав колод: num[n] — сколько карт числа n на каждый цвет, rev/skip/plus2 — тоже на цвет, wild/plus4 — на всю колоду
const DECKS={bal:{num:[0,3,3,2,1],rev:1,skip:1,plus2:2,wild:2,plus4:2},wildest:{num:[0,2,2,2,1],rev:2,skip:1,plus2:2,wild:4,plus4:4},full:{num:[1,2,2,2,2,2,2,2,2,2],rev:2,skip:2,plus2:2,wild:4,plus4:4}};
function makeDeck(kind){const D=DECKS[kind]||DECKS.bal,d=[],add=(n,k)=>{while(n-->0)d.push({...k})};
for(const c of'rygb'){D.num.forEach((q,n)=>add(q,{c,k:'num',n}));add(D.rev,{c,k:'rev'});add(D.skip,{c,k:'skip'});add(D.plus2,{c,k:'plus',n:2})}
add(D.wild,{c:'w',k:'wild'});add(D.plus4,{c:'w',k:'plus',n:4});return shuffle(d)}
const HAND=3;
const DEFAULTS={handSize:3,maxPerPiece:1,reverse:'always',difficulty:'normal'};
function config(raw={},hm=true){const d={...DEFAULTS,handSize:hm===false?0:3};if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
const s={...d};for(const k of Object.keys(raw)){if(!Object.hasOwn(d,k))return null;s[k]=raw[k]}
return Number.isInteger(s.handSize)&&(s.handSize===0||s.handSize>=2&&s.handSize<=10)&&Number.isInteger(s.maxPerPiece)&&s.maxPerPiece>=1&&s.maxPerPiece<=9&&['always','safe','off'].includes(s.reverse)&&['normal','easy'].includes(s.difficulty)?s:null}
const mayMove=(S,p)=>!!p&&S.moved.reduce((n,id)=>n+(id===p.id),0)<(S.settings?.maxPerPiece||1);
function start(kind='bal',hm=true,raw={}){const settings=config(raw,hm);if(!settings)throw Error('Недопустимые настройки');hm=settings.handSize>0;const b=Array(64).fill(null);let id=0;[...'RNBQKBNR'].forEach((t,c)=>{b[c]={t,c:'b',id:id++};b[8+c]={t:'P',c:'b',id:id++};b[48+c]={t:'P',c:'w',id:id++};b[56+c]={t,c:'w',id:id++}});
const S={b,id,kind,settings,gameId:Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16).padStart(8,'0')).join(''),hm,hand:[[],[]],stuck:false,turn:'w',flip:false,cr:{wK:1,wQ:1,bK:1,bQ:1},ep:[],epNew:[],deck:makeDeck(kind).filter(k=>settings.reverse!=='off'||k.k!=='rev'),disc:[],card:null,phase:'draw',left:0,drops:0,moved:[],cap:{w:[],b:[]},skip:false,quiet:0,res:null,log:[],note:'',last:[]};
if(hm)for(const h of S.hand)while(h.length<settings.handSize)h.push(pop(S));return S}
// Upgrade pre-settings saves without dealing fresh hands, resetting seats or modifying the board.
function upgrade(S,legacyId){if(!S.settings)S.settings=config({},S.hm);if(!S.gameId)S.gameId=legacyId||Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16)).join('-');if(S.phase==='wild'&&!paints(S).length){if(moves(S).length){S.phase='play';S.left=1;S.note='nopaint'}else finish(S)}return S}
function pop(S){if(!S.deck.length){S.deck=shuffle(S.disc);S.disc=[]}return S.deck.pop()}
const owner=(S,c)=>(c==='w')===!S.flip?0:1;
function attackers(b,sq,by){const r=R(sq),c=C(sq),out=[];const see=(rr,cc,ts)=>{if(on(rr,cc)){const p=b[rr*8+cc];if(p&&p.c===by&&ts.includes(p.t))out.push(p)}};
const d=by==='w'?1:-1;see(r+d,c-1,'P');see(r+d,c+1,'P');for(const[x,y]of KN)see(r+x,c+y,'N');for(const[x,y]of SL.Q)see(r+x,c+y,'K');
for(const[x,y]of SL.Q){let a=r+x,e=c+y;while(on(a,e)){const p=b[a*8+e];if(p){if(p.c===by&&(p.t==='Q'||p.t===(x&&y?'B':'R')))out.push(p);break}a+=x;e+=y}}return out}
const kingAt=(b,c)=>b.findIndex(p=>p&&p.t==='K'&&p.c===c);
const inCheck=(b,c)=>attackers(b,kingAt(b,c),opp(c)).length>0;
function pseudo(S,i){const b=S.b,p=b[i],r=R(i),c=C(i),o=[];const add=(to,x)=>o.push({from:i,to,...x});
if(p.t==='P'){const d=p.c==='w'?-1:1,pr=x=>{if(R(x.to)===0||R(x.to)===7)for(const t of'QRBN')o.push({...x,pro:t});else o.push(x)};
if(!b[i+8*d]){pr({from:i,to:i+8*d});if(r===(p.c==='w'?6:1)&&!b[i+16*d])add(i+16*d,{dbl:1})}
for(const e of[-1,1])if(on(r+d,c+e)){const t=(r+d)*8+c+e,q=b[t];if(q){if(q.c!==p.c)pr({from:i,to:t})}else if(S.ep.includes(t)&&b[t-8*d]?.t==='P'&&b[t-8*d].c!==p.c)add(t,{ep:t-8*d})}}
else if(SL[p.t])for(const[x,y]of SL[p.t]){let a=r+x,e=c+y;while(on(a,e)){const q=b[a*8+e];if(!q||q.c!==p.c)add(a*8+e);if(q)break;a+=x;e+=y}}
else{for(const[x,y]of p.t==='N'?KN:SL.Q)if(on(r+x,c+y)){const q=b[(r+x)*8+c+y];if(!q||q.c!==p.c)add((r+x)*8+c+y)}
if(p.t==='K'){const h=p.c==='w'?60:4,f=s=>!attackers(b,s,opp(p.c)).length,rk=s=>b[s]?.t==='R'&&b[s].c===p.c&&mayMove(S,b[s]);
if(i===h){if(S.cr[p.c+'K']&&rk(h+3)&&!b[h+1]&&!b[h+2]&&f(h)&&f(h+1)&&f(h+2))add(h+2,{cas:[h+3,h+1]});
if(S.cr[p.c+'Q']&&rk(h-4)&&!b[h-1]&&!b[h-2]&&!b[h-3]&&f(h)&&f(h-1)&&f(h-2))add(h-2,{cas:[h-4,h-1]})}}}
return o}
function board(b0,m){const b=b0.slice();if(m.drop){b[m.to]={t:m.drop,c:m.c,id:m.id};return b}
const p=b[m.from];b[m.from]=null;if(m.ep!==undefined)b[m.ep]=null;b[m.to]=m.pro?{t:m.pro,c:p.c,id:p.id,pr:1}:p;if(m.cas){b[m.cas[1]]=b[m.cas[0]];b[m.cas[0]]=null}return b}
function moves(S,from){const o=[];for(let i=0;i<64;i++){if(from!==undefined&&i!==from)continue;const p=S.b[i];if(!p||p.c!==S.turn||!mayMove(S,p))continue;for(const m of pseudo(S,i))if(!inCheck(board(S.b,m),S.turn))o.push(m)}return o}
function drops(S,t){const o=[];if(!S.drops)return o;const w=S.turn==='w';for(const x of t?[t]:new Set(S.cap[S.turn]))for(let r=w?6:0;r<(w?8:2);r++)for(let c=0;c<8;c++){const to=r*8+c;if(S.b[to]||x==='P'&&r===(w?7:0))continue;const m={drop:x,c:S.turn,to};if(!inCheck(board(S.b,m),S.turn))o.push(m)}return o}
// Можно ли сыграть карту: когда ходов нет, выручают только переворот и возврат фигуры, закрывающей шах
function playable(S,k){if(k.k==='rev'){if(S.settings?.reverse==='off')return false;if(S.settings?.reverse==='safe'&&inCheck(S.b,S.turn))return !S.stuck}if(k.k==='wild'&&S.stuck)return paints(S).length>0;return!S.stuck||k.k==='rev'||k.k==='plus'&&drops({...S,drops:Math.min(k.n,S.cap[S.turn].length)}).length>0}
function finish(S){S.phase='over';S.res=inCheck(S.b,S.turn)?{win:owner(S,opp(S.turn)),c:opp(S.turn),why:'mate'}:{why:'stale'}}
// Начало хода: добор до трёх карт и проверка, есть ли чем ответить
function ready(S){S.phase='draw';S.left=S.drops=0;S.moved=[];S.stuck=!moves(S).length;const h=S.hand[owner(S,S.turn)];
if(S.hm){while(h.length<(S.settings?.handSize??HAND)){const k=pop(S);if(!k)break;h.push(k)}if(!h.some(k=>playable(S,k)))finish(S)}}
function endTurn(S){S.turn=opp(S.turn);S.ep=S.epNew;S.epNew=[];const sk=S.skip;S.skip=false;S.quiet++;
if(sk&&!inCheck(S.b,S.turn)){S.turn=opp(S.turn);S.ep=[];S.note='skipped'}
ready(S);if(S.phase!=='over'&&S.quiet>=60){S.phase='over';S.res={why:'quiet'}}}
function play(S,i){if(S.phase!=='draw')return false;const me=owner(S,S.turn),h=S.hand[me];if(S.hm&&(!h[i]||!playable(S,h[i])))return false;
const k=S.card=S.hm?h.splice(i,1)[0]:pop(S);S.disc.push(k);S.note='';S.last=[];S.log.push({c:S.turn,who:me,card:k,mv:[]});if(S.log.length>300)S.log.shift();
if(!playable(S,k)){finish(S);return true}
const ch=inCheck(S.b,S.turn);S.phase='play';
if(k.k==='rev'&&S.settings?.reverse==='safe'&&ch){S.left=1;S.note='safecheck'}else if(k.k==='rev'){S.flip=!S.flip;if(ch)S.note='revcheck';else{S.turn=opp(S.turn);S.ep=[];S.note='rev'}ready(S)}
else if(k.k==='wild'){if(paints(S).length)S.phase='wild';else{S.left=1;S.note='nopaint'}}
else if(k.k==='plus'){S.left=1;S.drops=Math.min(k.n,S.cap[S.turn].length)}
else if(k.k==='skip'){S.left=1;S.skip=true}
else if(k.n)S.left=k.n;else if(ch){S.left=1;S.note='zerocheck'}else{endTurn(S);S.note='zero'}return true}
// Recolouring is a single atomic card action. A pair is tested together: no intermediate board escapes.
function paints(S,mode){const own=[],strong=[],pawns=[];for(let i=0;i<64;i++){const p=S.b[i];if(!p||p.t==='K'||p.t==='P'&&(R(i)===0||R(i)===7))continue;
if(p.c===S.turn)own.push(i);else (p.t==='P'?pawns:strong).push(i)}
const out=[];function add(m,sq){if(mode&&mode!==m)return;const b=S.b.slice();for(const i of sq)b[i]={...b[i],c:opp(b[i].c)};if(!inCheck(b,S.turn))out.push({mode:m,sq})}
if(!mode||mode==='strong')for(const i of strong)add('strong',[i]);
if(!mode||mode==='pawns')for(let a=0;a<pawns.length;a++)for(let b=a+1;b<pawns.length;b++)add('pawns',[pawns[a],pawns[b]]);
if(!mode||mode==='own')for(const i of own)add('own',[i]);return out}
function paint(S,mode,sq){if(S.phase!=='wild'||!['strong','pawns','own'].includes(mode)||!Array.isArray(sq)||sq.length!==(mode==='pawns'?2:1)||!sq.every(i=>Number.isInteger(i)&&i>=0&&i<64)||new Set(sq).size!==sq.length)return false;
if(!paints(S,mode).some(x=>x.sq.length===sq.length&&x.sq.every(i=>sq.includes(i))))return false;
for(const i of sq){const p=S.b[i];S.b[i]={...p,c:opp(p.c)};const rk={0:'bQ',7:'bK',56:'wQ',63:'wK'}[i];if(rk)S.cr[rk]=0}
S.log.at(-1)?.mv.push('Смена стороны: '+sq.map(name).join(', '));S.last=sq.slice();S.ep=[];S.epNew=[];S.quiet=0;endTurn(S);return true}
function choosePaint(S,easy=false){const all=paints(S);if(easy)return all[rnd(all.length)];let high=-Infinity,choice=null;for(const x of all){const b=S.b.slice();for(const i of x.sq)b[i]={...b[i],c:opp(b[i].c)};const v=score(b,S.turn);if(v>high){high=v;choice=x}}return choice}
const RU={P:'',N:'К',B:'С',R:'Л',Q:'Ф',K:'Кр'};
function act(S,m){const me=S.turn,log=S.log[S.log.length-1];S.note='';
if(m.drop){S.cap[me].splice(S.cap[me].indexOf(m.drop),1);m={...m,id:S.id++};S.b=board(S.b,m);for(let j=0;j<(S.settings?.maxPerPiece||1);j++)S.moved.push(m.id);S.drops--;S.quiet=0;log.mv.push('+'+RU[m.drop]+name(m.to));S.last=[m.to]}
else{const p=S.b[m.from],v=S.b[m.ep??m.to];if(v)S.cap[v.c].push(v.pr?'P':v.t);if(v||p.t==='P')S.quiet=0;
log.mv.push(m.cas?(C(m.to)===6?'0-0':'0-0-0'):RU[p.t]+name(m.from)+(v?'×':'–')+name(m.to)+(m.pro?'='+RU[m.pro]:''));
S.moved.push(p.id);if(m.cas)S.moved.push(S.b[m.cas[0]].id);if(p.t==='P')S.epNew=S.epNew.filter(t=>t!==m.from+(p.c==='w'?8:-8));if(m.dbl)S.epNew.push((m.from+m.to)/2);
for(const[s,k]of[[60,'wK'],[60,'wQ'],[4,'bK'],[4,'bQ'],[63,'wK'],[56,'wQ'],[7,'bK'],[0,'bQ']])if(m.from===s||m.to===s)S.cr[k]=0;
S.b=board(S.b,m);S.left--;S.last=[m.from,m.to]}
S.ep=[];
if(inCheck(S.b,opp(me))){log.mv[log.mv.length-1]+='+';endTurn(S);if(S.res?.why==='mate')log.mv[log.mv.length-1]=log.mv[log.mv.length-1].replace(/\+$/,'#');return}
if(S.left&&!moves(S).length)S.left=0;
if(S.drops&&!drops(S).length)S.drops=0;
if(!S.left&&!S.drops)endTurn(S)}
function stop(S){if(S.phase==='play'&&!S.left)endTurn(S)}
// Бот: материал + угрозы + активность, перебор на одно действие вперёд
const V={P:1,N:3,B:3.2,R:5,Q:9,K:0};
function score(b,me){let s=0,risk=0;for(let i=0;i<64;i++){const p=b[i];if(!p)continue;const g=p.c===me?1:-1,r=R(i),c=C(i),adv=p.c==='w'?7-r:r,cen=3.5-Math.max(Math.abs(r-3.5),Math.abs(c-3.5));
s+=g*(V[p.t]+(p.t==='P'?adv*adv*.012+cen*.04:p.t==='K'?-cen*.12:p.t==='N'||p.t==='B'?cen*.12:cen*.02));
if(p.t!=='K'){const at=attackers(b,i,opp(p.c));if(at.length){const df=attackers(b,i,p.c).length,lo=Math.min(...at.map(a=>V[a.t]||10)),loss=df?Math.max(0,V[p.t]-lo):V[p.t];if(g>0)risk=Math.max(risk,loss)+Math.min(risk,loss)*.4;else s+=loss*.12}}}return s-risk*.85}
function best(S){const me=S.turn;let top=-1e9,pick=null;for(const m of[...drops(S),...(S.left?moves(S):[])]){const b=board(S.b,m);let v=score(b,me)+Math.random()*.08;
if(inCheck(b,opp(me))){const T={...S,b,turn:opp(me),moved:[],ep:[]};if(!moves(T).length)v+=1e5;else v+=.35-.25*Math.max(0,S.left-1)}
if(v>top){top=v;pick=m}}return pick}
// Какую карту сыграть: проигрываем ход каждой и сравниваем позиции
function pick(S){if(!S.hm)return 0;const me=owner(S,S.turn);let top=-1e9,at=0;S.hand[me].forEach((k,i)=>{if(!playable(S,k))return;const T=JSON.parse(JSON.stringify(S));play(T,i);
if(k.k!=='rev'){const n=T.log.length;if(T.phase==='wild'){const p=choosePaint(T);if(p)paint(T,p.mode,p.sq)}while(T.phase==='play'&&T.log.length===n){const m=best(T);m?act(T,m):stop(T)}}
const mine=(me===0)===!T.flip?'w':'b';let v=score(T.b,mine)-(k.k==='rev'?1.5:k.k==='num'?k.n*.15:k.k==='wild'?.7:.3);if(T.stuck)v+=inCheck(T.b,T.turn)?(T.turn===mine?-60:60):-3;
if(v>top){top=v;at=i}});return at}
return{start,play,playable,pick,DECKS,upgrade,config,mayMove,paints,paint,choosePaint,act,stop,moves,drops,best,inCheck,kingAt,owner,name,opp,board,pseudo,RU}})();
if(typeof module!=='undefined')module.exports=E;
