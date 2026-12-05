// Five-minute logical blocks. Read only one short inference window at a time.
export const BLOCK_SECONDS=300;
export function makePlan(duration,step,overlap,legacy=false){
 if(!Number.isFinite(duration)||duration<=0||!Number.isFinite(step)||step<=0||!Number.isFinite(overlap)||overlap<0||step+overlap>30)throw Error('Paramètres de découpage invalides.');
 const count=Math.ceil(duration/BLOCK_SECONDS),segments=[],blocks=Array.from({length:count},(_,i)=>({index:i,start:i*BLOCK_SECONDS,end:Math.min(duration,(i+1)*BLOCK_SECONDS),first:0,last:0}));
 if(legacy){for(let start=0;start<duration;start+=step){const block=Math.floor(start/BLOCK_SECONDS);segments.push({start,coreEnd:Math.min(duration,start+step),end:Math.min(duration,start+step+overlap),block});}}
 else for(const b of blocks){for(let start=b.start;start<b.end;start+=step){const coreEnd=Math.min(b.end,start+step);segments.push({start,coreEnd,end:Math.min(duration,coreEnd+overlap),block:b.index});}}
 let cursor=0;for(const b of blocks){b.first=cursor;while(cursor<segments.length&&segments[cursor].block===b.index)cursor++;b.last=cursor;}
 return {segments,blocks,duration};
}
export function planProgress(plan,next){
 const n=Math.max(0,Math.min(plan.segments.length,Number.isFinite(next)?Math.floor(next):0));
 const seconds=n?plan.segments[n-1].coreEnd:0;
 return {seconds,percent:Math.min(100,Math.floor(seconds/plan.duration*100)),done:plan.blocks.filter(b=>b.last<=n).length,active:n<plan.segments.length?plan.segments[n].block:-1};
}
