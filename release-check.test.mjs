import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {withFallback} from './source-fallback.mjs';
import {nativeBoard,fetchOjpBoard} from './ojp-board.mjs';
import {searchOjp,journeyOjp} from './ojp-journey.mjs';
import {routeVisible,migrateFavorites,routeKey} from './core.mjs';
import {favoriteKey,filterJourneyLines} from './journey-core.mjs';
const now=Date.parse('2026-12-01T18:00:00Z');
const at=n=>new Date(now+n*60000).toISOString();
const bus={number:'2',category:'B',to:'Villars-sur-Glâne, Les Dailles',operator:'TPF Auto',trip:{id:'a'},stop:{departure:at(4),delay:2},passList:[{station:{id:'8589173'}}]};
const ojp={native:true,backfill:true,rows:[{line:'2',mode:'bus',destination:'Les Dailles',destinationRef:'ch:1:sloid:89173',planned:at(4),estimated:at(7)}]};
test('board survives either provider outage and existing favorite retains identity',()=>{
 const fav=migrateFavorites([{id:8587255,name:'Tilleul',line:'2',direction:bus.to,mode:'bus',label:'Boulot'}])[0];
 const native=nativeBoard(ojp,[bus],[],'bus',now);
 assert.equal(routeVisible(native.rows,fav.selections,now)[0].delay,3);
 assert.equal(routeVisible(nativeBoard(null,[bus],[],'bus',now).rows,fav.selections,now)[0].delay,2);
 assert.equal(routeVisible(nativeBoard(ojp,[],[],'bus',now).rows,[],now)[0].delay,3);
 assert.equal(routeKey(fav),routeKey({...fav,id:8587255}));
 assert.equal(nativeBoard(null,[],[],'bus',now).rows.length,0);
});
test('real client fallback path: HTTP failure, invalid response, empty search, cancellation',async()=>{
 const original=globalThis.fetch;
 try{
  const q={from:{id:'8504100'},to:{id:'8507000'},when:'now',mode:'all'};
  let calls=0;
  const backup=async()=>{calls++;return ['legacy'];};
  globalThis.fetch=async()=>new Response(null,{status:503});
  assert.equal((await withFallback(()=>journeyOjp(q),backup)).source,'Transport API (secours)');
  assert.equal((await withFallback(()=>fetchOjpBoard('https://example.com','8504100'),backup)).source,'Transport API (secours)');
  globalThis.fetch=async()=>Response.json({version:1,stations:[]});
  assert.deepEqual((await withFallback(()=>searchOjp('Fribourg'),backup,{empty:true})).value,['legacy']);
  globalThis.fetch=async()=>Response.json({version:1,connections:[]});
  assert.deepEqual(await withFallback(()=>journeyOjp(q),backup),{value:[],source:'OJP 2.0'});
  globalThis.fetch=async()=>Response.json({version:1,connections:null});
  assert.equal((await withFallback(()=>journeyOjp(q),backup)).source,'Transport API (secours)');
  const c=new AbortController();c.abort();
  await assert.rejects(withFallback(()=>journeyOjp(q,c.signal),backup,{signal:c.signal}),{name:'AbortError'});
  assert.equal(calls,4);
  await assert.rejects(withFallback(async()=>{throw Error('primary');},async()=>{throw Error('backup');}),/backup/);
 }finally{globalThis.fetch=original;}
});
test('journey favorites and strict multi-line selection survive source switch',()=>{
 const favorite={from:{id:'8504100'},to:{id:'8507000'},mode:'all',margin:'5',lines:['B 2','B 6']};
 assert.equal(favoriteKey(favorite),favoriteKey({...favorite,lines:['B 6','B 2']}));
 const ride=line=>({type:'ride',line}),walk={type:'walk'};
 const routes=[{sections:[ride('B 2'),walk,ride('B 6')]},{sections:[ride('B 2'),ride('B 11')]}];
 assert.deepEqual(filterJourneyLines(routes,favorite.lines),[routes[0]]);
});
test('PWA manifest and every local module are included in the application shell',()=>{
 const manifest=JSON.parse(readFileSync('manifest.webmanifest','utf8'));
 const sw=readFileSync('sw.js','utf8');
 const assets=sw.match(/const ASSETS=\[(.*?)\];/s)[1].match(/'\.\/[^']*'/g).map(s=>s.slice(3,-1));
 assert.equal(manifest.scope,'./');assert.equal(manifest.start_url,'./');assert.equal(manifest.display,'standalone');
 for(const icon of manifest.icons)assert.ok(existsSync(icon.src),icon.src);
 for(const asset of assets){
  if(!asset)continue;
  assert.ok(existsSync(asset),asset);
  if(asset.endsWith('.mjs')){
   for(const m of readFileSync(asset,'utf8').matchAll(/from ['"]\.\/([^'"]+)['"]/g))assert.ok(assets.includes(m[1]),asset+' missing '+m[1]);
  }
 }
 assert.ok(assets.includes('source-fallback.mjs'));
});
