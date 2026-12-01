import {XMLParser,XMLValidator} from 'fast-xml-parser';
import {swissStationId} from './station-id.mjs';
const parser=new XMLParser({removeNSPrefix:true,parseTagValue:false,trimValues:true,ignoreAttributes:true});
const list=v=>v===undefined?[]:Array.isArray(v)?v:[v];
const txt=v=>typeof v==='string'?v:typeof v?.Text==='string'?v.Text:null;
const date=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():null;
export function requestXml(stop,now,from){
 const sloid=swissStationId(stop);if(!sloid)throw Error('invalid stop');
 return '<OJP xmlns="http://www.vdv.de/ojp" xmlns:siri="http://www.siri.org.uk/siri" version="2.0"><OJPRequest><siri:ServiceRequest><siri:ServiceRequestContext><siri:Language>fr</siri:Language></siri:ServiceRequestContext><siri:RequestTimestamp>'+new Date(now).toISOString()+'</siri:RequestTimestamp><siri:RequestorRef>OtterTransit</siri:RequestorRef><OJPStopEventRequest><siri:RequestTimestamp>'+new Date(now).toISOString()+'</siri:RequestTimestamp><Location><PlaceRef><siri:StopPointRef>'+sloid+'</siri:StopPointRef><Name><Text>Stop '+stop+'</Text></Name></PlaceRef><DepArrTime>'+new Date(from).toISOString()+'</DepArrTime></Location><Params><NumberOfResults>80</NumberOfResults><StopEventType>departure</StopEventType><IncludePreviousCalls>false</IncludePreviousCalls><IncludeOnwardCalls>false</IncludeOnwardCalls><UseRealtimeData>explanatory</UseRealtimeData></Params></OJPStopEventRequest></siri:ServiceRequest></OJPRequest></OJP>';
}
export function parseOjp(xml){
 if(typeof xml!=='string'||xml.length>4_000_000||/<!DOCTYPE|<!ENTITY/i.test(xml)||XMLValidator.validate(xml)!==true)throw Error('invalid XML');
 const delivery=parser.parse(xml)?.OJP?.OJPResponse?.ServiceDelivery?.OJPStopEventDelivery;
 if(!delivery||delivery.Status==='false'||delivery.ErrorCondition)throw Error('invalid delivery');
 const ctx=delivery.StopEventResponseContext??{};
 const places=new Map();for(const p of list(ctx.Places?.Place)){const ref=txt(p.StopPlace?.StopPlaceRef)||txt(p.StopPoint?.StopPointRef);const name=txt(p.StopPlace?.StopPlaceName)||txt(p.StopPoint?.StopPointName)||txt(p.Name);if(ref&&name)places.set(ref,name);}
 const operators=new Map();for(const o of list(ctx.Operators?.Operator)){const ref=txt(o.OperatorRef),name=txt(o.OperatorName)||txt(o.Name);if(ref&&name)operators.set(ref,name);}
 const rows=[];
 for(const result of list(delivery.StopEventResult)){
  const e=result.StopEvent,c=e?.ThisCall?.CallAtStop,s=e?.Service;
  if(!c||!s)continue;
  const planned=date(c.ServiceDeparture?.TimetabledTime);
  const line=txt(s.PublishedLineName)||txt(s.PublishedServiceName)||txt(s.PublicCode);
  if(!planned||!line)continue;
  const destinationRef=txt(s.DestinationStopPointRef),operatorRef=txt(s.OperatorRef);
  const cancelled=s.Cancelled==='true'||c.NotServicedStop==='true'||e.Cancelled==='true';
  rows.push({line, destination:places.get(destinationRef)||txt(s.DestinationText),destinationRef,journey:txt(s.JourneyRef),day:txt(s.OperatingDayRef),lineRef:txt(s.LineRef),operatorRef,operator:operators.get(operatorRef)||null,mode:txt(s.Mode?.PtMode),railSubmode:txt(s.Mode?.RailSubmode),planned,estimated:date(c.ServiceDeparture?.EstimatedTime),plannedQuay:txt(c.PlannedQuay),estimatedQuay:txt(c.EstimatedQuay),cancelled,noBoarding:c.NoBoardingAtStop==='true'&&!cancelled});
 }
 return rows;
}
export function combineOjp(current,previous){
 const key=r=>JSON.stringify([r.journey,r.day,r.lineRef,r.line,r.destinationRef,r.planned]);
 const m=new Map(previous.map(r=>[key(r),r]));
 for(const r of current)m.set(key(r),r);
 return [...m.values()];
}
