import assert from 'node:assert/strict';
import {overlayOjp} from '../ojp-board.mjs';
import {boardDateTime,mergeBoards,routeVisible,normalize} from '../core.mjs';
const base='https://ottertransit-ojp.kellian-duding.workers.dev';
const origin='https://kelsalgos.github.io';
const stops=[['8587255','Tilleul/Cathédrale'],['8592374','Place Gare'],['8504100','Fribourg trains']];
const request=(station,orig=origin)=>fetch(base+'/board?station='+station,{headers:{Origin:orig},signal:AbortSignal.timeout(25000)});
const clock=new Intl.DateTimeFormat('fr-CH',{timeZone:'Europe/Zurich',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
async function transport(station,at){
 const url=new URL('https://transport.opendata.ch/v1/stationboard');
 url.search=new URLSearchParams({id:station,limit:'40',showCancelled:'1',...(at?{datetime:boardDateTime(at)}:{})});
 const r=await fetch(url,{signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('Transport HTTP '+r.status);
 const d=await r.json();assert.ok(Array.isArray(d.stationboard));return d.stationboard;
}
let errors=0;
try{
 const a=await request(stops[0][0],'https://example.org');assert.equal(a.status,403);
 const b=await request('0000000');assert.equal(b.status,400);
 console.log('Origin and station guards OK');
}catch(e){console.log('GUARD FAIL',e.message);errors++;}
for(const [station,name] of stops){
 try{
  const now=Date.now();
  console.log('\n=== '+name+' '+clock.format(now)+' ===');
  const r=await request(station);
  console.log('Worker HTTP',r.status,'CORS',r.headers.get('access-control-allow-origin'));
  if(!r.ok){const d=await r.json().catch(()=>null);const code=d?.error;console.log('Worker diagnostic:',typeof code==='string'&&/^(upstream_http_\d{3}|upstream_xml_invalid|upstream_request_failed|not configured|quota guard|OJP unavailable)$/.test(code)?code:'no classified error');}
  assert.equal(r.status,200);assert.equal(r.headers.get('access-control-allow-origin'),origin);
  const data=await r.json();
  assert.equal(data.version,1);assert.ok(Array.isArray(data.rows)&&data.rows.length>0);
  assert.ok(Math.abs(Date.now()-data.observedAt)<90000);
  console.log('OJP rows:',data.rows.length,'backfill:',data.backfill,'destination refs:',data.rows.filter(x=>x.destinationRef).length);
  assert.equal(data.backfill,true);
  const cached=await request(station);
  assert.equal(cached.status,200);
  const copy=await cached.json();
  assert.equal(copy.observedAt,data.observedAt);
  console.log('Cache reuse OK');
  const [a,b]=await Promise.all([transport(station),transport(station,now-30*60000)]);
  const o=overlayOjp(a,b,data.rows);
  const before=routeVisible(mergeBoards(a,b,now),[],now);
  const after=routeVisible(mergeBoards(o.current,o.previous,now),[],now);
  console.log('Overlay matches (includes overlapping queries):',o.matched,'visible predictions before:',before.filter(x=>x.live).length+'/'+before.length,'after:',after.filter(x=>x.live).length+'/'+after.length);
  console.log('Previously scheduled still visible:',after.filter(x=>x.planned<Math.floor(now/60000)*60000).length);
  console.log('Transport destination refs:',a.filter(x=>x.passList?.at(-1)?.station?.id||x.passList?.at(-1)?.location?.id).length);
  for(const x of after.slice(0,30))console.log([x.line,x.to,clock.format(x.planned),clock.format(x.effective),x.live?x.delay:'unknown',x.cancelled?'cancelled':''].join(' | '));
  if(!o.matched){console.log('NO MATCH: sample OJP IDs',JSON.stringify(data.rows.slice(0,4).map(x=>[x.line,x.destination,x.destinationRef,x.planned])));console.log('Sample Transport IDs',JSON.stringify(a.slice(0,4).map(x=>[x.number,x.to,x.passList?.at(-1)?.station?.id,x.stop?.departure])));errors++;}
 }catch(e){console.log('FAIL',e.message);errors++;}
}
process.exitCode=errors?1:0;
