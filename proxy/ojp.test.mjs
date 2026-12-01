import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parseOjp,requestXml,combineOjp} from './ojp.mjs';
import {overlayOjp,stationKey} from '../ojp-board.mjs';
import {mergeBoards,routeVisible} from '../core.mjs';
const now=Date.parse('2026-12-01T17:23:00+01:00');
const xml='<OJP xmlns="http://www.vdv.de/ojp" xmlns:siri="http://www.siri.org.uk/siri"><OJPResponse><siri:ServiceDelivery><OJPStopEventDelivery><StopEventResult><StopEvent><ThisCall><CallAtStop><ServiceDeparture><TimetabledTime>2026-12-01T17:20:00+01:00</TimetabledTime><EstimatedTime>2026-12-01T17:30:00+01:00</EstimatedTime></ServiceDeparture><PlannedQuay><Text>A</Text></PlannedQuay><EstimatedQuay><Text>B</Text></EstimatedQuay></CallAtStop></ThisCall><Service><PublishedLineName><Text>2</Text></PublishedLineName><DestinationText><Text>Les Dailles</Text></DestinationText><DestinationStopPointRef>ch:1:sloid:89173::1</DestinationStopPointRef><JourneyRef>journey-1</JourneyRef><OperatingDayRef>2026-12-01</OperatingDayRef><Cancelled>false</Cancelled></Service></StopEvent></StopEventResult></OJPStopEventDelivery></siri:ServiceDelivery></OJPResponse></OJP>';
const j={number:'2',to:'Villars-sur-Glâne, Les Dailles',operator:'TPF Auto',trip:{id:'t1',date:'2026-12-01'},stop:{departure:'2026-12-01T17:20:00+01:00',delay:null},passList:[{station:{id:'8589173'}}]};
test('request, parsing, platform and stable favorite label',()=>{
 assert.match(requestXml('8587255',now,now-1800000),/ch:1:sloid:87255/);
 assert.match(requestXml('8587255',now,now-1800000),/<Name><Text>Stop 8587255<\/Text><\/Name>/);
 const a=parseOjp(xml);assert.equal(a.length,1);assert.equal(a[0].estimated,'2026-12-01T16:30:00.000Z');
 const o=overlayOjp([], [j],a);
 const rows=routeVisible(mergeBoards(o.current,o.previous,now),[{line:'2',direction:j.to}],now);
 assert.equal(rows.length,1);assert.equal(rows[0].delay,10);assert.equal(rows[0].platformChanged,true);
 assert.equal(rows[0].operator,'TPF Auto');
});
test('no guessed matching, current cancellation supersedes earlier estimate',()=>{
 const a=parseOjp(xml);assert.equal(overlayOjp([j],[],[...a,...a]).matched,0);
 assert.equal(overlayOjp([j],[],[{...a[0],destinationRef:'ch:1:sloid:42'}]).matched,0);
 const c=combineOjp([{...a[0],cancelled:true}],a);
 assert.equal(c.length,1);assert.equal(c[0].cancelled,true);
 assert.equal(overlayOjp([j],[],c).current[0].cancelled,true);
 assert.equal(stationKey('8504100'),'4100');
 assert.throws(()=>parseOjp('<!DOCTYPE x><x/>'));
});

import {swissStationId,cacheStation} from './station-id.mjs';
test('national IDs, canonical cache keys and bounded cache',()=>{
 assert.equal(swissStationId('8503000'),'ch:1:sloid:3000');
 assert.equal(swissStationId('ch:1:sloid:3000'),'ch:1:sloid:3000');
 assert.match(requestXml('ch:1:sloid:3000',now,now),/ch:1:sloid:3000/);
 for(const bad of ['8500000','8700000','ch:1:sloid:3000:0:1','8503000&x=1','',null])assert.equal(swissStationId(bad),null);
 const cache=new Map();cacheStation(cache,'a',1,2);cacheStation(cache,'b',2,2);cacheStation(cache,'a',3,2);cacheStation(cache,'c',4,2);assert.deepEqual([...cache.keys()],['a','c']);
});

import {isOjpStation} from '../ojp-config.mjs';
test('national frontend and Worker agree on Swiss stop identifiers',()=>{
 for(const id of ['8587255','8504086','8591818','8587387','8576646','8591299','8505380','ch:1:sloid:3000','ch:1:sloid:1234567890','8500000','8700000','ch:1:sloid:3000:0:1','8503000&x=1','',null]){
  assert.equal(isOjpStation(id),!!swissStationId(id),String(id));
 }
});

import {nativeBoard} from '../ojp-board.mjs';
test('native OJP without Transport API; mode, retarded trips and no boarding',()=>{
 const a=parseOjp(xml.replace('<Service>','<Service><Mode><PtMode>bus</PtMode></Mode><OperatorRef>op</OperatorRef>'))[0];
 const m={...a,line:'m2',mode:'metro',destination:'Ouchy',destinationRef:'ch:1:sloid:1111',planned:'2026-12-01T17:25:00+01:00',estimated:'2026-12-01T17:26:00+01:00'};
 const b=nativeBoard({native:true,backfill:true,rows:[a,m,{...m,planned:'2026-12-01T17:27:00+01:00',noBoarding:true}]},[],[],'all',now);
 assert.equal(b.native,true);assert.equal(routeVisible(b.rows,[],now).length,2);
 assert.equal(routeVisible(nativeBoard({native:true,backfill:true,rows:[a,m]},[],[],'bus',now).rows,[],now).length,1);
 assert.equal(routeVisible(b.rows,[],now).find(r=>r.line==='m2').delay,1);
 const f=nativeBoard({native:true,backfill:true,rows:[a]},[],[j],'bus',now);
 const favorite=routeVisible(f.rows,[{line:'2',direction:j.to}],now);
 assert.equal(favorite.length,1);assert.equal(favorite[0].operator,'TPF Auto');
});
test('native data wins even when legacy has no exact match, legacy fallback still available',()=>{
 const a={...parseOjp(xml)[0],mode:'bus',planned:'2026-12-01T17:26:00+01:00',estimated:'2026-12-01T17:28:00+01:00'};
 const b=nativeBoard({native:true,backfill:true,rows:[a]},[],[j],'bus',now);
 assert.equal(b.rows[0].to,j.to);assert.equal(b.rows[0].delay,2);assert.equal(b.matched,0);
 const future={...j,stop:{departure:'2026-12-01T17:32:00+01:00'}};
 assert.equal(nativeBoard(null,[future],[],'bus',now).rows.length,1);
 assert.equal(nativeBoard({native:true,backfill:true,rows:[a]},[future],[],'bus',now).rows.length,2);
});

import {validateExtra,extraRequest,parseLocations,parseJourneys} from './ojp-journey.mjs';
import {swissIso,filterMargin} from '../ojp-journey.mjs';
import {normalizeConnection,filterJourneyLines} from '../journey-core.mjs';
test('journey requests, safe location input, arrival and Swiss DST',()=>{
 const q=validateExtra('/journeys',new URLSearchParams({from:'8504100',to:'8507000',when:'arrival',at:'2026-12-01T18:00:00Z',mode:'train'}),now);
 assert.ok(q);const request=extraRequest(q,now);assert.match(request,/<Destination>.*<DepArrTime>2026-12-01T18:00:00Z<\/DepArrTime>/);
 assert.match(request,/<PtMode>rail<\/PtMode>/);
 assert.match(extraRequest({kind:'locations',q:'A & B'},now),/A &amp; B/);
 assert.equal(validateExtra('/locations',new URLSearchParams('q=x&q=abc'),now),null);
 assert.equal(validateExtra('/journeys',new URLSearchParams({from:'8504100',to:'8504100'}),now),null);
 assert.equal(swissIso('2026-12-01','19:00'),'2026-12-01T18:00:00.000Z');
 assert.equal(swissIso('2026-07-01','19:00'),'2026-07-01T17:00:00.000Z');
 assert.equal(swissIso('2026-03-29','02:30'),null);
});
test('location and timed journey adaptation with real-time, stops and legacy line names',()=>{
 const wrap=(tag,body)=>'<OJP><OJPResponse><ServiceDelivery><'+tag+'>'+body+'</'+tag+'></ServiceDelivery></OJPResponse></OJP>';
 assert.deepEqual(parseLocations(wrap('OJPLocationInformationDelivery','<PlaceResult><Place><StopPlace><StopPlaceRef>ch:1:sloid:4100</StopPlaceRef><StopPlaceName><Text>Fribourg</Text></StopPlaceName></StopPlace></Place></PlaceResult>')),[{id:'8504100',name:'Fribourg'}]);
 const p=(tag,name,time,kind)=>'<'+tag+'><StopPointName><Text>'+name+'</Text></StopPointName><Service'+kind+'><TimetabledTime>2026-12-01T'+time+':00Z</TimetabledTime><EstimatedTime>2026-12-01T'+time+':30Z</EstimatedTime></Service'+kind+'></'+tag+'>';
 const leg=(a,b,start,end,line)=>'<Leg><TimedLeg>'+p('LegBoard',a,start,'Departure')+p('LegAlight',b,end,'Arrival')+'<Service><Mode><PtMode>bus</PtMode><ShortName><Text>B</Text></ShortName></Mode><PublishedServiceName><Text>'+line+'</Text></PublishedServiceName></Service></TimedLeg></Leg>';
 const rows=parseJourneys(wrap('OJPTripDelivery','<TripResult><Trip><Transfers>1</Transfers>'+leg('A','B','18:00','18:10','2')+leg('B','C','18:15','18:30','6')+'</Trip></TripResult>')).map(normalizeConnection);
 assert.equal(rows.length,1);assert.equal(rows[0].sections[0].line,'B 2');assert.equal(rows[0].from.delay,1);assert.equal(rows[0].transfers,1);assert.equal(filterMargin(rows,5).length,1);assert.equal(filterMargin(rows,10).length,0);assert.equal(filterJourneyLines(rows,['B 2','B 6']).length,1);
 const rail=parseJourneys(wrap('OJPTripDelivery','<TripResult><Trip>'+leg('A','B','18:00','18:10','IR15').replace('<PtMode>bus</PtMode><ShortName><Text>B</Text>','<PtMode>rail</PtMode><ShortName><Text>IR</Text>')+'</Trip></TripResult>')).map(normalizeConnection);
 assert.equal(rail[0].sections[0].line,'IR 15');
});

test('exact bilingual station ranked before suburban stops',()=>{
 const place=(id,name)=>'<PlaceResult><Place><StopPlace><StopPlaceRef>ch:1:sloid:'+id+'</StopPlaceRef><StopPlaceName><Text>'+name+'</Text></StopPlaceName></StopPlace></Place></PlaceResult>';
 const xml='<OJP><OJPResponse><ServiceDelivery><OJPLocationInformationDelivery>'+Array.from({length:15},(_,i)=>place(80000+i,'Fribourg, stop '+i)).join('')+place(4100,'Fribourg/Freiburg')+'</OJPLocationInformationDelivery></ServiceDelivery></OJPResponse></OJP>';
 assert.equal(parseLocations(xml,'Fribourg')[0].id,'8504100');
});

import {OjpGate} from './worker.mjs';
test('shared quota guard: rolling minute/day and atomic reservations',()=>{
 let rows=[];
 const sql={exec(q,...args){
  if(q.startsWith('CREATE'))return {};
  if(q.startsWith('DELETE')){rows=rows.filter(t=>t>args[0]);return {};}
  if(q.startsWith('INSERT')){rows.push(args[0]);return {};}
  if(q.startsWith('SELECT'))return {one:()=>({n:q.includes('WHERE')?rows.filter(t=>t>args[0]).length:rows.length})};
  throw Error(q);
 }};
 const gate=new OjpGate({storage:{sql,transactionSync:fn=>fn()}},{});
 for(let i=0;i<20;i++)assert.equal(gate.reserve(2,now),true);
 assert.equal(gate.reserve(1,now),false);
 assert.equal(rows.length,40);
 assert.equal(gate.reserve(1,now+60000),true);
 rows=Array(17999).fill(now-120000);
 assert.equal(gate.reserve(2,now),false);
 assert.equal(rows.length,17999);
 assert.equal(gate.reserve(1,now),true);
 assert.equal(gate.reserve(1,now),false);
 assert.equal(gate.reserve(2,now+86400000),true);
});
test('shared cache prevents repeated calls and coalesces identical pending requests',async()=>{
 const sql={exec:()=>({})};
 const gate=new OjpGate({storage:{sql}},{});
 let n=0;
 gate.collect=async(stop,now)=>{n++;await Promise.resolve();const body={version:1,observedAt:now,rows:[]};cacheStation(gate.cache,swissStationId(stop),body);return {status:200,body};};
 const req=()=>new Request('https://internal/board?station=8504100');
 const [a,b]=await Promise.all([gate.fetch(req()),gate.fetch(req())]);
 assert.equal(a.status,200);assert.equal(b.status,200);assert.equal(n,1);
 assert.equal((await gate.fetch(req())).status,200);assert.equal(n,1);
});
