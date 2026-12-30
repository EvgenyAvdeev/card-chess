/* Shared scoring rules. A draw counts as a played game; same-screen games have no personal winner. */
(function(root,factory){const v=factory();if(typeof module!=='undefined'&&module.exports)module.exports=v;else root.CCStats=v})(globalThis,()=>{
 function summary(records){
  const totals={win:0,loss:0,draw:0}, series={};
  for(const x of records)if(x.mode!=='two'&&Object.hasOwn(totals,x.result))totals[x.result]++;
  for(const mode of ['bot','net']){
   const rows=records.filter(x=>x.mode===mode&&Object.hasOwn(totals,x.result)).sort((a,b)=>a.at-b.at||String(a.id).localeCompare(String(b.id)));
   let wins=0,last=null,pct=null;const points=[],step=Math.max(1,Math.ceil(rows.length/80));
   rows.forEach((x,i)=>{wins+=Number(x.result==='win');last=pct;pct=100*wins/(i+1);if(i===0||i===rows.length-1||i%step===0)points.push([i+1,pct])});
   series[mode]={n:rows.length,wins,pct,change:last===null?null:pct-last,points}
  }
  return{count:records.length,totals,series}
 }
 return{summary}
});
