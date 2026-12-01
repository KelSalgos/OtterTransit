import assert from 'node:assert/strict';
import {nativeBoard} from '../ojp-board.mjs';
import {routeVisible,boardDateTime} from '../core.mjs';
const base='https://ottertransit-ojp.kellian-duding.workers.dev',origin='https://kelsalgos.github.io';
const get=async(url,headers={})=>fetch(url,{headers,signal:AbortSignal.timeout(20000)});
async function transport(id,at){const u=new URL('https://transport.opendata.ch/v1/stationboard');u.search=new URLSearchParams({id,limit:'40',showCancelled:'1',...(at?{datetime:boardDateTime(at)}:{})});const r=await get(u);assert.ok(r.ok);return (await r.json()).stationboard;}
let failures=0;
for(const [id,name] of [['8591818','Lausanne Flon'],['8587255','Tilleul/Cathédrale'],['8504100','Fribourg trains'],['8591299','Zürich Paradeplatz']]){
 try{
  const now=Date.now();console.log('=== '+name+' ===');
  const r=await get(base+'/board?station='+id,{Origin:origin});console.log('HTTP',r.status);assert.equal(r.status,200);
  const feed=await r.json();assert.equal(feed.native,true,'Cloudflare native version not deployed');
  console.log('OJP modes:',JSON.stringify(Object.fromEntries([...new Set(feed.rows.map(x=>x.mode))].map(m=>[m,feed.rows.filter(x=>x.mode===m).length]))));
  const [a,b]=await Promise.all([transport(id),transport(id,now-1800000)]);
  const direct=nativeBoard(feed,[],[],'all',now),hybrid=nativeBoard({...feed,native:false},a,b,'all',now),main=nativeBoard(feed,a,b,'all',now);
  const show=rs=>routeVisible(rs.rows,[],now);
  const count=rs=>show(rs).filter(x=>x.live).length+'/'+show(rs).length;
  console.log('hybrid:',count(hybrid),'native independent:',count(direct),'native enriched:',count(main),'exact matches:',main.matched);
  assert.ok(main.native&&direct.native&&show(direct).length,'no independent rows');
  if(id==='8591818'){
   for(const line of ['m1','m2']){
    const d=show(main).filter(x=>x.line.toLowerCase()===line),h=show(hybrid).filter(x=>x.line.toLowerCase()===line);
    console.log(line,'before:',h.filter(x=>x.live).length+'/'+h.length,'after:',d.filter(x=>x.live).length+'/'+d.length);
    for(const x of d.slice(0,8))console.log(x.line,x.to,new Date(x.planned).toISOString(),x.delay,x.source);
   }
  }
 }catch(e){failures++;console.log('FAIL',name,e.message);}
}
process.exitCode=failures?1:0;
