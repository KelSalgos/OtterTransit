import {timestamp,normalize,mergeBoards,routeVisible,BOARD_LOOKBACK_MINUTES} from './core.mjs';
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

// The native timetable is authoritative. Legacy data supplies compatible labels,
// operator names and a prediction only if the exact course has no OJP forecast.
function legacyDestination(j){const end=j.passList?.at(-1);return stationKey(end?.station?.id??end?.location?.id);}
function routeId(line,dest){return dest&&line?JSON.stringify([lineKey(line),dest]):null;}
function modeOf(r){
 const mode=String(r.mode??'').toLowerCase();
 if(mode==='rail'&&/metro|underground/i.test(r.railSubmode??''))return 'metro';
 return ({rail:'train',bus:'bus',coach:'bus',trolleybus:'bus',tram:'tram',metro:'metro',underground:'metro',water:'ship',funicular:'funicular',cableway:'cableway',air:'air'})[mode]||mode;
}
function legacyMode(j){
 const cat=String(j.category??'').toLowerCase();
 if(/^(bus|b|nfb|nfo|postauto|coach)$/.test(cat))return 'bus';
 if(/^(tram|t|nft)$/.test(cat))return 'tram';
 if(/^(m|metro|u)$/.test(cat)||/^m\d+$/i.test(j.number??''))return 'metro';
 if(/^(s|sn|re|ir|ic|ice|ec|r|rex|ter|tgv|train|rail|pe|ext)$/.test(cat))return 'train';
 return '';
}
function sameMode(a,b){return !a||!b||a===b;}
function labelSignature(j){return JSON.stringify([String(j.number??j.name??'?'),j.to??'',j.operator??'']);}
export function nativeBoard(feed,current=[],previous=[],mode='all',now=Date.now()){
 const fallback=()=>({rows:mergeBoards(current,previous,now),native:false,matched:0,backfill:previous.length>0});
 if(!feed||!Array.isArray(feed.rows))return fallback();
 if(!feed.native){
  const o=overlayOjp(current,previous,feed.rows);
  return {rows:mergeBoards(o.current,o.previous,now),native:false,matched:o.matched,backfill:!!feed.backfill||previous.length>0};
 }
 const legacy=[...new Map([...previous,...current].map(j=>[JSON.stringify([j.trip?.id,j.trip?.date,j.number,j.to,normalize(j).planned]),j])).values()];
 const byRoute=new Map(),byExact=new Map();
 for(const j of legacy){
  const k=routeId(j.number??j.name,legacyDestination(j)),e=transportKey(j);
  if(k){if(!byRoute.has(k))byRoute.set(k,[]);byRoute.get(k).push(j);}
  if(e){if(!byExact.has(e))byExact.set(e,[]);byExact.get(e).push(j);}
 }
 const result=[],represented=new Set();
 const eligible=feed.rows.filter(r=>r&&typeof r.line==='string'&&timestamp(r.planned)!==null);
 let matched=0,latest=-Infinity,unknownMode=0;
 for(const r of eligible){
  const exact= (byExact.get(ojpKey(r))??[]).filter(j=>sameMode(modeOf(r),legacyMode(j)));
  const template=exact.length===1?exact[0]:null;
  const route=(byRoute.get(routeId(r.line,stationKey(r.destinationRef)))??[]).filter(j=>sameMode(modeOf(r),legacyMode(j)));
  const labels=new Map(route.map(j=>[labelSignature(j),j]));
  const label=template||(labels.size===1?[...labels.values()][0]:null);
  const actualMode=modeOf(r)||legacyMode(label??{});
  if(mode!=='all'&&!actualMode){unknownMode++;continue;}
  if(mode!=='all'&&actualMode!==mode)continue;
  const planned=timestamp(r.planned);
  latest=Math.max(latest,planned);
  if(r.noBoarding&&!r.cancelled){if(template)represented.add(template);continue;}
  const estimate=timestamp(r.estimated)!==null?r.estimated:template?.stop?.prognosis?.departure??null;
  const row=normalize({number:label?.number??r.line,to:label?.to||r.destination||'Destination inconnue',operator:label?.operator||r.operator||'',cancelled:!!r.cancelled,stop:{departure:r.planned,delay:estimate===null&&!r.cancelled?(template?.stop?.delay??null):null,platform:r.plannedQuay||template?.stop?.platform,prognosis:{departure:estimate,platform:r.estimatedQuay||template?.stop?.prognosis?.platform}}});
  if(template){matched++;represented.add(template);}
  // Do not show theoretical past departures, or backfill older than 30 min.
  if(row.planned<Math.floor(now/60000)*60000){
   if(row.planned<Math.floor(now/60000)*60000-BOARD_LOOKBACK_MINUTES*60000||row.cancelled||!row.live||row.effective<=row.planned||Math.floor(row.effective/60000)<Math.floor(now/60000))continue;
  }
  row.source='OJP';
  result.push(row);
 }
 // A missing mode or old proxy must never blank an otherwise working filtered board.
 if(!Number.isFinite(latest)){
  const fb=fallback();return {...fb,native:false,matched:0};
 }
 // Supplement the uncovered tail at dense hubs, or missing historical data. Never
 // add ambiguous duplicates inside the native coverage interval.
 const legacyRows=mergeBoards(current,previous,now);
 for(const row of legacyRows){
  const past=row.planned<Math.floor(now/60000)*60000;
  if(row.planned>latest||(!feed.backfill&&past)){
   const duplicate=result.some(x=>x.line===row.line&&x.to===row.to&&x.planned===row.planned);
   if(!duplicate)result.push({...row,source:'Transport API'});
  }
 }
 return {rows:result,native:true,matched,unknownMode,backfill:!!feed.backfill||previous.length>0};
}
