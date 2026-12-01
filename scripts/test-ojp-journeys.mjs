import assert from 'node:assert/strict';
import {normalizeConnection} from '../journey-core.mjs';
const base='https://ottertransit-ojp.kellian-duding.workers.dev',origin='https://kelsalgos.github.io';
async function get(path,params){const u=new URL(path,base);u.search=new URLSearchParams(params);const r=await fetch(u,{headers:{Origin:origin},signal:AbortSignal.timeout(25000)});console.log(path,'HTTP',r.status);if(!r.ok){console.log('error',await r.text());throw Error('HTTP '+r.status);}assert.equal(r.headers.get('access-control-allow-origin'),origin);return r.json();}
let errors=0;
for(const [q,id] of [['Fribourg','8504100'],['Lausanne','8501120']]){
 try{const d=await get('/locations',{q});assert.ok(d.stations?.length);console.log(q,d.stations.map(s=>s.id+' '+s.name).join(' | '));assert.ok(d.stations.some(s=>s.id===id));}catch(e){console.log('FAIL',q,e.message);errors++;}
}
const future=new Date(Date.now()+3600000).toISOString();
for(const [name,params] of [
 ['Fribourg to Bern',{from:'8504100',to:'8507000',when:'now',mode:'train'}],
 ['Fribourg local',{from:'8587255',to:'8592374',when:'now',mode:'bus'}],
 ['Arrival Lausanne',{from:'8504100',to:'8501120',when:'arrival',at:future,mode:'all'}]
]){
 try{const d=await get('/journeys',params);assert.ok(d.connections?.length);const c=d.connections.map(normalizeConnection);assert.ok(c.every(x=>x.from.planned!=null&&x.to.planned!=null&&x.sections.length));console.log(name,'trips',c.length,'with live',c.filter(x=>x.sections.some(s=>s.from.live||s.to.live)).length);for(const x of c.slice(0,3))console.log(x.from.name,'->',x.to.name,x.duration,'min',x.sections.map(s=>s.line||s.type).join(' / '));}catch(e){console.log('FAIL',name,e.message);errors++;}
}
process.exitCode=errors?1:0;
