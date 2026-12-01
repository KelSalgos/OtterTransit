import {XMLParser,XMLValidator} from 'fast-xml-parser';
import {swissStationId} from './station-id.mjs';
const parser=new XMLParser({removeNSPrefix:true,parseTagValue:false,trimValues:true,ignoreAttributes:true});
const list=x=>x==null?[]:Array.isArray(x)?x:[x];
const text=x=>typeof x==='string'?x:typeof x?.Text==='string'?x.Text:null;
const escape=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))?new Date(x).toISOString():null;
const stamp=x=>new Date(x).toISOString().replace(/\.\d{3}Z$/,'Z');
const envelope=(name,body,now)=>'<OJP xmlns="http://www.vdv.de/ojp" xmlns:siri="http://www.siri.org.uk/siri" version="2.0"><OJPRequest><siri:ServiceRequest><siri:ServiceRequestContext><siri:Language>fr</siri:Language></siri:ServiceRequestContext><siri:RequestTimestamp>'+stamp(now)+'</siri:RequestTimestamp><siri:RequestorRef>OtterTransit</siri:RequestorRef><'+name+'><siri:RequestTimestamp>'+stamp(now)+'</siri:RequestTimestamp>'+body+'</'+name+'></siri:ServiceRequest></OJPRequest></OJP>';
export function validateExtra(path,params,now=Date.now()){
 const keys=[...params.keys()];
 if(new Set(keys).size!==keys.length)return null;
 if(path==='/locations'){
  if(keys.some(k=>k!=='q'))return null;
  const q=(params.get('q')||'').trim().replace(/\s+/g,' ');
  if(q.length<2||q.length>120||/[\x00-\x1f\x7f]/.test(q))return null;
  return {kind:'locations',q};
 }
 if(path!=='/journeys'||keys.some(k=>!['from','to','when','at','mode'].includes(k)))return null;
 const from=swissStationId(params.get('from')),to=swissStationId(params.get('to'));
 const when=params.get('when')||'now',mode=params.get('mode')||'all',at=params.get('at');
 if(!from||!to||from===to||!['now','departure','arrival'].includes(when)||!['all','bus','train','tram'].includes(mode))return null;
 if(when==='now'&&at!==null)return null;
 if(when!=='now'&&(!at||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(at)||!iso(at)||Date.parse(at)<now-86400000||Date.parse(at)>now+366*86400000))return null;
 return {kind:'journeys',from,to,when,mode,at:when==='now'?null:iso(at)};
}
export function extraRequest(q,now){
 if(q.kind==='locations')return envelope('OJPLocationInformationRequest','<InitialInput><Name>'+escape(q.q)+'</Name></InitialInput><Restrictions><Type>stop</Type><NumberOfResults>40</NumberOfResults></Restrictions>',now);
 const at=stamp(q.at??now),place=(id,timed)=>'<PlaceRef><StopPlaceRef>'+escape(id)+'</StopPlaceRef><Name><Text>Stop '+escape(id)+'</Text></Name></PlaceRef>'+(timed?'<DepArrTime>'+at+'</DepArrTime>':'');
 const filter=q.mode==='all'?'':'<ModeAndModeOfOperationFilter><Exclude>false</Exclude><PtMode>'+({train:'rail',bus:'bus',tram:'tram'}[q.mode])+'</PtMode></ModeAndModeOfOperationFilter>';
 return envelope('OJPTripRequest','<Origin>'+place(q.from,q.when!=='arrival')+'</Origin><Destination>'+place(q.to,q.when==='arrival')+'</Destination><Params>'+filter+'<NumberOfResults>16</NumberOfResults><IncludeIntermediateStops>true</IncludeIntermediateStops><UseRealtimeData>explanatory</UseRealtimeData></Params>',now);
}
function delivery(xml,name){
 if(typeof xml!=='string'||xml.length>6_000_000||/<!DOCTYPE|<!ENTITY/i.test(xml)||XMLValidator.validate(xml)!==true)throw Error('invalid XML');
 const d=parser.parse(xml)?.OJP?.OJPResponse?.ServiceDelivery?.[name];
 if(!d||d.Status==='false'||d.ErrorCondition)throw Error('invalid delivery');
 return d;
}
export function parseLocations(xml,query=''){
 const d=delivery(xml,'OJPLocationInformationDelivery'),out=new Map();
 for(const r of list(d.PlaceResult)){
  const p=r.Place,ref=text(p?.StopPlace?.StopPlaceRef)||text(p?.StopPoint?.StopPointRef);
  const name=text(p?.StopPlace?.StopPlaceName)||text(p?.StopPoint?.StopPointName)||text(p?.Name);
  if(!ref||!name||!swissStationId(ref))continue;
  const s=swissStationId(ref),n=Number(s.split(':').at(-1)),id=n<=99999?'85'+String(n).padStart(5,'0'):s;
  out.set(id,{id,name});
 }
 const norm=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim();
 const q=norm(query);
 const score=s=>{const n=norm(s.name);if(!q)return 0;if(n===q||n.split('/').some(x=>x.trim()===q))return 3;if(n.startsWith(q+','))return 2;if(n.startsWith(q+' '))return 1;return 0;};
 return [...out.values()].sort((a,b)=>score(b)-score(a)).slice(0,12);
}
function durationSeconds(s){
 const m=typeof s==='string'&&s.match(/^P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/);
 return m?Number(m[1]||0)*86400+Number(m[2]||0)*3600+Number(m[3]||0)*60+Number(m[4]||0):null;
}
function point(c={}){
 const departure=iso(c.ServiceDeparture?.TimetabledTime),arrival=iso(c.ServiceArrival?.TimetabledTime);
 return {station:{name:text(c.StopPointName)||text(c.Name)||'Arrêt non communiqué'},departure,arrival,platform:text(c.PlannedQuay),prognosis:{departure:iso(c.ServiceDeparture?.EstimatedTime),arrival:iso(c.ServiceArrival?.EstimatedTime),platform:text(c.EstimatedQuay)},cancelled:c.NotServicedStop==='true'};
}
function lineParts(s={}){
 const mode=text(s.Mode?.PtMode),category=text(s.ProductCategory?.ShortName)||text(s.Mode?.ShortName)||({bus:'B',tram:'T',rail:'',metro:''}[mode]??'');
 let number=text(s.PublishedLineName)||text(s.PublishedServiceName)||text(s.PublicCode)||'';
 if(category&&number.toUpperCase().startsWith(category.toUpperCase()+' '))number=number.slice(category.length+1);
 if(mode==='rail'&&category&&number.toUpperCase().startsWith(category.toUpperCase())){const suffix=number.slice(category.length).trim();if(!suffix||/^\d+[a-z]?$/i.test(suffix))number=suffix;}
 return {category,number,name:number||category||'Transport',mode};
}
const shift=(time,seconds)=>time&&Number.isFinite(seconds)?new Date(Date.parse(time)+seconds*1000).toISOString():null;
export function parseJourneys(xml){
 const d=delivery(xml,'OJPTripDelivery'),ops=new Map();
 for(const o of list(d.TripResponseContext?.Operators?.Operator)){const id=text(o.OperatorRef),name=text(o.OperatorName)||text(o.Name);if(id&&name)ops.set(id,name);}
 const result=[];
 for(const r of list(d.TripResult)){
  const t=r.Trip;if(!t)continue;
  const sections=[];let invalid=false;
  for(const leg of list(t.Leg)){
   const l=leg.TimedLeg;
   if(l){
    const s=l.Service||{},departure=point(l.LegBoard),arrival=point(l.LegAlight);
    if(!departure.departure||!arrival.arrival){invalid=true;break;}
    const cancelled=s.Cancelled==='true'||l.Cancelled==='true'||departure.cancelled||arrival.cancelled;
    const parts=lineParts(s);
    sections.push({departure,arrival,cancelled,journey:{...parts,to:text(s.DestinationText)||arrival.station.name,operator:ops.get(text(s.OperatorRef))||text(s.OperatorName)||'',cancelled,passList:[departure,...list(l.LegIntermediate).map(point),arrival]}});
   }else{
    const w=leg.TransferLeg||leg.ContinuousLeg;
    if(!w){invalid=true;break;}
    const seconds=durationSeconds(text(w.Duration)||text(leg.Duration));
    const departure=point(w.LegStart),arrival=point(w.LegEnd);
    departure.departure=iso(w.TimeWindow?.StartTime)||iso(w.StartTime);
    arrival.arrival=iso(w.TimeWindow?.EndTime)||iso(w.EndTime);
    const type=text(w.TransferType),personal=text(w.Service?.PersonalMode);
    // Only walking is represented as walking. Do not silently label other modes.
    if((leg.ContinuousLeg&&personal&&personal!=='foot')||(leg.TransferLeg&&type&&!['walk','remainInVehicle','changeWithinVehicle'].includes(type))){invalid=true;break;}
    sections.push({departure,arrival,walk:{duration:seconds},transferType:type||null});
   }
  }
  if(invalid||!sections.length)continue;
  // Infer untimed walking legs from adjacent timetable endpoints only, not predictions.
  for(let i=0;i<sections.length;i++){
   const s=sections[i];if(!s.walk)continue;
   const n=s.walk.duration;
   s.departure.departure=s.departure.departure||sections[i-1]?.arrival?.arrival||(i===0?iso(t.StartTime):null)||shift(sections[i+1]?.departure?.departure,-n);
   s.arrival.arrival=s.arrival.arrival||shift(s.departure.departure,n)||sections[i+1]?.departure?.departure||(i===sections.length-1?iso(t.EndTime):null);
  }
  if(sections.some(s=>!s.departure.departure||!s.arrival.arrival))continue;
  const transfers=Number(t.Transfers);
  result.push({from:sections[0].departure,to:sections.at(-1).arrival,sections,transfers:t.Transfers!=null&&Number.isFinite(transfers)?transfers:undefined,cancelled:t.Cancelled==='true'||r.Cancelled==='true'});
 }
 if(list(d.TripResult).length&&!result.length)throw Error('unsupported trip format');
 return result;
}
