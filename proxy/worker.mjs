import {requestXml,parseOjp,combineOjp} from './ojp.mjs';
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
import {swissStationId,cacheStation} from './station-id.mjs';
import {validateExtra,extraRequest,parseLocations,parseJourneys} from './ojp-journey.mjs';
const allowed=(env,stop)=>!!swissStationId(stop);
export default {async fetch(request,env){
 const url=new URL(request.url),origin=request.headers.get('Origin');
 if(origin!==env.ALLOWED_ORIGIN)return json({error:'forbidden'},403);
 const cors={'Access-Control-Allow-Origin':env.ALLOWED_ORIGIN,'Vary':'Origin','Cache-Control':'no-store'};
 if(request.method!=='GET'||!['/board','/locations','/journeys'].includes(url.pathname))return new Response(null,{status:405,headers:cors});
 const station=url.searchParams.get('station')||'';
 if(url.pathname==='/board'?([...url.searchParams.keys()].some(k=>k!=='station')||!allowed(env,station)):!validateExtra(url.pathname,url.searchParams))return new Response(null,{status:400,headers:cors});
 try{
  const result=await env.OJP_GATE.get(env.OJP_GATE.idFromName('global')).fetch('https://internal'+url.pathname+url.search);
  return new Response(result.body,{status:result.status,headers:{...cors,'Content-Type':'application/json'}});
 }catch{return new Response(null,{status:503,headers:cors});}
}};
export class OjpGate{
 constructor(ctx,env){
  this.ctx=ctx;this.env=env;this.sql=ctx.storage.sql;this.pending=new Map();this.cache=new Map();
  this.sql.exec('CREATE TABLE IF NOT EXISTS requests (at INTEGER NOT NULL)');
  this.sql.exec('CREATE INDEX IF NOT EXISTS requests_at ON requests(at)');
 }
 reserve(n,now){
  return this.ctx.storage.transactionSync(()=>{
   this.sql.exec('DELETE FROM requests WHERE at <= ?',now-86400000);
   const day=this.sql.exec('SELECT COUNT(*) AS n FROM requests').one().n;
   const minute=this.sql.exec('SELECT COUNT(*) AS n FROM requests WHERE at > ?',now-60000).one().n;
   if(day+n>18000||minute+n>40)return false;
   for(let i=0;i<n;i++)this.sql.exec('INSERT INTO requests VALUES (?)',now);
   return true;
  });
 }
 async query(stop,now,from){
  const response=await fetch('https://api.opentransportdata.swiss/ojp20',{method:'POST',headers:{Authorization:'Bearer '+this.env.OJP_API_KEY,'Content-Type':'application/xml',Accept:'application/xml'},body:requestXml(stop,now,from),signal:AbortSignal.timeout(10000),redirect:'manual'});
  if(!response.ok)throw Error('upstream_http_'+response.status);
  const xml=await response.text();
  try{return parseOjp(xml)}catch{throw Error('upstream_xml_invalid');}
 }
 async collect(stop,now){
  if(!this.env.OJP_API_KEY)return {status:503,body:{error:'not configured'}};
  if(!this.reserve(2,now))return {status:429,body:{error:'quota guard'}};
  const [a,b]=await Promise.allSettled([this.query(stop,now,now),this.query(stop,now,now-30*60000)]);
  if(a.status!=='fulfilled'){
   const message=a.reason?.message;
   const code=typeof message==='string'&&/^(upstream_http_\d{3}|upstream_xml_invalid)$/.test(message)?message:'upstream_request_failed';
   return {status:502,body:{error:code}};
  }
  const body={version:1,native:true,observedAt:now,backfill:b.status==='fulfilled',rows:combineOjp(a.value,b.status==='fulfilled'?b.value:[])};
  cacheStation(this.cache,swissStationId(stop),body);
  return {status:200,body};
 }
 async extra(q,now,key){
  if(!this.env.OJP_API_KEY)return {status:503,body:{error:'not configured'}};
  if(!this.reserve(1,now))return {status:429,body:{error:'quota guard'}};
  const response=await fetch('https://api.opentransportdata.swiss/ojp20',{method:'POST',headers:{Authorization:'Bearer '+this.env.OJP_API_KEY,'Content-Type':'application/xml',Accept:'application/xml'},body:extraRequest(q,now),signal:AbortSignal.timeout(10000),redirect:'manual'});
  if(!response.ok)return {status:502,body:{error:'upstream_http_'+response.status}};
  const xml=await response.text();
  const body={version:1,observedAt:now,...(q.kind==='locations'?{stations:parseLocations(xml,q.q)}:{connections:parseJourneys(xml)})};
  cacheStation(this.cache,key,body);return {status:200,body};
 }
 async fetch(request){
  const url=new URL(request.url);
  if(url.pathname!=='/board'){
   const now=Date.now(),q=validateExtra(url.pathname,url.searchParams,now);if(!q)return json({error:'invalid request'},400);
   const key='extra:'+JSON.stringify(q),cached=this.cache.get(key),ttl=q.kind==='locations'?300000:30000;
   if(cached&&now-cached.observedAt<ttl)return json(cached);
   if(!this.pending.has(key)){
    if(this.pending.size>=12)return json({error:'busy'},429);
    const p=this.extra(q,now,key).catch(()=>({status:502,body:{error:'OJP extra unavailable'}})).finally(()=>this.pending.delete(key));this.pending.set(key,p);
   }
   const r=await this.pending.get(key);return json(r.body,r.status);
  }
  const stop=url.searchParams.get('station')||'';
  if(!allowed(this.env,stop))return json({error:'invalid stop'},400);
  const now=Date.now(),key=swissStationId(stop),cached=this.cache.get(key);
  if(cached&&now-cached.observedAt<30000)return json(cached);
  if(!this.pending.has(key)){
   if(this.pending.size>=12)return json({error:'busy'},429);
   const p=this.collect(stop,now).catch(()=>({status:502,body:{error:'OJP unavailable'}})).finally(()=>this.pending.delete(key));
   this.pending.set(key,p);
  }
  const r=await this.pending.get(key);return json(r.body,r.status);
 }
}
