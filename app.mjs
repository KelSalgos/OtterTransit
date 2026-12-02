import {favoriteHandle,moveFavorite} from './favorite-sort.mjs';
import {appendAlert} from './alerts.mjs';
import {BOARD_HORIZON_MINUTES,BOARD_LOOKBACK_MINUTES,boardDateTime,mergeBoards,timeFormat,routeVisible,routeOptions,routeKey,migrateFavorites,selectionsFromRoute,toggleLine,setDirection,countdown} from './core.mjs';
import {OJP_PROXY_URL,isOjpStation} from './ojp-config.mjs';
import {fetchOjpBoard,nativeBoard} from './ojp-board.mjs';
import {searchOjp} from './ojp-journey.mjs';
import {withFallback} from './source-fallback.mjs';
import {initBoardPanels,filterSummary} from './board-panels.mjs';
const BOARD_REFRESH_MS=30000;
const $=id=>document.getElementById(id),api='https://transport.opendata.ch/v1/';
const get=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('ottertransit.'+key))??fallback}catch{return fallback}};const save=(key,v)=>{try{localStorage.setItem('ottertransit.'+key,JSON.stringify(v))}catch{}};
let favorites=migrateFavorites(get('favorites',[])),station=get('station',null),rows=[],updated=0,failed=false,boardCtrl,searchCtrl,seq=0,searchSeq=0,loading=false,backfillFailed=false,ojpStatus='';
if(station&&!station.id)station=null;let selections=[];
$('mode').value=get('mode','bus');if(!$('mode').value)$('mode').value='bus';
initBoardPanels(document,get,save,!!station);
function updateFoldSummaries(){const fav=$('boardFavoritesSummary'),filters=$('boardFiltersSummary');if(fav){const r=currentRoute(),active=r&&favorites.find(s=>routeKey(s)===routeKey(r));fav.textContent=String(favorites.length)+(active?.label?' · '+active.label:'');fav.title=active?.label||'';}if(filters){const s=filterSummary($('mode').value,selections);filters.textContent=s.text;filters.title=s.title;}}
function element(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
async function request(path,params,ctrl){const url=new URL(path,api);for(const [k,v] of params)url.searchParams.append(k,v);const timeout=setTimeout(()=>ctrl.abort('timeout'),12000);try{const response=await fetch(url,{signal:ctrl.signal,cache:'no-store'});if(!response.ok)throw Error('HTTP '+response.status);return await response.json()}finally{clearTimeout(timeout)}}
function currentRoute(){return station?{id:String(station.id),name:station.name,mode:$('mode').value,selections:selectionsFromRoute({selections})}:null;}
function describe(r){return [r.name,...selectionsFromRoute(r).map(s=>[s.line?'Ligne '+s.line:null,s.direction].filter(Boolean).join(' → '))].filter(Boolean).join(' · ');}
function persistRoute(){const r=currentRoute();if(r)save('station',r);}
function favoriteUI(){const f=$('favorites');f.replaceChildren();const r=currentRoute(),key=r?routeKey(r):null;for(const s of favorites){const wrap=element('div',undefined,'favorite-chip');const b=element('button',s.label||describe(s),routeKey(s)===key?'active':'');if(s.label)b.append(element('span',describe(s),'meta'));b.type='button';b.onclick=()=>choose(s);const del=element('button','×');del.type='button';del.setAttribute('aria-label','Retirer '+(s.label||describe(s)));del.onclick=()=>{favorites=favorites.filter(x=>routeKey(x)!==routeKey(s));save('favorites',favorites);favoriteUI()};if(favorites.length>1)wrap.append(favoriteHandle(f,wrap,s.label||describe(s),(from,to)=>{favorites=moveFavorite(favorites,from,to);save('favorites',favorites);favoriteUI()}));wrap.append(b,del);f.append(wrap)}if(!favorites.length)f.append(element('span','Aucun favori — configure un trajet puis enregistre-le.','meta'));const existing=favorites.find(s=>routeKey(s)===key);$('star').textContent=existing?'★':'☆';$('star').setAttribute('aria-pressed',String(!!existing));$('saveFavorite').disabled=!r;$('saveFavorite').textContent=existing?'Mettre à jour':'☆ Enregistrer';updateFoldSummaries();}
function setOptions(el,values,selection,placeholder){el.replaceChildren(new Option(placeholder,''),...values.map(x=>new Option(x,x)));el.value=selection;}
function updateSelectors(preserveFocus=false){
  const {lines,destinations}=routeOptions(rows,selections),group=$('lineChoices'),directions=$('directionChoices');
  const focused=document.activeElement,focusLine=group.contains(focused)?focused.dataset.line:null,focusDirection=directions.contains(focused)?focused.dataset.line:null;
  // Avoid replacing controls while a native destination menu is in use.
  if(preserveFocus===true&&focusDirection!==null&&focused.tagName==='SELECT'){
    return;
  }
  group.replaceChildren();directions.replaceChildren();
  const explicit=selections.filter(s=>s.line);
  function lineButton(line,text,active){const b=element('button',text,'line-choice'+(active?' active':''));b.type='button';b.dataset.line=line;b.disabled=!station;b.setAttribute('aria-pressed',String(active));b.onclick=()=>{selections=toggleLine(selections,line);persistRoute();updateSelectors();refreshFavoriteEditor();render()};group.append(b);}
  lineButton('','Toutes',!explicit.length);for(const line of lines)lineButton(line,line,explicit.some(s=>s.line===line));
  const choices=explicit.length?explicit:[{line:'',direction:selections[0]?.direction||''}];
  for(const choice of choices){const label=element('label',choice.line?'Ligne '+choice.line+' · destination':'Destination (toutes les lignes)');const select=element('select');select.dataset.line=choice.line;select.disabled=!station;setOptions(select,destinations(choice.line),choice.direction,'Toutes les destinations');select.onchange=()=>{selections=setDirection(selections,choice.line,select.value);persistRoute();refreshFavoriteEditor();render()};label.append(select);directions.append(label);}
  if(focusLine!==null)Array.from(group.children).find(b=>b.dataset.line===focusLine)?.focus();
}
function refreshFavoriteEditor(){const r=currentRoute(),existing=r&&favorites.find(s=>routeKey(s)===routeKey(r));$('favoriteName').value=existing?.label||'';$('favoriteStatus').textContent='';favoriteUI();}
function choose(s){station={id:String(s.id),name:s.name};if(s.mode&&['bus','all','train','tram'].includes(s.mode))$('mode').value=s.mode;selections=selectionsFromRoute(s);save('mode',$('mode').value);persistRoute();$('station').textContent=s.name;$('star').disabled=false;$('refresh').disabled=false;rows=[];updated=0;failed=false;ojpStatus='';updateSelectors();refreshFavoriteEditor();load(true)}
function storeFavorite(){const r=currentRoute();if(!r)return;const key=routeKey(r),existing=favorites.find(s=>routeKey(s)===key);const label=$('favoriteName').value.trim();const entry={...r,label};favorites=existing?favorites.map(s=>routeKey(s)===key?entry:s):[...favorites,entry];save('favorites',favorites);favoriteUI();$('favoriteStatus').textContent='Favori enregistré.';}
$('saveFavorite').onclick=storeFavorite;
$('star').onclick=()=>{const r=currentRoute();if(!r)return;const key=routeKey(r);if(favorites.some(s=>routeKey(s)===key)){favorites=favorites.filter(s=>routeKey(s)!==key);save('favorites',favorites);refreshFavoriteEditor()}else storeFavorite()};
$('search').onsubmit=async e=>{e.preventDefault();const q=$('query').value.trim();if(q.length<2)return;searchCtrl?.abort();const ctrl=searchCtrl=new AbortController(),id=++searchSeq;$('searchStatus').textContent='Recherche…';$('results').replaceChildren();try{const {value:hits}=await withFallback(()=>searchOjp(q,ctrl.signal),async()=>{const data=await request('locations',[['query',q],['type','station']],ctrl);return (data.stations??[]).filter(s=>s.id&&s.name).slice(0,12);},{signal:ctrl.signal,empty:true});if(id!==searchSeq)return;$('searchStatus').textContent=hits.length?'Choisis l’arrêt souhaité.':'Aucun arrêt trouvé.';for(const s of hits){const b=element('button',s.name);b.onclick=()=>{choose({id:String(s.id),name:s.name});$('results').replaceChildren();$('searchStatus').textContent='';};$('results').append(b)}}catch(err){if(id===searchSeq)$('searchStatus').textContent='Recherche indisponible. Réessaie.'}};
async function load(force=false){
 if(!station||(!force&&(loading||document.hidden||$('boardView').hidden)))return;
 boardCtrl?.abort();const ctrl=boardCtrl=new AbortController(),id=++seq;loading=true;$('refresh').disabled=true;render();
 const mode=$('mode').value,params=[['id',station.id],['limit','40'],['showCancelled','1']];if(mode!=='all')params.push(['transportations[]',mode]);
 const now=Date.now(),useOjp=!!OJP_PROXY_URL&&isOjpStation(station.id);
 const controllers=[new AbortController(),new AbortController()];const abort=()=>controllers.forEach(c=>c.abort());ctrl.signal.addEventListener('abort',abort,{once:true});
 try{
  const [data,back,ojp]=await Promise.all([request('stationboard',params,controllers[0]).catch(()=>null),request('stationboard',[...params,['datetime',boardDateTime(now-BOARD_LOOKBACK_MINUTES*60000)]],controllers[1]).catch(()=>null),useOjp?fetchOjpBoard(OJP_PROXY_URL,station.id,ctrl.signal).catch(()=>null):Promise.resolve(null)]);
  if(id!==seq)return;
  const current=Array.isArray(data?.stationboard)?data.stationboard:[],previous=Array.isArray(back?.stationboard)?back.stationboard:[];
  if(!Array.isArray(data?.stationboard)&&!ojp?.native)throw Error('Données indisponibles');
  const result=nativeBoard(ojp,current,previous,mode,Date.now());
  if(!result.native&&!Array.isArray(data?.stationboard))throw Error('Données indisponibles');
  rows=result.rows;backfillFailed=!(ojp?.backfill||Array.isArray(back?.stationboard));ojpStatus='';
  if(useOjp){if(result.native){const shown=routeVisible(rows,[],Date.now());ojpStatus=' · OJP principal : '+shown.filter(r=>r.source==='OJP').length+' départs'+(shown.some(r=>r.source==='Transport API')?' + secours':'')+(data?'':' · libellés OJP');}else if(ojp&&!ojp.native){ojpStatus=' · OJP : '+result.matched+' correspondances (proxy en transition)';}else ojpStatus=' · Transport API (secours)';}
  updated=Date.now();failed=false;updateSelectors(true);
 }catch(err){if(id===seq)failed=true}finally{ctrl.signal.removeEventListener('abort',abort);if(id===seq){loading=false;$('refresh').disabled=false;render()}}
}
function render(){const now=Date.now();$('clock').textContent=timeFormat.format(now);if(!station)return;const status=$('status'),list=$('departures');const stale=failed||!!updated&&now-updated>120000;status.className=stale?'stale':'';status.textContent=loading&&!updated?'Chargement des départs…':failed?(updated?'Actualisation impossible — dernières données à '+timeFormat.format(updated)+' (potentiellement périmées).':'Données indisponibles. Réessaie avec ↻.'):(updated?'Mis à jour à '+timeFormat.format(updated)+(stale?' · données anciennes':loading?' · actualisation…':'')+(backfillFailed?' · recherche arrière indisponible':'') +ojpStatus+' · horaires suisses · prochaines '+BOARD_HORIZON_MINUTES+' min':'En attente de données');list.replaceChildren();const filtered=routeVisible(rows,selections,now);if(!filtered.length&&updated)list.append(element('p',`Aucun départ correspondant dans les ${BOARD_HORIZON_MINUTES} prochaines minutes (parmi les résultats reçus).`,'meta'));for(const r of filtered){const item=element('article',undefined,'departure');item.append(element('div',r.line,'line'));const info=element('div');info.append(element('div',r.to,'destination'));const detail=[r.planned!==null?'Prévu '+timeFormat.format(r.planned):null,r.platform?'Quai '+r.platform+(r.platformChanged?' (modifié)':''):'Quai non communiqué',r.operator].filter(Boolean);info.append(element('div',detail.join(' · '),'details'));appendAlert(info,{operator:r.operator,line:r.line,destination:r.to,start:r.effective});item.append(info);const right=element('div');const count=element('div',r.cancelled?'Supprimé':countdown(r.effective,now),'count '+(r.cancelled?'cancel':r.delay>0?'late':r.effective-now<=180000?'soon':''));right.append(count);const description=r.cancelled?'Ne pas attendre':!r.live?'Horaire théorique':r.delay===null?'Prévision':r.delay===0?'À l’heure':`${r.delay>0?'+':''}${r.delay} min`;const meta=element('div',description,'meta');meta.style.textAlign='right';right.append(meta);item.append(right);list.append(item)}}
$('mode').onchange=()=>{save('mode',$('mode').value);selections=[];rows=[];updated=0;failed=false;ojpStatus='';persistRoute();updateSelectors();refreshFavoriteEditor();load(true)};$('refresh').onclick=()=>load(true);favoriteUI();updateSelectors();if(station)choose(station);render();setInterval(()=>{if(!document.hidden)render()},1000);function scheduleBoardRefresh(){setTimeout(()=>{scheduleBoardRefresh();load()},BOARD_REFRESH_MS-Date.now()%BOARD_REFRESH_MS)}scheduleBoardRefresh();document.addEventListener('visibilitychange',()=>{if(!document.hidden){render();if(Date.now()-updated>=BOARD_REFRESH_MS)load()}});
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>{});

document.addEventListener('otter:view',e=>{if(e.detail==='board'&&Date.now()-updated>=BOARD_REFRESH_MS)load()});
