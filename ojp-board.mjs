import {timestamp,normalize} from './core.mjs';
import {isOjpStation} from './ojp-config.mjs';
export function stationKey(value){
 const s=String(value??'');
 const sloid=s.match(/^ch:1:sloid:(\d+)(?::|$)/);
 if(sloid)return String(Number(sloid[1]));
 return /^85\d{5}$/.test(s)?String(Number(s.slice(2))):null;
}
function lineKey(value){return String(value??'').toUpperCase().replace(/\s+/g,'').replace(/^(?:IR|RE|IC|S)(?=\d+$)/,'');}
function key(line,dest,time){return line&&dest&&time!==null?JSON.stringify([line,dest,Math.floor(time/60000)]):null;}
function transportKey(j){
 const end=j.passList?.at(-1);
 return key(lineKey(j.number??j.name),stationKey(end?.station?.id??end?.location?.id),normalize(j).planned);
}
function ojpKey(r){return key(lineKey(r.line),stationKey(r.destinationRef),timestamp(r.planned));}
function unique(rows,fn){
 const m=new Map();for(const row of rows){const k=fn(row);if(k!==null)m.set(k,m.has(k)?null:row);}return m;
}
// Use a fresh OJP prediction only when the timetable identity is unambiguous.
// Keep the original Transport API labels, operators, trip IDs and favorite keys.
export function overlayOjp(current,previous,ojp){
 const uniqueTransport=unique([...new Map([...previous,...current].map(j=>[JSON.stringify([j.trip?.id,j.trip?.date,j.number,j.to,normalize(j).planned]),j])).values()],transportKey);
 const uniqueOjp=unique(ojp,ojpKey);
 let matched=0;
 const apply=j=>{
  const k=transportKey(j),o=uniqueOjp.get(k);
  if(!uniqueTransport.get(k)||!o||(!o.cancelled&&timestamp(o.estimated)===null))return j;
  matched++;
  const stop=j.stop??{},p=stop.prognosis??{};
  return {...j,cancelled:o.cancelled||j.cancelled===true,stop:{...stop,delay:timestamp(o.estimated)!==null?null:stop.delay,platform:o.plannedQuay||stop.platform,prognosis:{...p,departure:o.estimated||p.departure,platform:o.estimatedQuay||p.platform}}};
 };
 const a=current.map(apply),b=previous.map(apply);
 return {current:a,previous:b,matched};
}
export async function fetchOjpBoard(base,station,signal){
 if(!base||!isOjpStation(station))return null;
 const url=new URL('/board',base);
 if(url.protocol!=='https:')throw Error('Invalid proxy URL');
 url.searchParams.set('station',station);
 const ctrl=new AbortController(),abort=()=>ctrl.abort();
 if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(abort,10000);
 try{
 const r=await fetch(url,{signal:ctrl.signal,cache:'no-store'});
 if(!r.ok)throw Error('OJP proxy unavailable');
 const d=await r.json();
 if(d.version!==1||!Array.isArray(d.rows)||!Number.isFinite(d.observedAt)||Date.now()-d.observedAt>90000||d.observedAt>Date.now()+10000)throw Error('Invalid OJP feed');
 return d;
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
