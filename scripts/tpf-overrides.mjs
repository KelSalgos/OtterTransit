// Corrections are bound to exact source facts, not unstable card IDs.
export function sourceKey(kind,a){
 const x=a.manualOriginal||a;
 return JSON.stringify([kind,[...(x.lines||[])].sort(),x.start??null,x.end??null,x.summary??null,x.cause??null,x.timing??null]);
}
const DAY=86400000;
function iso(v){if(typeof v!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(v)||!Number.isFinite(Date.parse(v)))throw Error('Date ISO avec fuseau requise');return new Date(v).toISOString()}
function txt(v,max){if(typeof v!=='string'||v.length>max)throw Error('Texte invalide ou trop long');return v.trim()}
export function validateCorrection(kind,input,now=Date.now()){
 if(!['current','planned'].includes(kind)||!input||typeof input!=='object')throw Error('Type invalide');
 if(!Array.isArray(input.lines)||!input.lines.length||input.lines.length>50)throw Error('Indiquer au moins une ligne');
 const lines=[...new Set(input.lines.map(l=>txt(l,10).toUpperCase()).map(l=>l==='F'?'2030':l))];
 if(lines.some(l=>!/^[A-Z]{0,3}\d{1,4}$/.test(l)))throw Error('Numéro de ligne invalide');
 const start=kind==='current'&&!input.start?null:iso(input.start),end=kind==='current'&&!input.end?null:iso(input.end);
 if(start&&end&&Date.parse(end)<=Date.parse(start))throw Error('Fin avant début');
 const expiresAt=iso(input.expiresAt);
 if(Date.parse(expiresAt)<=now||Date.parse(expiresAt)>now+7*DAY)throw Error('Expiration : entre maintenant et 7 jours');
 if(end&&Date.parse(expiresAt)>Date.parse(end))throw Error('Expiration après la fin de l’annonce');
 if(!Array.isArray(input.details)||input.details.length>12)throw Error('Détails invalides');
 const patch={lines,summary:txt(input.summary,180)||null,cause:txt(input.cause,100)||'Perturbation annoncée',details:input.details.map(x=>txt(x,250)).filter(Boolean),start,end};
 if(kind==='planned'){
  if(!['continuous','unconfirmed','daily'].includes(input.timing))throw Error('Période invalide');
  patch.timing=input.timing;patch.windows=[];
  if(input.timing==='continuous')patch.windows=[{start,end}];
  if(input.timing==='daily'){
   if(!Array.isArray(input.windows)||!input.windows.length||input.windows.length>32)throw Error('Indiquer les plages explicites (32 max.)');
   patch.windows=input.windows.map(w=>({start:iso(w.start),end:iso(w.end)})).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
   for(const [i,w] of patch.windows.entries())if(Date.parse(w.start)<Date.parse(start)||Date.parse(w.end)>Date.parse(end)||Date.parse(w.end)<=Date.parse(w.start)||(i&&Date.parse(w.start)<Date.parse(patch.windows[i-1].end)))throw Error('Plages hors période, inversées ou superposées');
   if(Date.parse(expiresAt)>Date.parse(patch.windows.at(-1).end))throw Error('Expiration après la dernière plage');
  }
 }
 return {patch,expiresAt};
}
export function applyCorrections(feed,config,now=Date.now()){
 const rules=Array.isArray(config?.rules)?config.rules:[],applied=[];
 for(const [kind,list] of [['current',feed.alerts||[]],['planned',feed.planned||[]]]){
  const keys=list.map(a=>sourceKey(kind,a));
  for(let i=0;i<list.length;i++){
   const a=list[i],key=keys[i],matches=rules.filter(r=>r.key===key&&r.kind===kind&&Date.parse(r.expiresAt)>now);
   if(matches.length!==1||keys.filter(k=>k===key).length!==1)continue;
   const r=matches[0];
   try{
    const {patch}=validateCorrection(kind,{...r.patch,expiresAt:r.expiresAt},now);
    const original={...a};delete original.manualOriginal;delete original.manualCorrection;
    list[i]={...a,...patch,manualOriginal:original,manualCorrection:{savedAt:r.savedAt,expiresAt:r.expiresAt}};
    applied.push({kind,id:a.id,key});
   }catch{/* Invalid overrides never replace source data. */}
  }
 }
 feed.manualCorrections={applied:applied.length};
 return feed;
}
