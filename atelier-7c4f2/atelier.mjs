import {feedState,alertFeedUrl,isOlderFeed} from '../alerts-core.mjs';
const DATA='https://raw.githubusercontent.com/KelSalgos/OtterTransit/traffic-data/alerts.json';
const $=id=>document.getElementById(id);
const el=(tag,value,cls)=>{const n=document.createElement(tag);n.textContent=String(value??'');if(cls)n.className=cls;return n};
const date=v=>v&&Number.isFinite(Date.parse(v))?new Intl.DateTimeFormat('fr-CH',{timeZone:'Europe/Zurich',dateStyle:'short',timeStyle:'medium'}).format(new Date(v)):'Non déterminé';
const labels={'missing-section-or-invalid-time':'Section détaillée absente ou heure de collecte invalide','no-dated-cards':'Aucune carte datée trouvée','invalid-period':'Période invalide ou incomplète','missing-or-ambiguous-lines':'Lignes absentes ou ambiguës','unconfirmed-timing':'Période exacte non confirmée','no-window':'Aucune plage applicable','expired':'Annonce expirée','outside-horizon':'Hors horizon de collecte','duplicate':'Doublon','accepted':'Interprétation réussie'};
const attention=new Set(['invalid-period','missing-or-ambiguous-lines','unconfirmed-timing']);
const excluded=new Set(['expired','outside-horizon','duplicate','no-window']);
let feed=null,busy=false,problem='';
function card(a,diag=false){
 const n=el('article','','diag-card');n.append(el('h3',a.summary||a.title||a.id||'Annonce sans résumé'),el('p','Lignes : '+(a.lines?.length?a.lines.join(', '):'non identifiées'),a.lines?.length?'meta':'warn'),el('p',date(a.start)+' → '+date(a.end),'meta'));
 if(a.cause)n.append(el('p','Cause : '+a.cause,'meta'));
 if(diag)n.append(el('p',labels[a.reason]||a.reason,attention.has(a.reason)?'warn':a.reason==='accepted'?'good':'meta'));
 else {if(a.timing)n.append(el('p','Période : '+({continuous:'continue',daily:'plages quotidiennes',unconfirmed:'à confirmer'}[a.timing]||a.timing),a.timing==='unconfirmed'?'warn':'meta'));for(const d of a.details||[])n.append(el('p',d,'meta'));}
 const det=el('details','');det.append(el('summary','Données JSON'),el('pre',JSON.stringify(a,null,2)));n.append(det);return n;
}
function list(id,items,empty,diag=false){$(id).replaceChildren(...(items.length?items.map(a=>card(a,diag)):[el('p',empty,'meta')]));}
function paint(){
 const d=feed?.plannedDiagnostics,s=feedState(feed);
 $('state').textContent=({available:'Collecte complète',partial:'Collecte partielle',unknown:'Collecte non confirmée'}[feed?.plannedStatus]||'Collecte non disponible')+(s==='stale'?' · données anciennes':'');
 $('status').textContent=(busy?'Actualisation… · ':'')+'Dernière collecte : '+date(feed?.observedAt)+(problem?' · '+problem:'');
 $('stats').replaceChildren(...[['Incidents',feed?.alerts?.length??'—'],['Annonces publiées',feed?.planned?.length??'—'],['Cartes examinées',d?.cardCount??'—'],['Signaux partiels',d?.skippedCount??'—']].map(([k,v])=>{const n=el('div','','stat');n.append(el('strong',v),el('span',k,'meta'));return n}));
 $('reason').textContent=!d?'Détails non disponibles dans ce rapport : ils apparaîtront après une collecte avec le nouveau collecteur.':[(d.reason?labels[d.reason]||d.reason:''),d.partialSource?'Collecte source signalée partielle (interactions de filtrage incomplètes).':'',d.records?.some(r=>r.reason==='invalid-period')?'Au moins une période invalide.':'',d.records?.some(r=>r.reason==='missing-or-ambiguous-lines')?'Au moins une annonce sans lignes fiables.':''].filter(Boolean).join(' ');
 list('current',feed?.alerts||[],'Aucun incident dans ce rapport.');
 list('planned',feed?.planned||[],'Aucune annonce dans ce rapport.');
 const mode=$('filter').value,records=(d?.records||[]).filter(r=>mode==='all'||(mode==='attention'?attention:excluded).has(r.reason));
 list('diagnostics',records,d?'Aucune carte dans cette catégorie.':'Détails en attente d’une collecte.',true);
}
async function refresh(){if(busy||document.hidden)return;busy=true;paint();const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),10000);try{const url=alertFeedUrl(DATA);$('raw').href=url;const r=await fetch(url,{cache:'no-store',signal:ctrl.signal});if(!r.ok)throw Error('HTTP '+r.status);const next=await r.json();if(feedState(next)==='unavailable')throw Error('Format non reconnu');if(isOlderFeed(next,feed))throw Error('Rapport plus ancien ignoré');feed=next;problem='';}catch(e){problem='Actualisation impossible : '+e.message}finally{clearTimeout(timer);busy=false;paint()}}
$('refresh').onclick=refresh;$('filter').onchange=paint;document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});setInterval(refresh,120000);refresh();
