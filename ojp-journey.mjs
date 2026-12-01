import {OJP_PROXY_URL,isOjpStation} from './ojp-config.mjs';
import {swissDateTime,normalizeConnection} from './journey-core.mjs';
export function swissIso(date,time){
 if(!/^\d{4}-\d\d-\d\d$/.test(date)||!/^\d\d:\d\d$/.test(time))return null;
 const base=Date.parse(date+'T'+time+':00Z');
 if(!Number.isFinite(base))return null;
 // Swiss offsets are +1/+2 hours; reject nonexistent spring-forward times.
 for(const offset of [2,1]){
  const d=new Date(base-offset*3600000),p=swissDateTime(d);
  if(p.date===date&&p.time===time)return d.toISOString();
 }
 return null;
}
async function proxy(path,params,signal){
 if(!OJP_PROXY_URL)throw Error('disabled');
 const url=new URL(path,OJP_PROXY_URL);url.search=new URLSearchParams(params);
 const ctrl=new AbortController(),abort=()=>ctrl.abort();
 if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
 const t=setTimeout(abort,11000);
 try{const r=await fetch(url,{signal:ctrl.signal,cache:'no-store'});if(!r.ok)throw Error('proxy HTTP '+r.status);const d=await r.json();if(d.version!==1)throw Error('format');return d;}finally{clearTimeout(t);signal?.removeEventListener('abort',abort);}
}
export async function searchOjp(q,signal){
 const d=await proxy('/locations',{q},signal);
 if(!Array.isArray(d.stations))throw Error('format');
 return d.stations.filter(s=>isOjpStation(s.id)&&typeof s.name==='string');
}
export async function journeyOjp(q,signal){
 if(!isOjpStation(q.from.id)||!isOjpStation(q.to.id))throw Error('unsupported station');
 const params={from:q.from.id,to:q.to.id,when:q.when,mode:q.mode};
 if(q.when!=='now'){const at=swissIso(q.date,q.time);if(!at)throw Error('invalid Swiss time');params.at=at;}
 const d=await proxy('/journeys',params,signal);
 if(!Array.isArray(d.connections))throw Error('format');
 return d.connections.map(normalizeConnection);
}
// A requested margin is a minimum scheduled transfer interval. Actual delays
// still remain visible (including a missed or threatened connection).
export function filterMargin(connections,margin){
 const min=Number(margin)||0;if(!min)return connections;
 return connections.filter(c=>{let previous=null;for(const s of c.sections){if(s.type!=='ride')continue;if(previous){if(previous.to.planned==null||s.from.planned==null||(s.from.planned-previous.to.planned)/60000<min)return false;}previous=s;}return true;});
}
