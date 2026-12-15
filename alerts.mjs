import {SOURCE,feedState,matchingAlerts,plannedWithin,trafficBrief,trafficBriefTone,alertFeedUrl,isOlderFeed} from './alerts-core.mjs';
const DATA='https://raw.githubusercontent.com/KelSalgos/OtterTransit/traffic-data/alerts.json';
let feed=null,loading=false,failed=false;
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e};
const when=x=>new Intl.DateTimeFormat('fr-CH',{timeZone:'Europe/Zurich',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(x));
export function alertsFor(trip){return matchingAlerts(feed,trip)}
function periodLabel(a){const start=Number.isFinite(Date.parse(a.start)),end=Number.isFinite(Date.parse(a.end));return start&&end?when(a.start)+' – '+when(a.end)+(a.approximate?' (estimé)':''):end?'Jusqu’à '+when(a.end)+(a.approximate?' environ':''):'Période non déterminée automatiquement'}
export function appendAlert(node,trip){const alerts=alertsFor(trip);if(!alerts.length)return;const n=alerts.length;const badge=el('div','⚠ '+n+' perturbation'+(n>1?'s':'')+' sur la ligne · voir Trafic','traffic-badge');node.append(badge);for(const a of alerts.slice(0,2)){const label=a.summary||a.cause||'Perturbation signalée';const times=a.timing==='daily'?a.windows.filter(w=>trip.start<Date.parse(w.end)&&(trip.end??trip.start)>=Date.parse(w.start)).map(periodLabel).join(' / '):periodLabel(a);const p=el('div',label+(times?' · '+times:''),'meta');p.style.marginTop='3px';node.append(p)}if(n>2)node.append(el('div','+'+(n-2)+' autre(s) dans Trafic','meta'))}
function paint(){const state=feedState(feed),planned=plannedWithin(feed),root=$('trafficAlerts'),status=$('trafficStatus'),brief=$('trafficBrief');root.replaceChildren();let message=state==='active'?'Perturbation en cours annoncée par les TPF.':state==='clear'?'Aucune perturbation en cours annoncée lors de la collecte.':state==='stale'?'Données trop anciennes : associations désactivées.':state==='unknown'?'Source consultée mais informations non interprétables.':'Collecte TPF non disponible.';
if(loading&&!feed)message='Chargement des infos TPF…';
if(failed)message+=' Dernière actualisation impossible.';
status.textContent=message+(feed?.observedAt&&Number.isFinite(Date.parse(feed.observedAt))?' · Collecte '+when(feed.observedAt):'');
brief.textContent=trafficBrief(feed);
const tone=trafficBriefTone(feed);
brief.classList.toggle('traffic-active',tone==='active');
brief.classList.toggle('traffic-clear',tone==='clear');
if(state==='active')for(const a of feed.alerts){const card=el('article','', 'traffic-card');card.append(el('strong',a.summary||'Perturbation en cours — TPF'));if(a.cause&&a.cause!=='Perturbation annoncée')card.append(el('p','Cause : '+a.cause,'meta'));for(const d of a.details||[])card.append(el('p',d,'meta'));card.append(el('p',a.lines?.length?'Lignes explicitement citées : '+a.lines.join(', '):'Lignes non identifiées automatiquement.','meta'),el('p',periodLabel(a),'meta'),el('p','Consulte l’annonce officielle pour confirmer la période, les directions et les arrêts.','meta'));root.append(card)}
root.append(el('h3','Travaux et manifestations · 48 prochaines heures'));if(['stale','unavailable'].includes(state)||!['available','partial'].includes(feed?.plannedStatus))root.append(el('p','Collecte des annonces planifiées non confirmée. Consulte le site TPF.','meta'));else if(feed.plannedStatus==='partial')root.append(el('p','Collecte partielle : certaines annonces restent à vérifier.','meta'));if(!planned.length&&feed?.plannedStatus==='available'&&!['stale','unavailable'].includes(state))root.append(el('p','Aucune annonce identifiée dans les prochaines 48 heures.','meta'));for(const a of planned){const card=el('article','','traffic-card');card.append(el('strong',a.summary||a.cause),el('p',a.summary&&a.cause&&a.cause!=='Perturbation annoncée'?'Cause : '+a.cause:'','meta'),el('p',a.lines?.length?'Lignes : '+a.lines.join(', '):'Lignes non identifiées','meta'),el('p',periodLabel(a),'meta'));for(const d of a.details||[])card.append(el('p',d,'meta'));if(a.timing==='daily')for(const w of a.windows.filter(w=>Date.parse(w.end)>Date.now()&&Date.parse(w.start)<=Date.now()+48*3600000))card.append(el('p',when(w.start)+' – '+when(w.end),'meta'));if(a.timing==='unconfirmed')card.append(el('p','Jours ou plages exactes à confirmer sur le site officiel. Pas d’association automatique.','meta'));root.append(card)}
}
export async function refreshAlerts(){if(loading||document.hidden)return;loading=true;paint();const c=new AbortController(),timer=setTimeout(()=>c.abort(),10000);try{const r=await fetch(alertFeedUrl(DATA),{cache:'no-store',signal:c.signal});if(!r.ok)throw Error('HTTP '+r.status);const d=await r.json();if(feedState(d)==='unavailable')throw Error('Format');if(isOlderFeed(d,feed))throw Error('Older snapshot');feed=d;failed=false}catch{failed=true}finally{clearTimeout(timer);loading=false;paint();document.dispatchEvent(new CustomEvent('otter:alerts'))}}
$('trafficRefresh').onclick=refreshAlerts;
$('trafficBrief').onclick=()=>$('tabTraffic').click();
paint();refreshAlerts();
setInterval(()=>{if(!document.hidden)refreshAlerts()},120000);
let last=feedState(feed);
setInterval(()=>{const state=feedState(feed);if(state!==last){last=state;paint();document.dispatchEvent(new CustomEvent('otter:alerts'))}else if(!document.hidden)paint()},15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshAlerts()});
