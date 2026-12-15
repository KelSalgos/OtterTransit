import {test} from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import worker from './worker.mjs';
if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:webcrypto});
const env={ATELIER_PASSWORD:'test-only-long-password'};
const req=(path='/',auth='',method='GET')=>new Request('https://atelier.example'+path,{method,headers:auth?{Authorization:'Basic '+Buffer.from(auth).toString('base64')}:{}});
test('fail closed without configured secret',async()=>assert.equal((await worker.fetch(req(),{})).status,503));
test('all assets require correct credentials',async()=>{
 for(const path of ['/','/atelier.mjs','/alerts-core.mjs','/style.css']){
  assert.equal((await worker.fetch(req(path),env)).status,401);
  assert.equal((await worker.fetch(req(path,'kel:incorrect'),env)).status,401);
  const r=await worker.fetch(req(path,'kel:'+env.ATELIER_PASSWORD),env);
  assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);assert.ok((await r.text()).length>0);
 }
});
test('only reads; malformed authorization fails closed',async()=>{
 const bad=new Request('https://atelier.example/',{headers:{Authorization:'Basic !!!'}});
 assert.equal((await worker.fetch(bad,env)).status,401);
 assert.equal((await worker.fetch(req('/','kel:'+env.ATELIER_PASSWORD,'POST'),env)).status,405);
 assert.equal((await worker.fetch(req('/constructor','kel:'+env.ATELIER_PASSWORD),env)).status,404);
});

test('correction endpoint requires auth and rejects cross-origin writes',async()=>{
 assert.equal((await worker.fetch(req('/api/corrections'),env)).status,401);
 assert.equal((await worker.fetch(req('/api/corrections','kel:'+env.ATELIER_PASSWORD,'POST'),env)).status,403);
 const request=new Request('https://atelier.example/api/corrections',{method:'POST',headers:{Authorization:'Basic '+Buffer.from('kel:'+env.ATELIER_PASSWORD).toString('base64'),Origin:'https://atelier.example','Content-Type':'application/json','X-Otter-Edit':'1'},body:'{}'});
 assert.equal((await worker.fetch(request,env)).status,503);
});
