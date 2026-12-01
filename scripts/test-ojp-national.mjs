import assert from 'node:assert/strict';
import {overlayOjp} from '../ojp-board.mjs';
import {boardDateTime,mergeBoards,routeVisible} from '../core.mjs';
const base='https://ottertransit-ojp.kellian-duding.workers.dev';
const origin='https://kelsalgos.github.io';
const names=['Fribourg, Tilleul/Cathédrale','Bulle','Lausanne, Flon','Genève, Bel-Air','Bern, Bahnhof','Zürich, Paradeplatz','Lugano, Stazione'];
const get=async(url,headers={})=>fetch(url,{headers,signal:AbortSignal.timeout(20000)});
const location=async(name)=>{
 const u=new URL('https://transport.opendata.ch/v1/locations');u.search=new URLSearchParams({query:name,type:'station'});
 const r=await get(u);assert.ok(r.ok);const data=await r.json();
 const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[,\s]+/g,' ').trim();
 const hit=data.stations?.find(s=>normalize(s.name)===normalize(name)&&/^85\d{5}$/.test(String(s.id)));
 if(!hit)throw Error('exact station not found: '+JSON.stringify(data.stations?.slice(0,4).map(s=>[s.id,s.name])));
 return hit;
};
async function transport(id,at){
 const u=new URL('https://transport.opendata.ch/v1/stationboard');
 u.search=new URLSearchParams({id,limit:'40',showCancelled:'1',...(at?{datetime:boardDateTime(at)}:{})});
 const r=await get(u);assert.ok(r.ok);const d=await r.json();assert.ok(Array.isArray(d.stationboard));return d.stationboard;
}
let failures=0;
for(const name of names){
 try{
  const s=await location(name),id=String(s.id),now=Date.now();
  console.log('=== '+s.name+' '+id+' ===');
  const r=await get(base+'/board?station='+encodeURIComponent(id),{Origin:origin});
  console.log('HTTP',r.status);
  if(!r.ok){const d=await r.json().catch(()=>({}));console.log('Proxy error:',d.error);throw Error('HTTP '+r.status);}
  assert.equal(r.headers.get('access-control-allow-origin'),origin);
  const d=await r.json();assert.equal(d.version,1);assert.ok(d.rows.length);assert.ok(d.backfill);
  const [a,b]=await Promise.all([transport(id),transport(id,now-1800000)]);
  const o=overlayOjp(a,b,d.rows),before=routeVisible(mergeBoards(a,b,now),[],now),after=routeVisible(mergeBoards(o.current,o.previous,now),[],now);
  console.log('OJP rows:',d.rows.length,'match applications:',o.matched,'before:',before.filter(x=>x.live).length+'/'+before.length,'after:',after.filter(x=>x.live).length+'/'+after.length,'recovered:',after.filter(x=>x.planned<Math.floor(now/60000)*60000).length);
  assert.ok(o.matched>0,'no unambiguous matches');
 }catch(e){failures++;console.log('FAIL',name,e.message);}
}
process.exitCode=failures?1:0;
