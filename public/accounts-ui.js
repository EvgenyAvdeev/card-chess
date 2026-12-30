'use strict';
window.CCAccount=(()=>{
 const $=id=>document.getElementById(id),KEY='card-chess-profile-v2',make=(tag,txt,cls)=>{let e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e};
 let user=null,api={},kind='login',offset=0,epoch=0,history=[],pending=false,offer=false;
 const read=()=>{try{const x=JSON.parse(localStorage.getItem(KEY)||'{}');return x&&typeof x==='object'&&!Array.isArray(x)?x:{}}catch{return{}}};
 const localRows=()=>Object.entries(read()).filter(([id,x])=>x&&Number.isFinite(x.at)&&['bot','net','two'].includes(x.mode)&&(x.mode==='two'?x.result==='local':['win','loss','draw'].includes(x.result))).map(([id,x])=>({...x,id,source:'local'})).sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id));
 const msg=t=>{$('accountStatus').textContent=t};
 async function request(p,b){const r=await fetch('/api/'+p,{method:b===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(10000),...(b===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(b)})});let data;try{data=await r.json()}catch{throw Error('Сервер аккаунтов недоступен.')}if(!r.ok)throw Object.assign(Error(data.error||'Не удалось выполнить запрос.'),{status:r.status});return data}
 async function boot(){try{user=(await request('me')).user}catch{}}
 function controls(){
  const local=user?localRows().length:0;
  $('accountLabel').textContent=user?'Аккаунт · '+user.login:'Гостевой профиль';
  $('accountHint').textContent=user?'Результаты доступны на других устройствах после входа.':'Играйте без регистрации или войдите для синхронизации.';
  $('showRegister').hidden=$('showLogin').hidden=!!user||!$('authForm').hidden;$('logoutAccount').hidden=!user;
  $('showImport').hidden=!user||!local||offer;$('transferBox').hidden=!user||!local||!offer;
  $('transferHint').textContent='Локальных партий: '+local+'. После подтверждения они появятся в личной истории с пометкой «С устройства».';
  $('statsHint').textContent=user?'Личная статистика аккаунта. Ничья входит в число сыгранных партий.':'Только на этом устройстве. Ничья входит в число сыгранных партий.';
 }
 function form(k){kind=k;$('authForm').hidden=!k;$('authPass').value='';$('authPass').autocomplete=k==='register'?'new-password':'current-password';$('authSubmit').textContent=k==='register'?'Зарегистрироваться':'Войти';$('authHint').textContent=k==='register'?'Логин: 3–30 латинских букв, цифр или _. Пароль: от 10 символов.':'';msg('');controls();if(k)$('authLogin').focus({preventScroll:true})}
 function localResult(id,x){const cache=read();if(Object.hasOwn(cache,id))return;cache[id]=x;try{localStorage.setItem(KEY,JSON.stringify(cache))}catch{msg('Память устройства заполнена: партия не сохранена.')}}
 const pct=v=>v==null?'—':new Intl.NumberFormat('ru',{maximumFractionDigits:1}).format(v)+'%';
 function rate(label,z){
  const card=make('div',null,'rate-card');card.append(make('h3',label),make('strong',pct(z.pct)));
  card.append(make('small',z.n?'Побед: '+z.wins+' из '+z.n:'Пока нет партий.'));
  if(z.change!=null){const v=Math.round(z.change*10)/10;card.append(make('small',(v>0?'+':'')+String(v).replace('.',',')+' п. п. после последней партии'))}
  if(z.n>1){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),poly=document.createElementNS(ns,'polyline');
   svg.setAttribute('viewBox','0 0 160 42');svg.setAttribute('role','img');svg.setAttribute('aria-label','Доля побед по партиям: от '+pct(z.points[0][1])+' до '+pct(z.pct));
   poly.setAttribute('points',z.points.map(([i,p])=>(3+154*(i-1)/(z.n-1))+','+(39-.36*p)).join(' '));poly.setAttribute('stroke','currentColor');poly.setAttribute('stroke-width','2.5');poly.setAttribute('fill','none');svg.append(poly);card.append(svg)}
  return card
 }
 const duration=d=>{if(d==null)return'Длительность неизвестна';let sec=Math.floor(d/1000);return sec<60?sec+' сек':Math.floor(sec/60)+' мин '+String(sec%60).padStart(2,'0')+' сек'};
 function draw(st){
  $('profileStats').replaceChildren(...[['Завершено',st.count],['Победы',st.totals.win],['Поражения',st.totals.loss],['Ничьи',st.totals.draw]].map(([l,n])=>{let e=make('div');e.append(make('b',n),make('span',l));return e}));
  $('rates').replaceChildren(rate('Против ботов',st.series.bot),rate('Против игроков',st.series.net));
  const els=history.map(x=>{let e=make('li'),n=x.mode==='bot'?'Бот · '+({normal:'Обычный',easy:'Лёгкий'}[x.difficulty]||'уровень неизвестен'):x.mode==='net'?(x.opponent||'Игрок · имя неизвестно'):'Вдвоём на экране';
   const date=new Date(x.at).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'});
   e.append(make('span',n),make('b',({win:'Победа',loss:'Поражение',draw:'Ничья',local:'Завершена'})[x.result]),make('small',date+' · '+duration(x.duration)+(x.source==='import'?' · С устройства':'')));return e
  });$('profileHistory').replaceChildren(...(els.length?els:[make('li','Завершите первую игру, чтобы увидеть статистику.')]));$('moreMatches').hidden=!st.more;
 }
 async function refresh(more=false){
  const seq=++epoch,uid=user?.id;controls();if(!more){offset=0;history=[]}else offset=history.length;
  if(!user){const rows=localRows();history=rows.slice(0,offset+50);draw({...CCStats.summary(rows),more:history.length<rows.length});return}
  try{const x=await request('stats?offset='+offset);if(seq!==epoch||uid!==user?.id)return;history=more?history.concat(x.history):x.history;draw(x)}catch(e){if(seq!==epoch)return;if(e.status===401){user=null;offer=false;api.changed?.();await refresh()}msg(e.message)}
 }
 async function guarded(fn){if(pending)return;pending=true;for(const x of ['authSubmit','logoutAccount','transferYes','transferNo','authCancel'])$(x).disabled=true;
  try{await fn()}catch(e){msg(e.message||'Нет связи с сервером.')}finally{pending=false;for(const x of ['authSubmit','logoutAccount','transferYes','transferNo','authCancel'])$(x).disabled=false}}
 function init(callbacks){api=callbacks;
  $('showLogin').onclick=()=>form('login');$('showRegister').onclick=()=>form('register');$('authCancel').onclick=()=>form(null);
  $('authForm').onsubmit=e=>{e.preventDefault();guarded(async()=>{const k=kind,x=await request(k,{login:$('authLogin').value,password:$('authPass').value,nick:api.nick()});user=x.user;offer=k==='register'&&localRows().length>0;form(null);$('authLogin').value='';api.changed?.();$('profileNick').value=user.nick;await refresh();msg(k==='register'?'Аккаунт создан.':'Вы вошли.')})};
  $('logoutAccount').onclick=()=>guarded(async()=>{await request('logout',{});user=null;offer=false;form(null);api.changed?.();$('profileNick').value=api.nick();await refresh();msg('Вы вышли. Можно продолжать как гость.')});
  $('showImport').onclick=()=>{offer=true;controls()};$('transferNo').onclick=()=>{offer=false;controls();msg('Партии остались на устройстве.')};
  $('transferYes').onclick=()=>guarded(async()=>{const rows=localRows();for(let i=0;i<rows.length;i+=100){const part=rows.slice(i,i+100);await request('import',{consent:true,rows:part});const cache=read();for(const x of part)delete cache[x.id];localStorage.setItem(KEY,JSON.stringify(cache))}offer=false;await refresh();msg('Гостевая история перенесена.')});
  $('moreMatches').onclick=()=>refresh(true);controls()
 }
 async function setNick(nick){const x=await request('nick',{nick});user=x.user;return user.nick}
 return {boot,init,refresh,localResult,setNick,get user(){return user}}
})();
