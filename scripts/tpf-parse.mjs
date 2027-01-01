// Factual identifiers and short incident summaries; no full notice prose.
const zone='Europe/Zurich';
function parts(date){return Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date).map(x=>[x.type,x.value]))}
function localIso(date,h,m){
 if(h>23||m>59)return null;
 const utc=Date.UTC(+date.year,+date.month-1,+date.day,h,m);
 // Match a real Swiss local time; reject ambiguous/nonexistent DST times.
 const hits=[utc-3600000,utc-7200000].filter(t=>{const p=parts(new Date(t));return +p.year===+date.year&&+p.month===+date.month&&+p.day===+date.day&&+p.hour===h&&+p.minute===m});
 return hits.length===1?new Date(hits[0]).toISOString():null;
}
function period(block,observedAt){
 const d=parts(new Date(observedAt));
 const update=block.match(/dernière mise à jour\s*:\s*(\d{2})[./](\d{2})[./](\d{4})/i);
 const time='(\\d{1,2})\\s*[:h]\\s*(\\d{2})';
 const ranges=[...block.matchAll(new RegExp('(?:\\bde\\s+)?'+time+'\\s*(?:à|–|—|-)\\s*'+time,'gi'))];
 const until=[...block.matchAll(new RegExp('jusqu[’\\x27]?(?:à|a)\\s*'+time,'gi'))];
 // A complete local date is independent of the collection day (including New Year).
 const dated=[...block.matchAll(new RegExp('\\bjusqu[’\\x27]au\\s+(\\d{2})[./](\\d{2})[./](\\d{4})\\s*,\\s*'+time+'(?!\\d)','gi'))];
 if(dated.length){
  if(dated.length!==1||ranges.length||until.length)return {start:null,end:null,approximate:false};
  const r=dated[0],end=localIso({day:r[1],month:r[2],year:r[3]},+r[4],+r[5]);
  if(end)return {start:null,end,approximate:/environ|estimé/i.test(block)};
  return {start:null,end:null,approximate:false};
 }
 // Relative clock-only notices are interpreted for the Swiss day of the collection.
 // If an older update is explicit, the referenced day is ambiguous; don't invent dates.
 if(update&&(+update[1]!==+d.day||+update[2]!==+d.month||+update[3]!==+d.year))return {start:null,end:null,approximate:false};
 if(ranges.length===1&&until.length===0){
  const r=ranges[0],start=localIso(d,+r[1],+r[2]),end=localIso(d,+r[3],+r[4]);
  if(start&&end&&Date.parse(end)>Date.parse(start))return {start,end,approximate:/environ|estimé/i.test(block)};
 }
 if(ranges.length===0&&until.length===1){
  const r=until[0];
  // 00:00 in a notice updated later that same day denotes the coming midnight.
  // Without a valid update time, do not assign a day to midnight.
  if(+r[1]===0&&+r[2]===0){
   const stamp=block.match(/dernière mise à jour\s*:\s*\d{2}[./]\d{2}[./]\d{4}\s+(\d{2}):(\d{2})(?::(\d{2}))?/i);
   const updated=stamp&&localIso(d,+stamp[1],+stamp[2]);
   if(!updated||(+stamp[3]||0)>59||(+stamp[1]===0&&+stamp[2]===0&&!(+stamp[3]>0))||Date.parse(updated)+(+stamp[3]||0)*1000>Date.parse(observedAt))return {start:null,end:null,approximate:false};
   const end=localIso(dayShift(d,1),0,0);
   return end?{start:null,end,approximate:/environ|estimé/i.test(block)}:{start:null,end:null,approximate:false};
  }
  const end=localIso(d,+r[1],+r[2]);
  if(end)return {start:null,end,approximate:/environ|estimé/i.test(block)};
 }
 return {start:null,end:null,approximate:false};
}
// Extract a bounded headline from the flattened card, then reformulate known facts.
export function incidentSummary(block){
 const text=String(block).replace(/\bOTTER_LINE_BADGE:[A-Z0-9]+\b/gi,' ').replace(/\s+/g,' ').trim();
 const m=text.match(/(?:^|\s)(?:En cours|À venir|A venir|Prochainement)\s+(.{1,220}?)\s+(?=La restriction\b|(?:La ligne|Les lignes)\s+[A-Z]{0,3}\d{1,4}(?:\s*(?:[,;/]|\bet\b|\bou\b)\s*[A-Z]{0,3}\d{1,4})*\s+(?:est concernée|sont concernées)\b|Dernière mise à jour\b|Veuillez\b|Horaire en ligne\b)/i);
 let headline=m?.[1]?.trim();
 if(!headline)return null;
 headline=headline.replace(/\.$/,'').trim();
 if(headline.length>180||headline.split(/\s+/).length>24)return null;
 // Accessibility restrictions are not train cancellations.
 const access=headline.match(/^(?:L[’']accès|Les accès)\s+((?:à la gare|au quai|aux quais|à l[’']arrêt|à la station|à la halte)\s+.+?)\s+(?:est|sont|sera|seront)\s+(restreints?|limités?|perturbés?|interrompus?|fermés?|impossibles?)$/i);
 if(access){const state=access[2].toLowerCase();const kind=/^(?:ferm|interromp|impossible)/.test(state)?'Accès indisponible':state.startsWith('perturb')?'Accès perturbé':'Accès restreint';return kind+' '+access[1];}
 const accessAfter=headline.match(/^L[’']accès\s+(?:est|sera)\s+(restreint|limité|perturbé|interrompu|fermé|impossible)\s+((?:à la gare|au quai|aux quais|à l[’']arrêt|à la station|à la halte)\s+.+)$/i);
 if(accessAfter)return 'Accès '+accessAfter[1]+' '+accessAfter[2];
 const moved=headline.match(/^L[’']arrêt\s+(.+?)\s+est\s+déplacé(?:\s+(?:en\s+)?direction\s+(.+))?$/i);
 if(moved)return 'Arrêt '+moved[1]+' déplacé'+(moved[2]?' · direction '+moved[2]:'');
 const missing=headline.match(/^L[’']arrêt\s+(.+?)\s+(?:n[’']est pas|n[’']est plus|ne sera pas|est non)\s+desservi(?:\s+(?:en\s+)?direction\s+(.+))?$/i);
 if(missing)return 'Arrêt '+missing[1]+' non desservi'+(missing[2]?' · direction '+missing[2]:'');
 const plural=headline.match(/^Les arrêts\s+(.+?)\s+(?:ne sont pas|ne sont plus|ne seront pas|sont non)\s+desservis(?:\s+(?:en\s+)?direction\s+(.+))?$/i);
 if(plural)return 'Arrêts non desservis : '+plural[1]+(plural[2]?' · direction '+plural[2]:'');
 const movedPlural=headline.match(/^Les arrêts\s+(.+?)\s+sont\s+déplacés$/i);
 if(movedPlural)return 'Arrêts déplacés : '+movedPlural[1];
 const service=headline.match(/^(?:Le service (?:de bus|ferroviaire|de train|de tram|de funiculaires?)|La circulation (?:des bus|des trains|des trams)|Le trafic (?:ferroviaire|des bus|routier))\s*(?:de la ligne\s+([A-Z]{0,3}\d{1,4})\s+)?(?:entre\s+(.+?)\s+)?(?:est|sera)\s+(interrompu[e]?|restreint[e]?|perturbé[e]?|suspendu[e]?)\s*$/i);
 if(service){const state=service[3].toLowerCase();const kind=/^(?:interrompu|suspendu)/.test(state)?'Interruption':state.startsWith('restreint')?'Service restreint':'Trafic perturbé';return kind+(service[1]?' · ligne '+service[1]:'')+(service[2]?' entre '+service[2]:'');}
 const serviceOnLine=headline.match(/^(Le service (?:de bus|ferroviaire|de train|de tram|de funiculaires?)|La circulation (?:des bus|des trains|des trams)|Le trafic ferroviaire)\s+(?:est|sera)\s+(interrompu[e]?|restreint[e]?|perturbé[e]?|suspendu[e]?)\s+sur\s+(la ligne|les lignes)\s+([A-Z0-9 ,;/]+(?:\s+(?:et|ou)\s+[A-Z0-9]+)?)$/i);
 if(serviceOnLine)return serviceOnLine[1].replace(/^(?:Le|La)\s+/,'').replace(/^./,c=>c.toUpperCase())+' '+serviceOnLine[2]+' sur '+serviceOnLine[3]+' '+serviceOnLine[4];
 const serviceAfter=headline.match(/^(?:Le trafic ferroviaire|Le service (?:de bus|ferroviaire|de train|de tram|de funiculaires?)|La circulation (?:des bus|des trains|des trams))\s+(?:est|sera)\s+(interrompu[e]?|restreint[e]?|perturbé[e]?|suspendu[e]?)\s+entre\s+(.+)$/i);
 if(serviceAfter){const funicular=/^Le service de funiculaires?\b/i.test(headline);const state=serviceAfter[1].toLowerCase();const kind=/^(?:interrompu|suspendu)/.test(state)?'Interruption':state.startsWith('restreint')?'Service restreint':'Trafic perturbé';return kind+(funicular?' du funiculaire':'')+' entre '+serviceAfter[2];}
 const area=headline.match(/^(Le service de bus|Le trafic (?:des bus|ferroviaire|routier)|La circulation (?:des bus|des trains))\s+(?:(?:est|sera)\s+(restreint[e]?|perturbé[e]?|interrompu[e]?|suspendu[e]?)\s+((?:dans|au|sur|à|en)\s+.+)|((?:dans|au|sur|à|en)\s+.+?)\s+(?:est|sera)\s+(restreint[e]?|perturbé[e]?|interrompu[e]?|suspendu[e]?))$/i);
 if(area)return area[1].replace(/^(?:Le|La)\s+/i,'').replace(/^./,c=>c.toUpperCase())+' '+(area[2]||area[5])+' '+(area[3]||area[4]);
 // Named services can be described with a named route or a geographic span.
 const namedOut=headline.match(/^(?:Le|La|Les)\s+(.{1,80}?)\s+(?:est|sont|sera|seront)\s+hors[\s‐‑–-]+service(?:\s+entre\s+(.+))?$/i);
 if(namedOut)return namedOut[1].replace(/^./,c=>c.toUpperCase())+' hors service'+(namedOut[2]?' entre '+namedOut[2].replace(/,(?=\S)/g,', '):'');
 const namedBetween=headline.match(/^(?:Le service|L[’']exploitation|La circulation)\s+(?:du\s+|des\s+|de\s+|d[’'])(.+?)\s+entre\s+(.+?)\s+(?:est|sera)\s+(supprimé[e]?|annulé[e]?|interrompu[e]?|suspendu[e]?|arrêté[e]?)$/i);
 if(namedBetween&&!/^(?:bus|train|tram|funiculaires?)\b/i.test(namedBetween[1]))return 'Service '+namedBetween[3].toLowerCase().replace(/e$/,'')+' · '+namedBetween[1]+' entre '+namedBetween[2];
 const named=headline.match(/^(?:Le service|L[’']exploitation|La circulation)\s+(?:du\s+|des\s+|de\s+|d[’'])(.+?)\s+(?:est|sera)\s+(supprimé[e]?|annulé[e]?|interrompu[e]?|suspendu[e]?|arrêté[e]?)\s*(?:entre\s+(.+))?$/i);
 if(named)return 'Service '+named[2].toLowerCase().replace(/e$/,'')+' · '+named[1]+(named[3]?' entre '+named[3]:'');
 const noService=headline.match(/^(?:Le service|L[’']exploitation|La circulation)\s+(?:du\s+|des\s+|de\s+|d[’'])(.+?)\s+(?:n[’']est pas assuré[e]?|ne sera pas assuré[e]?|n[’']a pas lieu)$/i);
 if(noService)return 'Service non assuré · '+noService[1];
 const diversion=headline.match(/^(?:La ligne|Les lignes)\s+(.+?)\s+(?:est déviée|sont déviées|est dévié|sont déviés)(.*)$/i);
 if(diversion)return 'Déviation · '+diversion[1]+(diversion[2]||'');
 if(/^(?:Déviation|Suppression|Interruption|Service restreint|Trafic perturbé|Arrêt déplacé|Arrêt non desservi|Circulation interrompue|Travaux|Retards|Bus de remplacement|Remplacement par bus)\b/i.test(headline)&&!/\b(?:veuillez|cliquez|consultez|merci)\b/i.test(headline))return headline;
 return null;
}

// Extract only bounded cause labels and recognizable factual travel instructions.
function noticeCause(block){
 const m=String(block).match(/\bcause\s*:\s*(.{1,100}?)(?=\s*(?:\n|OTTER_LINE_BADGE:|\bEn cours\b|\bÀ venir\b|\bA venir\b|\bProchainement\b|\bLa restriction\b|\bLes? lignes?\b|\bL[’']arrêt\b|\bLe service\b|$))/i);
 const raw=m?.[1]?.trim().replace(/[.]+$/,'');
 if(!raw)return 'Perturbation annoncée';
 if(/^(?:une\s+)?manifestation\b/i.test(raw))return 'Manifestation';
 if(/^(?:des\s+)?travaux\b/i.test(raw))return 'Travaux';
 if(/^(?:(?:un|une|des)\s+)?(?:dérangement|perturbation|incident|problème|panne)\s+(?:d[’']exploitation|de l[’']exploitation)\b/i.test(raw))return 'Perturbation d’exploitation';
 if(!/^[\p{L}][\p{L}\p{M}\s’'(),/-]{1,79}$/u.test(raw))return 'Perturbation annoncée';
 return raw.charAt(0).toUpperCase()+raw.slice(1);
}
// These lines are travel alternatives, not evidence of disrupted lines.
// Keep the advised journey: a replacement may cover only part of the route.
function alternativePattern(){
 return /\bLes voyageurs\s+([\s\S]{1,180}?)\s+(?:utilisent|doivent utiliser|peuvent utiliser|empruntent|doivent emprunter|peuvent emprunter)\s+(la ligne|les lignes)\s+([A-Z]{0,3}\d{1,4}(?:\s*(?:[,;/]|\bet\b|\bou\b)\s*[A-Z]{0,3}\d{1,4})*)(?![\w:])(?=[ \t]*(?:[.!?](?=\s|$)|\r?\n|$)|\s+Plus d[’']informations\b|\s+Horaire en ligne\b)/gi;
}
function travelDetails(block,current=false){
 const s=String(block).replace(/\s+/g,' ');
 const details=[];
 for(const m of String(block).matchAll(alternativePattern())){
  const journey=m[1].replace(/\s+/g,' ').replace(/,(?=\S)/g,', ').trim();
  const lines=m[3].replace(/\s+/g,' ').trim();
  details.push('Alternative pour '+journey+' : '+(m[2].toLowerCase()==='la ligne'?'ligne ':'lignes ')+lines+'.');
 }
 const provisional=s.match(/Veuillez vous rendre à l[’']arrêt provisoire\s+(.{1,160}?)(?=\s*(?:\.\s|$|Horaire\b|OTTER_LINE_BADGE:))/i);
 if(provisional)details.push('Arrêt provisoire : '+provisional[1].trim().replace(/\.$/,''));
 // An existing stop recommended instead of a skipped stop is not necessarily provisional.
 const recommended=s.match(/Veuillez vous rendre à l[’']arrêt\s+(?!provisoire\b)(.{1,160}?)(?=\s*(?:\.\s|$|Horaire\b|OTTER_LINE_BADGE:|La ligne\b|Les lignes\b))/i);
 if(recommended)details.push('Arrêt conseillé : '+recommended[1].trim().replace(/\.$/,''));
 const served=s.match(/\bLa ligne\s+([A-Z]{0,3}\d{1,4})\s+(?:est|sera)\s+déviée et dessert exceptionnellement\s+(.{1,160}?)(?=\s*(?:\.\s|$|Horaire\b|OTTER_LINE_BADGE:|La restriction\b|Veuillez\b|La ligne\b|Les lignes\b))/i);
 if(served)details.push('Ligne '+served[1].toUpperCase()+' déviée · desserte exceptionnelle : '+served[2].trim().replace(/\.$/,''));
 const impossible=s.match(/Il n[’']est actuellement pas possible de voyager entre\s+(.{1,180}?)(?=\s*(?:\.\s|$|Malgré\s+la\s+réouverture\b|Ligne\s+[A-Z]{0,3}\d+\s*:|Horaire\b|OTTER_LINE_BADGE:))/i);
 if(impossible)details.push('Trajet impossible entre '+impossible[1].trim().replace(/\.$/,''));
 if(/\bcircule selon un horaire modifié(?=\s|[.,;:!?]|$)/i.test(s))details.push('Horaire modifié.');
 if(/\bretards et suppressions à prévoir\b/i.test(s)&&!/\b(?:pas de|aucuns?)\s+retards et suppressions à prévoir\b/i.test(s))details.push('Retards et suppressions à prévoir.');
 else if(/\b(?:quelques|des|certains)\s+retards\b.{0,65}?\b(?:possibles|à prévoir|peuvent survenir)\b|\bretards ponctuels\b/i.test(s))details.push('Retards possibles.');
 // Recognize explicit stand-alone warnings without inferring actual cancellations.
 // Keep the existing combined warning; support the source's separated wording.
 const raw=String(block);
 if(!details.includes('Retards et suppressions à prévoir.')){
  if(/(?:^|[\r\n.!?]\s*|\bligne de contact\s+)(?:Des\s+)?Retards à prévoir(?=\s*(?:[.!?](?=\s|$)|\r?\n|$)|\s+(?:Des bus de remplacement|Suppressions à prévoir|Les lignes|La restriction|Dernière mise à jour)\b)/i.test(raw)&&!details.includes('Retards possibles.'))details.push('Retards à prévoir.');
  if(/(?:^|[\r\n.!?]\s*|\bligne de contact\s+|\bretards à prévoir\s+)(?:Des\s+)?Suppressions à prévoir(?=\s*(?:[.!?](?=\s|$)|\r?\n|$)|\s+(?:Des bus de remplacement|Les lignes|La restriction|Dernière mise à jour)\b)/i.test(raw))details.push('Suppressions à prévoir.');
 }
 // Capture a replacement service only when the wording is affirmative; a stated
 // route is preserved as written and is not generalized to an entire line.
 const evPrefix='(?:^|[\\r\\n.!?]\\s*|\\b(?:retards et suppressions|retards|suppressions) à prévoir\\s+)';
 const evEnd='(?=\\s*(?:[.!?](?=\\s|$)|\\r?\\n|$)|\\s+(?:Durée de la perturbation|Dernière mise à jour|Les lignes|Les correspondances|Horaire en ligne|La restriction|Toutes informations|Veuillez)\\b)';
 const evSubject='(?:Des|Les) bus de remplacement(?:\\s*\\(EV\\))?\\s+circulent';
 const scoped=raw.match(new RegExp(evPrefix+evSubject+'\\s+entre\\s+([^\\r\\n]{1,160}?\\s+et\\s+[^\\r\\n]{1,160}?)'+evEnd,'i'));
 if(scoped)details.push('Bus de remplacement : '+scoped[1].trim().replace(/\s+/g,' ').replace(/\.$/,'')+'.');
 else if(new RegExp(evPrefix+evSubject+evEnd,'i').test(raw))details.push('Des bus de remplacement circulent.');
 // Only explicit current-notice advice, not the generic legal disclaimer.
 if(current&&/(?:^|[\r\n.!?]\s*|\bsont concernées\.\s*)(?:Les\s+)?correspondances ne sont pas garanties(?=\s*(?:[.!?](?=\s|$)|\r?\n|$)|\s+(?:La restriction|Horaire en ligne|Toutes informations|Dernière mise à jour)\b)/i.test(raw))details.push('Correspondances non garanties.');
 if(current&&/(?:^|[\r\n.!?]\s*|\bcorrespondances ne sont pas garanties\s+)(?:L[’']\s*)?Horaire en ligne adapté(?=\s*(?:[.!?](?=\s|$)|\r?\n|$)|\s+(?:La restriction|Toutes informations|Dernière mise à jour)\b)/i.test(raw))details.push('Horaire en ligne adapté.');
 if(/\b(?:respecter|suivre|observer|tenir compte de|se conformer à)\s+la signalisation\b|\bsignalisation\s+(?:sur place|en place)\b/i.test(s))details.push('Respecter la signalisation sur place.');
 if(/\b(?:marquages?|bandes?|lignes?)\s+(?:au sol|de guidage|tactiles?).{0,150}\b(?:malvoyant(?:e)?s?|déficien(?:t|te)s?\s+visuel(?:le)?s?)\b/i.test(s)&&/\b(?:pas encore adapté|pas adapté|non adapté|pas encore en place)/i.test(s))details.push('Marquage de guidage des personnes malvoyantes pas encore adapté.');
 const stopped=s.match(/\b(?:La ligne|Les lignes)\s+([A-Z]{0,3}\d{1,4}(?:\s*(?:[,;/]|\bet\b|\bou\b)\s*[A-Z]{0,3}\d{1,4})*)\s+(?:ne circule(?:nt)? pas|ne circuler(?:a|ont) pas|est supprimée|sont supprimées)\b/i);
 if(stopped)details.push('Service non assuré : '+stopped[1]+'.');
 if(/\b(?:veuillez|merci de)\s+(?:utiliser|emprunter)\s+(?:les\s+)?(?:liaisons|relations|correspondances|connexions)\s+existantes\b/i.test(s))details.push('Utiliser les liaisons existantes.');
 return details;
}

function notice(block,observedAt,i,current=false,boundedPlanned=false){
 const token='(?:[A-Z]{0,3}\\d{1,4}|F)';
 const pattern=new RegExp('\\blignes?\\s*(?:n(?:°|º|o)\\s*)?('+token+'(?:(?:\\s*[,;/]\\s*|\\s+(?:et|ou)\\s+|[ \\t]+)'+token+')*)(?![\\w:])','gi');
 const canonical=s=>s.toUpperCase()==='F'?'2030':s.toUpperCase();
 const scopeBlock=block.replace(alternativePattern(),'\n');
 const allMatches=[...scopeBlock.matchAll(pattern)];
 // An explicit affected-line statement is stronger than incidental route advice.
 const affected=allMatches.filter(m=>/^\s+(?:est concernée|sont concernées|est concerné|sont concernés)\b/i.test(scopeBlock.slice(m.index+m[0].length)));
 const groups=(affected.length?affected:allMatches).map(m=>m[1].split(/\s*[,;/]\s*|\s+(?:et|ou)\s+|[ \t]+/i).map(canonical).filter(s=>/^[A-Z]{0,3}\d{1,4}$/.test(s)).sort());
 const distinct=new Set(groups.map(g=>JSON.stringify([...new Set(g)])));
 // Different scopes in an unseparated notice are ambiguous: show only a general warning.
 let lines=distinct.size===1?[...new Set(groups[0])].sort((a,b)=>a.localeCompare(b,'fr',{numeric:true})):[];
 // Use image identifiers only inside a bounded current or planned notice.
 // Explicit prose takes precedence; conflicting prose stays ambiguous.
 if(distinct.size===0&&(current?/dernière mise à jour\s*:/i.test(block):boundedPlanned||/^\s*Du\s*:/i.test(block)&&/\bAu\s*:/i.test(block))){
  // Planned blocks may be flattened by the browser collector.
  lines=[...new Set([...block.matchAll(/(?:^|\s)OTTER_LINE_BADGE:([A-Z]{0,3}\d{1,4}|F)(?=\s|$)/gi)].map(m=>canonical(m[1])))].sort((a,b)=>a.localeCompare(b,'fr',{numeric:true}));
 }
 let summary=incidentSummary(block);
 if(current&&!summary){
  // Current incidents may omit the planned-notice status heading.
  const heading=block.match(/(?:^|\n)\s*((?:Le trafic ferroviaire|Le service (?:de bus|ferroviaire|de train|de tram|de funiculaires?)|La circulation (?:des bus|des trains|des trams))\s+[^.\n]{1,180}\.)/i);
  if(heading)summary=incidentSummary('En cours '+heading[1]+' La restriction dure');
 }
 return {id:'tpf-current-'+i,lines,title:'Perturbation signalée sur le réseau TPF',summary,cause:noticeCause(block),details:travelDetails(block,current),...period(block,observedAt)};
}
function parseCurrent(text,observedAt=new Date().toISOString()){
 const clean=String(text).split(/\r?\n/).map(s=>s.replace(/\s+/g,' ').trim()).filter(Boolean);
 const begin=clean.findIndex(s=>/^info trafic$/i.test(s));
 const finish=clean.findIndex((s,i)=>i>begin&&/^travaux et manifestations$/i.test(s));
 const base={version:1,observedAt,status:'unknown',alerts:[],coverage:'current-only'};
 if(begin<0||finish<0||!Number.isFinite(Date.parse(observedAt)))return base;
 const section=clean.slice(begin+1,finish).join('\n');
 const no=/aucune perturbation sur le réseau TPF/i.test(section);
 const active=/perturbations en cours sur le réseau TPF/i.test(section);
 if(no&&!active)return {...base,status:'clear'};
 if(!active)return base;
 // Each actual TPF notice in the observed examples ends with its update timestamp.
 const blocks=[];let offset=0;
 for(const m of section.matchAll(/dernière mise à jour\s*:\s*\d{2}[./]\d{2}[./]\d{4}\s+\d{2}:\d{2}(?::\d{2})?/gi)){
  const end=m.index+m[0].length;blocks.push(section.slice(offset,end));offset=end;
 }
 const rest=section.slice(offset).trim();if(rest)blocks.push(rest);
 return {...base,status:'active',alerts:(blocks.length?blocks:[section]).map((b,i)=>notice(b,observedAt,i,true))};
}

const dateField='(\\d{2})[./](\\d{2})[./](\\d{4})\\s*[-–—,]\\s*(\\d{1,2})[:h](\\d{2})';
function field(m,at){return localIso({day:m[at],month:m[at+1],year:m[at+2]},+m[at+3],+m[at+4])}
function dayShift(p,n){const d=new Date(Date.UTC(+p.year,+p.month-1,+p.day+n));return {year:d.getUTCFullYear(),month:d.getUTCMonth()+1,day:d.getUTCDate()}}
export function parsePlanned(text,observedAt){
 const now=Date.parse(observedAt),horizon=now+48.5*3600000;
 const section=String(text).split(/travaux et manifestations/i).at(-1);
 const details=section.match(/informations détaillées/i);
 if(!details||!Number.isFinite(now))return {plannedStatus:'unknown',planned:[],plannedDiagnostics:{reason:'missing-section-or-invalid-time',records:[]}};
 const body=section.slice(details.index+details[0].length).split(/questions fréquemment posées/i)[0];
 const dateStart=new RegExp('\\bDu\\s*:\\s*'+dateField,'gi');
 const bounded=/OTTER_BOUNDED_CARDS/.test(String(text));
 const starts=[...body.matchAll(dateStart)];
 // Live collectors explicitly bracket each DOM card, including leading images.
 // Never fall back to date-only splitting when the live markup is unrecognized.
 const blocks=bounded?[...body.matchAll(/OTTER_CARD_START((?:(?!OTTER_CARD_START|OTTER_CARD_END)[\s\S])*)OTTER_CARD_END/g)].map(m=>m[1]):starts.map((m,i)=>body.slice(m.index,starts[i+1]?.index??body.length));
 const brokenBounds=bounded&&((body.match(/OTTER_CARD_START/g)||[]).length!==blocks.length||(body.match(/OTTER_CARD_END/g)||[]).length!==blocks.length||starts.length!==blocks.reduce((n,b)=>n+[...b.matchAll(dateStart)].length,0));
 const found=new Map();const records=[];const partialSource=/OTTER_PARTIAL_COVERAGE/.test(body)||brokenBounds;let skipped=partialSource?1:0;
 for(let i=0;i<blocks.length;i++){
  const block=blocks[i],dates=[...block.matchAll(dateStart)];
  const ends=[...block.matchAll(new RegExp('\\bAu\\s*:\\s*'+dateField,'gi'))];
  const start=dates.length===1?field(dates[0],1):null,end=ends.length===1?field(ends[0],1):null;
  if(!start||!end||Date.parse(end)<=Date.parse(start)){skipped++;records.push({id:'tpf-planned-'+i,start,end,lines:[],reason:'invalid-period'});continue}
  const a=Date.parse(start),b=Date.parse(end);
  if(b<=now||a>horizon){records.push({id:'tpf-planned-'+i,start,end,lines:[],reason:b<=now?'expired':'outside-horizon'});continue;}
  const lines=notice(block,observedAt,i,false,bounded).lines;
  if(!lines.length)skipped++;
  const cause=noticeCause(block),details=travelDetails(block);
  let windows=[],timing='unconfirmed';
  const repeat=block.match(/toujours\s+de\s+(\d{1,2})[:h](\d{2})\s*à\s*(\d{1,2})[:h](\d{2})/i);
  const restricted=/uniquement|sauf|les nuits|les lundis|les mardis|les mercredis|les jeudis|les vendredis|les samedis|les dimanches|jours ouvrables|week.end|du lundi|de lundi|chaque nuit|chaque jour/i.test(block);
  if(repeat&&!restricted){
   const h=+repeat[1],min=+repeat[2],eh=+repeat[3],em=+repeat[4];
   if(h<24&&eh<24&&min<60&&em<60&&h*60+min!==eh*60+em){
    const day=parts(new Date(Math.max(now,a)));
    for(let n=-1;n<=4;n++){
     const p=dayShift(day,n),q=dayShift(p,eh*60+em<h*60+min?1:0);
     const s=Date.parse(localIso(p,h,min)),t=Date.parse(localIso(q,eh,em));
     const lo=Math.max(a,s),hi=Math.min(b,t);
     if(Number.isFinite(lo)&&Number.isFinite(hi)&&hi>lo&&hi>now&&lo<=horizon)windows.push({start:new Date(lo).toISOString(),end:new Date(hi).toISOString()});
    }
    timing='daily';
   }
  }else if(!restricted&&!repeat){
   // Only assert a continuous interval when the prose explicitly confirms it,
   // or the two bounds are on the same Swiss calendar day.
   const pa=parts(new Date(a)),pb=parts(new Date(b));
   const sameDay=pa.year===pb.year&&pa.month===pb.month&&pa.day===pb.day;
   const continuous=/la restriction dure du\s+\d{2}[./]\d{2}[./]\d{4}\s*,\s*\d{1,2}:\d{2}\s+au\s+\d{2}[./]\d{2}[./]\d{4}\s*,\s*\d{1,2}:\d{2}\s*\./i.test(block);
   const until=block.match(/\bla restriction dure jusqu[’']au\s+(\d{2})[./](\d{2})[./](\d{4})\s*,\s*(\d{1,2}):(\d{2})\s*\./i);
   const confirmedEnd=until&&field(until,1)===end&&/\bEn cours\b/i.test(block)&&a<=now&&now<b;
   const otherTiming=/\b(?:de|entre)\s+\d{1,2}[:h]\d{2}\s*(?:à|et|–|-)\s*\d{1,2}[:h]\d{2}|\b(?:certains jours|par intermittence|en soirée|en journée|horaires variables)\b/i.test(block);
   if(sameDay||continuous||(confirmedEnd&&!otherTiming)){windows=[{start,end}];timing='continuous'}
  }
  if(timing==='daily'&&!windows.length){records.push({id:'tpf-planned-'+i,start,end,lines,reason:'no-window'});continue;}
  const summary=incidentSummary(block);
  const key=JSON.stringify([lines,start,end,cause,timing,windows,summary,details]);
  const duplicate=found.has(key);records.push({id:'tpf-planned-'+i,start,end,lines,cause,summary,timing,reason:!lines.length?'missing-or-ambiguous-lines':duplicate?'duplicate':timing==='unconfirmed'?'unconfirmed-timing':'accepted'});
  found.set(key,{id:'tpf-planned-'+i,lines,start,end,cause,timing,windows,summary,details});
 }
 return {plannedStatus:blocks.length?(skipped?'partial':'available'):'unknown',planned:[...found.values()].sort((a,b)=>Date.parse(a.start)-Date.parse(b.start)),plannedDiagnostics:{reason:blocks.length?null:'no-dated-cards',partialSource,cardCount:blocks.length,skippedCount:skipped,records}};
}
export function parseTpfText(text,observedAt=new Date().toISOString()){
 return {...parseCurrent(text,observedAt),...parsePlanned(text,observedAt),coverage:'current-and-planned-48h'};
}
