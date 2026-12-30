'use strict';
// Same engine and strength choices as the local bot; this module chooses exactly one action.
const E=require('./public/engine');
module.exports=function choose(S){
 const easy=S.settings.difficulty==='easy',rand=a=>a[Math.floor(Math.random()*a.length)];
 if(S.phase==='draw'){
 const i=easy&&S.hm?rand(S.hand[1].map((k,i)=>E.playable(S,k)?i:-1).filter(i=>i>=0)):E.pick(S);
 return {t:'play',i}
 }
 if(S.phase==='wild'){const v=E.choosePaint(S,easy);return v?{t:'wild',mode:v.mode,sq:v.sq}:null}
 if(S.phase!=='play')return null;
 const mv=easy?rand([...E.drops(S),...(S.left?E.moves(S):[])]):E.best(S);
 if(!mv)return{t:'stop'};
 return mv.drop?{t:'drop',p:mv.drop,to:mv.to}:{t:'move',from:mv.from,to:mv.to,pro:mv.pro};
}
