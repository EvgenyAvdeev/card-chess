const {test}=require('node:test'),a=require('node:assert/strict'),{summary}=require('../public/match-stats');
test('rate by distinct mode; changes in percentage points and draws in denominator',()=>{
 const rows=[['bot','win',1],['net','loss',2],['two','local',4],['bot','draw',3],['net','win',5]].map(([mode,result,at])=>({id:String(at),mode,result,at}));
 const x=summary(rows.reverse());a.deepEqual(x.series.bot.points,[[1,100],[2,50]]);a.equal(x.series.bot.change,-50);a.equal(x.series.net.change,50);a.equal(x.count,5);a.equal(x.totals.win,2);a.equal(summary([]).series.bot.pct,null)
});
