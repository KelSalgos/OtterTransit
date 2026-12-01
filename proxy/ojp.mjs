import {XMLParser,XMLValidator} from 'fast-xml-parser';
import {swissStationId} from './station-id.mjs';
const parser=new XMLParser({removeNSPrefix:true,parseTagValue:false,trimValues:true,ignoreAttributes:true});
const list=v=>v===undefined?[]:Array.isArray(v)?v:[v];
const txt=v=>typeof v==='string'?v:typeof v?.Text==='string'?v.Text:null;
const date=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():null;
export function requestXml(stop,now,from){
 const sloid=swissStationId(stop);if(!sloid)throw Error('invalid stop');
 return '<OJP xmlns="http://www.vdv.de/ojp" xmlns:siri="http://www.siri.org.uk/siri" version="2.0"><OJPRequest><siri:ServiceRequest><siri:ServiceRequestContext><siri:Language>fr</siri:Language></siri:ServiceRequestContext><siri:RequestTimestamp>'+new Date(now).toISOString()+'</siri:RequestTimestamp><siri:RequestorRef>OtterTransit</siri:RequestorRef><OJPStopEventRequest><siri:RequestTimestamp>'+new Date(now).toISOString()+'</siri:RequestTimestamp><Location><PlaceRef><siri:StopPointRef>'+sloid+'</siri:StopPointRef><Name><Text>Stop '+stop+'</Text></Name></PlaceRef><DepArrTime>'+new Date(from).toISOString()+'</DepArrTime></Location><Params><NumberOfResults>40</NumberOfResults><StopEventType>departure</StopEventType><IncludePreviousCalls>false</IncludePreviousCalls><IncludeOnwardCalls>false</IncludeOnwardCalls><UseRealtimeData>explanatory</UseRealtimeData></Params></OJPStopEventRequest></siri:ServiceRequest></OJPRequest></OJP>';
}
export function parseOjp(xml){
 if(typeof xml!=='string'||xml.length>4_000_000||/<!DOCTYPE|<!ENTITY/i.test(xml)||XMLValidator.validate(xml)!==true)throw Error('invalid XML');
 const delivery=parser.parse(xml)?.OJP?.OJPResponse?.ServiceDelivery?.OJPStopEventDelivery;
 if(!delivery||delivery.Status==='false'||delivery.ErrorCondition)throw Error('invalid delivery');
 const rows=[];
 for(const result of list(delivery.StopEventResult)){
  const e=result.StopEvent,c=e?.ThisCall?.CallAtStop,s=e?.Service;
  if(!c||!s)continue;
  const planned=date(c.ServiceDeparture?.TimetabledTime);
  const line=txt(s.PublishedLineName)||txt(s.PublishedServiceName)||txt(s.PublicCode);
  if(!planned||!line)continue;
  rows.push({line, destination:txt(s.DestinationText),destinationRef:txt(s.DestinationStopPointRef),journey:txt(s.JourneyRef),day:txt(s.OperatingDayRef),planned,estimated:date(c.ServiceDeparture?.EstimatedTime),plannedQuay:txt(c.PlannedQuay),estimatedQuay:txt(c.EstimatedQuay),cancelled:s.Cancelled==='true'||c.NotServicedStop==='true'||e.Cancelled==='true'});
 }
 return rows;
}
export function combineOjp(current,previous){
 const key=r=>JSON.stringify([r.journey,r.day,r.line,r.destinationRef,r.planned]);
 const m=new Map(previous.map(r=>[key(r),r]));
 for(const r of current)m.set(key(r),r);
 return [...m.values()];
}
