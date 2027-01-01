import assert from 'node:assert/strict';
import {parseTpfText,incidentSummary} from './scripts/tpf-parse.mjs';
import {matchingAlerts,feedState,isTPF} from './alerts-core.mjs';
const now=Date.parse('2026-11-27T17:00:00+01:00'),at=new Date(now).toISOString();
const fixture='Info trafic\nPerturbations en cours sur le réseau TPF\nService restreint lignes 1, 2, 6 et 11.\nTravaux et manifestations\nligne 9';
const data=parseTpfText(fixture,at);
assert.deepEqual(data.alerts[0].lines,['1','2','6','11']);
assert.equal(parseTpfText('Info trafic\nAucune perturbation sur le réseau TPF\nTravaux et manifestations',at).status,'clear');
assert.equal(parseTpfText('Navigation uniquement',at).status,'unknown');
assert.equal(parseTpfText('Info trafic\nPerturbations en cours sur le réseau TPF\nIncident non précisé\nTravaux et manifestations',at).alerts[0].lines.length,0);
const trip={operator:'TPF',line:'B 2',start:now+5*60000,end:now+15*60000};
assert.equal(matchingAlerts(data,trip,now).length,1);
assert.equal(matchingAlerts(data,{...trip,operator:'TL'},now).length,0);
assert.equal(matchingAlerts(data,{...trip,line:'12'},now).length,0);
assert.equal(matchingAlerts(data,{...trip,start:now+86400000,end:now+86500000},now).length,0);
assert.equal(matchingAlerts(data,trip,now+31*60000).length,0);
assert.equal(feedState(data,now+31*60000),'stale');
assert.equal(isTPF('Transports publics fribourgeois (TPF)'),true);
assert.equal(isTPF(''),false);
console.log('TPF alert tests OK');

const today='Info trafic\nPerturbations en cours sur le réseau TPF\n14h00 à 19h00 - lignes 1 2 3 5 6 7 8 9 11\nTravaux et manifestations';
const timed=parseTpfText(today,at);
assert.deepEqual(timed.alerts[0].lines,['1','2','3','5','6','7','8','9','11']);
assert.equal(timed.alerts[0].start,'2026-11-27T13:00:00.000Z');
assert.equal(timed.alerts[0].end,'2026-11-27T18:00:00.000Z');
assert.equal(matchingAlerts(timed,{...trip,start:Date.parse('2026-11-27T13:45:00+01:00'),end:Date.parse('2026-11-27T13:45:00+01:00')},now).length,0);
assert.equal(matchingAlerts(timed,{...trip,start:Date.parse('2026-11-27T19:15:00+01:00'),end:Date.parse('2026-11-27T19:15:00+01:00')},now).length,0);
assert.equal(matchingAlerts(timed,{...trip,start:Date.parse('2026-11-27T18:55:00+01:00'),end:Date.parse('2026-11-27T18:55:00+01:00')},now).length,1);
const separate=parseTpfText('Info trafic\nPerturbations en cours sur le réseau TPF\nLes lignes RE2 et RE3 sont concernées.\nLa restriction dure jusqu’à 19:00 environ.\nDernière mise à jour : 27.11.2026 16:58:32\nLes lignes S50 et S51 sont concernées.\nLa restriction dure jusqu’à 20:00 environ.\nDernière mise à jour : 27.11.2026 16:59:32\nTravaux et manifestations',at);
assert.deepEqual(separate.alerts.map(x=>x.lines),[['RE2','RE3'],['S50','S51']]);
assert.equal(separate.alerts[0].start,null);
assert.equal(separate.alerts[0].end,'2026-11-27T18:00:00.000Z');
assert.equal(separate.alerts[1].end,'2026-11-27T19:00:00.000Z');
assert.equal(separate.alerts[0].approximate,true);
assert.equal(matchingAlerts(separate,{operator:'TPF',line:'RE2',start:Date.parse('2026-11-27T19:30:00+01:00')},now).length,0);
console.log('TPF period tests OK');

const plannedFixture='Info trafic\nAucune perturbation sur le réseau TPF\nTravaux et manifestations\nInformations détaillées\nDu : 28.11.2026 - 04:00\nAu : 30.11.2026 - 02:00\nCause: travaux\nLa restriction dure du 28.11.2026, 04:00 au 30.11.2026, 02:00.\nLes lignes RE2 et RE3 sont concernées.\nDu : 26.11.2026 - 17:00\nAu : 04.12.2026 - 05:30\nCause: travaux\nLa restriction dure du 26.11.2026 au 04.12.2026, toujours de 17:00 à 05:30.\nLes lignes 9 sont concernées.\nDu : 05.12.2026 - 05:00\nAu : 05.12.2026 - 21:00\nCause: une manifestation\nLes lignes 2 et 6 sont concernées.';
const pd=parseTpfText(plannedFixture,at);
assert.equal(pd.status,'clear');assert.equal(pd.plannedStatus,'available');assert.equal(pd.planned.length,2);
const atTime=s=>Date.parse('2026-11-'+s+':00+01:00');
assert.equal(matchingAlerts(pd,{operator:'TPF',line:'RE2',start:atTime('28T04:30')},now).length,1);
assert.equal(matchingAlerts(pd,{operator:'TPF',line:'9',start:atTime('28T12:00')},now).length,0);
assert.equal(matchingAlerts(pd,{operator:'TPF',line:'9',start:atTime('28T18:00')},now).length,1);
assert.equal(matchingAlerts(pd,{operator:'TPF',line:'9',start:atTime('28T02:00')},now).length,1);
assert.equal(matchingAlerts(pd,{operator:'TL',line:'9',start:atTime('28T18:00')},now).length,0);
assert.equal(parseTpfText('Info trafic\nAucune perturbation sur le réseau TPF\nTravaux et manifestations',at).plannedStatus,'unknown');
console.log('TPF planned 48h tests OK');

const userFixture='Info trafic\nAucune perturbation sur le réseau TPF\nTravaux et manifestations\nInformations détaillées\nDu : 27.08.2026 - 05:00\nAu : 10.07.2027 - 18:00\nCause: travaux\nEn cours\nLa restriction dure du 27.08.2026, 05:00 au 10.07.2027, 18:00.\nLa ligne 336 est concernée.\nDu : 26.03.2026 - 05:00\nAu : 18.12.2026 - 17:00\nCause: travaux\nEn cours\nLa restriction dure du 26.03.2026, 05:00 au 18.12.2026, 17:00.\nLes lignes 336, 471 et N25 sont concernées.';
const userData=parseTpfText(userFixture,at);
assert.equal(userData.plannedStatus,'available');
assert.equal(matchingAlerts(userData,{operator:'TPF',line:'B 336',start:atTime('27T22:08'),end:atTime('27T23:06')},now).length,2);
assert.equal(matchingAlerts(userData,{operator:'TPF',line:'B 337',start:atTime('27T22:08'),end:atTime('27T23:06')},now).length,0);
assert.equal(parseTpfText(userFixture.replace('Informations détaillées','Informations détaillées\nOTTER_PARTIAL_COVERAGE'),at).plannedStatus,'partial');
console.log('TPF 336 regression tests OK');

const headlineFixture=userFixture.replace('En cours\nLa restriction dure du 27.08','En cours\nL’arrêt Gumefens, village est déplacé direction Bulle, gare routière.\nLa restriction dure du 27.08').replace('En cours\nLa restriction dure du 26.03','En cours\nL’arrêt Vuippens, village est déplacé.\nLa restriction dure du 26.03');
const withHeadlines=parseTpfText(headlineFixture,at);
assert.equal(withHeadlines.planned.find(x=>x.lines.includes('N25')).summary,'Arrêt Vuippens, village déplacé');
assert.equal(withHeadlines.planned.find(x=>x.lines.length===1).summary,'Arrêt Gumefens, village déplacé · direction Bulle, gare routière');
assert.equal(matchingAlerts(withHeadlines,{operator:'TPF',line:'B 336',start:atTime('27T22:08'),end:atTime('27T23:06')},now).length,2);
assert.equal(incidentSummary('À venir L’arrêt X ne sera pas desservi. La restriction dure ...'),'Arrêt X non desservi');
assert.equal(incidentSummary('En cours Les lignes 2 et 6 sont déviées. La restriction dure ...'),'Déviation · 2 et 6');
assert.equal(incidentSummary('En cours La restriction dure ...'),null);
assert.equal(incidentSummary('En cours Veuillez consulter notre site. La restriction dure ...'),null);
assert.equal(incidentSummary('En cours L’arrêt X est déplacé. La restriction dure ...'),'Arrêt X déplacé');
console.log('TPF incident summaries OK');

const line6='Info trafic\nAucune perturbation sur le réseau TPF\nTravaux et manifestations\nInformations détaillées\nDu : 27.04.2026 - 04:00\nAu : 26.03.2027 - 17:00\nCause: travaux\nEn cours\nLes arrêts Fribourg, Route-de-Tavel | Vieux-Chênes | Musy 24 ne sont pas desservis direction Fribourg, Musy 24.\nLa restriction dure jusqu’au 26.03.2027, 17:00.\nLa ligne 6 est concernée.\nHoraire en ligne adapté\nLa ligne 6 est déviée et dessert exceptionnellement Fribourg, Bellevue.';
const six=parseTpfText(line6,at);
assert.equal(six.planned[0].summary,'Arrêts non desservis : Fribourg, Route-de-Tavel | Vieux-Chênes | Musy 24 · direction Fribourg, Musy 24');
assert.equal(six.planned[0].timing,'continuous');
assert.deepEqual(six.planned[0].lines,['6']);
assert.equal(matchingAlerts(six,{...trip,line:'B 6'},now).length,1);
assert.equal(matchingAlerts(six,{...trip,line:'B 2'},now).length,0);
assert.equal(parseTpfText(line6.replace('26.03.2027, 17:00.','25.03.2027, 17:00.'),at).planned[0].timing,'unconfirmed');
assert.equal(parseTpfText(line6+' Uniquement les samedis.',at).planned[0].timing,'unconfirmed');
assert.equal(parseTpfText(line6+' De 08:00 à 16:00.',at).planned[0].timing,'unconfirmed');
assert.equal(incidentSummary('En cours L’arrêt X n’est pas desservi direction Y. La restriction dure ...'),'Arrêt X non desservi · direction Y');
console.log('TPF line 6 regression OK');

const serviceFixture='Info trafic\nAucune perturbation sur le réseau TPF\nTravaux et manifestations\nInformations détaillées\nDu : 19.10.2026 - 07:00\nAu : 31.12.2026 - 17:00\nCause: travaux\nEn cours\nLe service de bus de la ligne 9 entre Givisiez, rte des Fluides et Corminboeuf, Jo-Siffert est interrompu.\nLa restriction dure jusqu’au 31.12.2026, 17:00.\nVeuillez vous rendre à l’arrêt Givisiez, rte des Fluides\nLa ligne 9 est déviée et ne dessert pas exceptionnellement Corminboeuf, Jo-Siffert\nDu : 18.10.2026 - 22:30\nAu : 17.12.2026 - 23:45\nCause: travaux\nEn cours\nLe trafic ferroviaire est restreint entre Romont FR et Fribourg/Freiburg.\nLa restriction dure du 18.10.2026 au 18.12.2026, toujours du dimanche au jeudi.\nLes lignes RE2 et RE3 sont concernées.';
const serviceData=parseTpfText(serviceFixture,at);
assert.equal(serviceData.planned.find(x=>x.lines.includes('9')).summary,'Interruption · ligne 9 entre Givisiez, rte des Fluides et Corminboeuf, Jo-Siffert');
assert.equal(serviceData.planned.find(x=>x.lines.includes('9')).timing,'continuous');
assert.equal(serviceData.planned.find(x=>x.lines.includes('RE2')).summary,'Service restreint entre Romont FR et Fribourg/Freiburg');
assert.equal(serviceData.planned.find(x=>x.lines.includes('RE2')).timing,'unconfirmed');
assert.equal(incidentSummary('En cours Le trafic ferroviaire est interrompu entre X et Y. La restriction dure ...'),'Interruption entre X et Y');
assert.equal(incidentSummary('En cours Le service de bus de la ligne 9 entre X et Y est suspendu. La ligne 9 est concernée.'),'Interruption · ligne 9 entre X et Y');
assert.equal(incidentSummary('En cours La circulation des trains entre X et Y est perturbée. La restriction dure ...'),'Trafic perturbé entre X et Y');
console.log('TPF interruption and restriction regression OK');

assert.equal(matchingAlerts(six,{...trip,line:'B 6',destination:'Fribourg, Guintzet'},now).length,0);
assert.equal(matchingAlerts(six,{...trip,line:'B 6',destination:'Fribourg, Musy 24'},now).length,1);
assert.equal(matchingAlerts(six,{...trip,line:'B 6',destination:'Musy 24'},now).length,1);
assert.equal(matchingAlerts(six,{...trip,line:'B 6',destination:''},now).length,1);
assert.equal(matchingAlerts(withHeadlines,{...trip,line:'B 336',destination:'Bulle, gare routière'},now).length,2);
assert.equal(matchingAlerts(withHeadlines,{...trip,line:'B 336',destination:'Autre terminus'},now).length,1);
import {matchesDirection} from './alerts-core.mjs';
assert.equal(matchesDirection({summary:'Arrêt Fribourg, Jardin botanique direction Villars-sur-Glâne,Petit-Moncor non desservi'},'Villars-sur-Glâne, Petit-Moncor'),true);
assert.equal(matchesDirection({summary:'Arrêt Fribourg, Jardin botanique direction Villars-sur-Glâne,Petit-Moncor non desservi'},'Corminboeuf, Jo-Siffert'),false);
assert.equal(matchesDirection({summary:'Arrêt X déplacé · direction Y et Z'},'Autre'),true);
assert.equal(matchesDirection({summary:'Arrêt X déplacé'},'Autre'),true);
console.log('TPF direction tests OK');

 // Current TPF notices can carry line numbers only in image badges.
const railAt='2026-12-01T13:45:42.967Z';
const railFixture='Info trafic\nPerturbations en cours sur le réseau TPF\nLe trafic ferroviaire est interrompu entre Sugiez et Neuchâtel.\nOTTER_LINE_BADGE:S20\nOTTER_LINE_BADGE:S21\nLe trafic ferroviaire est interrompu entre Sugiez et Neuchâtel.\nOTTER_LINE_BADGE:S20\nOTTER_LINE_BADGE:S21\nCause: dérangement technique aux installations ferroviaires\nRetards et suppressions à prévoir\nLa restriction dure jusqu’à 15:30 environ.\nDernière mise à jour : 01.12.2026 14:30:08\nTravaux et manifestations';
const rail=parseTpfText(railFixture,railAt);
assert.deepEqual(rail.alerts[0].lines,['S20','S21']);
assert.equal(rail.alerts[0].summary,'Interruption entre Sugiez et Neuchâtel');
assert.equal(rail.alerts[0].end,'2026-12-01T14:30:00.000Z');
assert.equal(rail.alerts[0].approximate,true);
for(const line of ['S20','S21'])assert.equal(matchingAlerts(rail,{operator:'TPF',line,start:Date.parse(railAt)+60000},Date.parse(railAt)).length,1);
assert.equal(matchingAlerts(rail,{operator:'TPF',line:'S22',start:Date.parse(railAt)+60000},Date.parse(railAt)).length,0);
assert.deepEqual(parseTpfText(railFixture.replace('Cause:','Les lignes RE2 et RE3 sont concernées.\nCause:'),railAt).alerts[0].lines,['RE2','RE3']);
console.log('TPF current rail badge regression OK');

const badgePlanned='Info trafic\nAucune perturbation sur le réseau TPF\nTravaux et manifestations\nInformations détaillées\nOTTER_LINE_BADGE:999\nDu : 01.12.2026 - 04:00\nAu : 26.03.2027 - 17:00\nOTTER_LINE_BADGE:6\nOTTER_LINE_BADGE:6\nCause: travaux\nEn cours\nL’arrêt X est déplacé.\nLa restriction dure jusqu’au 26.03.2027, 17:00.\nDu : 02.12.2026 - 05:00\nAu : 02.12.2026 - 21:00\nOTTER_LINE_BADGE:S20 OTTER_LINE_BADGE:S21\nCause: une manifestation';
const badgeData=parseTpfText(badgePlanned,railAt);
assert.equal(badgeData.plannedStatus,'available');
assert.deepEqual(badgeData.planned.map(x=>x.lines),[['6'],['S20','S21']]);
assert.equal(badgeData.planned[0].timing,'continuous');
assert.equal(matchingAlerts(badgeData,{operator:'TPF',line:'6',start:Date.parse(railAt)+60000},Date.parse(railAt)).length,1);
assert.deepEqual(parseTpfText(badgePlanned.replace('Cause: travaux','Les lignes 2 et 3 sont concernées.\nCause: travaux'),railAt).planned[0].lines,['2','3']);
assert.deepEqual(parseTpfText(badgePlanned.replace('Cause: travaux','Les lignes 2 et 3 sont concernées.\nLa ligne 4 est concernée.\nCause: travaux'),railAt).planned[0].lines,[]);
assert.deepEqual(parseTpfText(badgePlanned.replaceAll('OTTER_LINE_BADGE:6',''),railAt).planned[0].lines,[]);
console.log('TPF planned badge regression OK');

const funicularFixture='Info trafic\nAucune perturbation sur le réseau TPF\nTravaux et manifestations\nInformations détaillées\nDu : 27.08.2026 - 07:00\nAu : 05.12.2026 - 07:00\nOTTER_LINE_BADGE:F\nCause: travaux\nEn cours\nLe service de funiculaires est interrompu entre Fribourg-St-Pierre et Fribourg-Neuveville/Motta.\nLa restriction dure du 27.08.2026, 07:00 au 05.12.2026, 07:00.\nLa ligne 2030 est concernée.\nVoyageurs Fribourg-St-Pierre-Fribourg-Neuveville/Motta: Ligne 1, 2, 3, 5 ou 6 Fribourg, St-Pierre-Fribourg/Freiburg, Pl. Gare et ligne 4 Fribourg/Freiburg, gare rout.-Fribourg, Neuveville/Motta\nHoraire en ligne adapté';
const funicularData=parseTpfText(funicularFixture,railAt);
assert.deepEqual(funicularData.planned[0].lines,['2030']);
assert.equal(funicularData.planned[0].summary,'Interruption du funiculaire entre Fribourg-St-Pierre et Fribourg-Neuveville/Motta');
for(const line of ['F','2030'])assert.equal(matchingAlerts(funicularData,{operator:'TPF',line,start:Date.parse(railAt)+60000},Date.parse(railAt)).length,1);
for(const line of ['1','2','3','4','5','6'])assert.equal(matchingAlerts(funicularData,{operator:'TPF',line,start:Date.parse(railAt)+60000},Date.parse(railAt)).length,0);
const onlyBadge=funicularFixture.split('La ligne 2030 est concernée.')[0];
assert.deepEqual(parseTpfText(onlyBadge,railAt).planned[0].lines,['2030']);
console.log('TPF funicular and alternative routes regression OK');

import {trafficBrief,trafficBriefTone} from './alerts-core.mjs';
const briefFeed={version:1,observedAt:railAt,status:'active',alerts:[{lines:['S21','6','2','S20']},{lines:['6']}],plannedStatus:'available',planned:[]};
const briefNow=Date.parse(railAt);
assert.equal(trafficBrief(briefFeed,briefNow),'⚠ Perturbations en cours sur les lignes 2, 6, S20 et S21 · Voir Trafic · 0 annonces planifiées sur 48 h');
assert.equal(trafficBrief({...briefFeed,alerts:[{lines:['6']}]},briefNow),'⚠ Perturbation en cours sur la ligne 6 · Voir Trafic · 0 annonces planifiées sur 48 h');
assert.match(trafficBrief({...briefFeed,alerts:[{lines:['F','2030']}]},briefNow),/sur la ligne F ·/);
assert.match(trafficBrief({...briefFeed,alerts:[{lines:[]}]},briefNow),/lignes non identifiées/);
assert.match(trafficBrief({...briefFeed,alerts:[{lines:['6']},{lines:[]}]},briefNow),/autres lignes non identifiées/);
assert.match(trafficBrief({...briefFeed,status:'clear',alerts:[]},briefNow),/^✓ Aucune perturbation en cours annoncée/);
assert.match(trafficBrief(briefFeed,briefNow+31*60000),/données anciennes.*non confirmées/);
assert.match(trafficBrief({...briefFeed,plannedStatus:'partial',planned:funicularData.planned},briefNow),/1 annonce planifiée sur 48 h \(collecte partielle\)/);
assert.match(trafficBrief(null,briefNow),/état non confirmé/);
console.log('TPF traffic brief regression OK');

assert.equal(trafficBriefTone(briefFeed,briefNow),'active');
assert.equal(trafficBriefTone({...briefFeed,status:'clear',alerts:[],plannedStatus:'partial',planned:funicularData.planned},briefNow),'clear');
assert.equal(trafficBriefTone({...briefFeed,status:'clear',alerts:[],planned:[]},briefNow),'clear');
assert.equal(trafficBriefTone(briefFeed,briefNow+31*60000),'neutral');
assert.equal(trafficBriefTone({...briefFeed,status:'unknown'},briefNow),'neutral');
assert.equal(trafficBriefTone(null,briefNow),'neutral');
console.log('TPF banner colour regression OK');

const slide496='Info trafic\nAucune perturbation sur le réseau TPF\nTravaux et manifestations\nInformations détaillées\nDu : 27.11.2026 - 05:00\nAu : 11.12.2026 - 20:00\nCause: glissement de terrain\nEn cours\nL’arrêt Fiaugères, croisée est déplacé.\nLa restriction dure du 27.11.2026, 05:00 au 11.12.2026, 20:00.\nLa ligne 496 est concernée.\nVeuillez vous rendre à l’arrêt provisoire Fiaugères, croisée 50 mètres plus loin de l’autre côté de la route\nDu : 27.11.2026 - 05:00\nAu : 11.12.2026 - 20:00\nCause: glissement de terrain\nEn cours\nLe service de bus est restreint sur la ligne 496.\nLa restriction dure du 27.11.2026, 05:00 au 11.12.2026, 20:00.\nIl n’est actuellement pas possible de voyager entre Fiaugères, En Saubaz et Fiaugères, croisée\nLigne 496: circule selon un horaire modifié\nHoraire valable du 27.11. au 11.12.2026';
for(const input of [slide496,slide496.replace(/\n/g,' ').replace('Info trafic Aucune perturbation sur le réseau TPF Travaux et manifestations','Info trafic\nAucune perturbation sur le réseau TPF\nTravaux et manifestations\n')]){
 const notices=parseTpfText(input,railAt).planned;
 assert.equal(notices.length,2);
 assert.deepEqual(notices.map(a=>a.lines),[['496'],['496']]);
 assert.deepEqual(notices.map(a=>a.cause),['Glissement de terrain','Glissement de terrain']);
 assert.equal(notices[0].summary,'Arrêt Fiaugères, croisée déplacé');
 assert.equal(notices[1].summary,'Service de bus restreint sur la ligne 496');
 assert.match(notices[0].details[0],/50 mètres/);
 assert.deepEqual(notices[1].details,['Trajet impossible entre Fiaugères, En Saubaz et Fiaugères, croisée','Horaire modifié.']);
}
console.log('TPF line 496 landslide regression OK');

 // Reconstructed French variants from the official German notices of 11 Dec 2026.
const decAt='2026-12-11T19:15:50.979Z';
const decFixture='Info trafic\nAucune perturbation sur le réseau TPF\nTravaux et manifestations\nInformations détaillées\nDu : 11.12.2026 - 11:00\nAu : 01.04.2027 - 04:00\nCause: travaux\nEn cours\nL’accès à la gare de Cressier FR est restreint.\nLa restriction dure jusqu’au 01.04.2027, 04:00.\nLes lignes S20 et S21 sont concernées.\nVeuillez respecter la signalisation sur place. Les marquages au sol pour les personnes malvoyantes ne sont pas encore adaptés.\nDu : 12.12.2026 - 17:00\nAu : 12.12.2026 - 19:00\nCause: une manifestation\nÀ venir\nLe service de bus est restreint dans le secteur du centre-ville de Fribourg.\nLa restriction s’applique le 12.12.2026 de 17:00 à 19:00.\nLes lignes 123, 124, 127, 181, 182, 1, 2, 4 et 6 sont concernées.\nQuelques retards restent possibles.\nDu : 13.12.2026 - 07:00\nAu : 13.12.2026 - 20:00\nCause: un dérangement d’exploitation\nÀ venir\nLe service de La Berra Express entre Fribourg/Freiburg, gare rout. et Bulle, gare routière est supprimé.\nLa restriction s’applique le 13.12.2026 de 07:00 à 20:00.\nLes lignes 236 et 237 sont concernées.\nLes lignes 236 et 237 ne circulent pas. Veuillez utiliser les liaisons existantes.';
for(const input of [decFixture,decFixture.replace(/\n/g,' ')]){
 const p=parseTpfText(input,decAt).planned;
 assert.equal(p.length,3);
 assert.equal(p[0].summary,'Accès restreint à la gare de Cressier FR');
 assert.deepEqual(p[0].lines,['S20','S21']);
 assert.equal(p[0].timing,'continuous');
 assert.equal(p[0].details.includes('Respecter la signalisation sur place.'),true);
 assert.equal(p[0].details.includes('Marquage de guidage des personnes malvoyantes pas encore adapté.'),true);
 assert.equal(p[1].summary,'Service de bus restreint dans le secteur du centre-ville de Fribourg');
 assert.deepEqual(p[1].lines,['1','2','4','6','123','124','127','181','182']);
 assert.deepEqual(p[1].details,['Retards possibles.']);
 assert.match(p[2].summary,/Service supprimé · La Berra Express entre Fribourg/);
 assert.equal(p[2].cause,'Perturbation d’exploitation');
 assert.deepEqual(p[2].details,['Service non assuré : 236 et 237.','Utiliser les liaisons existantes.']);
}
assert.equal(incidentSummary('À venir Le service de bus dans le centre-ville de Fribourg est restreint. La restriction dure ...'),'Service de bus restreint dans le centre-ville de Fribourg');
assert.equal(incidentSummary('En cours L’accès est limité à la gare de X. La restriction dure ...'),'Accès limité à la gare de X');
assert.equal(incidentSummary('À venir Le service de La Berra Express est suspendu entre X et Y. La restriction dure ...'),'Service suspendu · La Berra Express entre X et Y');
console.log('TPF station access, area restrictions, named service regression OK');

// 15 Dec 2026: actual urban operator label and current seven-line notice.
import {alertFeedUrl,isOlderFeed} from './alerts-core.mjs';
const urbanNow=Date.parse('2026-12-15T16:40:00Z');
const urbanFeed={version:1,observedAt:'2026-12-15T16:31:08.067Z',status:'active',alerts:[{lines:['2','3','5','6','9','10','11'],start:null,end:'2026-12-15T17:30:00Z'}],plannedStatus:'available',planned:[]};
for(const operator of ['TPF/tf','tpf/TF','TPF Auto','TPF','TPF-Mobul','Transports publics fribourgeois']){
 assert.equal(isTPF(operator),true);
 for(const line of ['2','3','5','6','9','10','11'])assert.equal(matchingAlerts(urbanFeed,{operator,line,start:urbanNow+60000},urbanNow).length,1);
}
for(const operator of ['TPFX','TL','CFF','XTPF',''])assert.equal(isTPF(operator),false);
assert.equal(matchingAlerts(urbanFeed,{operator:'TPF/tf',line:'4',start:urbanNow+60000},urbanNow).length,0);
assert.equal(matchingAlerts(urbanFeed,{operator:'TPF/tf',line:'2',start:Date.parse(urbanFeed.alerts[0].end)},urbanNow).length,0);
assert.equal(isOlderFeed({...urbanFeed,observedAt:'2026-12-15T16:15:49Z'},urbanFeed),true);
assert.equal(isOlderFeed(urbanFeed,urbanFeed),false);
assert.equal(isOlderFeed(urbanFeed,null),false);
assert.equal(isOlderFeed({...urbanFeed,observedAt:'2026-12-15T16:45:00Z'},urbanFeed),false);
assert.equal(alertFeedUrl('https://example.com/alerts.json',0),'https://example.com/alerts.json?v=0');
assert.equal(alertFeedUrl('https://example.com/alerts.json',29999),'https://example.com/alerts.json?v=0');
assert.equal(alertFeedUrl('https://example.com/alerts.json',30000),'https://example.com/alerts.json?v=1');
assert.equal(alertFeedUrl('https://example.com/alerts.json?x=1',30000),'https://example.com/alerts.json?x=1&v=1');
console.log('TPF urban label and refresh regression OK');

// Diagnostic metadata is additive; public alert behavior stays unchanged.
const diagFixture='Info trafic\nAucune perturbation sur le réseau TPF\nTravaux et manifestations\nInformations détaillées\nOTTER_PARTIAL_COVERAGE\nDu : 15.12.2026 - 04:00\nAu : 16.12.2026 - 18:00\nCause: travaux\nEn cours\nLa restriction dure jusqu’au 16.12.2026, 18:00.\nDu : 15.12.2026 - 04:00\nAu : 14.12.2026 - 18:00\nCause: travaux\nDu : 20.12.2026 - 04:00\nAu : 21.12.2026 - 18:00\nCause: travaux';
const diag=parseTpfText(diagFixture,'2026-12-15T16:40:00Z');
assert.equal(diag.plannedStatus,'partial');
assert.equal(diag.plannedDiagnostics.partialSource,true);
assert.equal(diag.plannedDiagnostics.cardCount,3);
assert.equal(diag.plannedDiagnostics.skippedCount,3);
assert.deepEqual(diag.plannedDiagnostics.records.map(r=>r.reason),['missing-or-ambiguous-lines','invalid-period','outside-horizon']);
assert.equal(diag.planned.length,1);
console.log('TPF planned diagnostic metadata OK');

import {sourceKey,validateCorrection,applyCorrections} from './scripts/tpf-overrides.mjs';
const mn=Date.parse('2026-12-15T17:00:00Z'),orig={id:'tpf-planned-7',lines:['RE2','RE3'],summary:'Travaux',cause:'Travaux',details:[],start:'2026-12-15T00:00:00Z',end:'2026-12-18T00:00:00Z',timing:'unconfirmed',windows:[]};
const fix=validateCorrection('planned',{...orig,lines:['RE2'],timing:'daily',windows:[{start:'2026-12-15T20:00:00Z',end:'2026-12-16T02:00:00Z'}],expiresAt:'2026-12-16T02:00:00Z'},mn);
const cfg={rules:[{kind:'planned',key:sourceKey('planned',orig),...fix,savedAt:new Date(mn).toISOString()}]};
const f=applyCorrections({alerts:[],planned:[{...orig,id:'tpf-planned-2'}]},cfg,mn);assert.deepEqual(f.planned[0].lines,['RE2']);assert.equal(f.manualCorrections.applied,1);assert.deepEqual(f.planned[0].manualOriginal.lines,['RE2','RE3']);
assert.equal(applyCorrections({alerts:[],planned:[{...orig,summary:'Changed'}]},cfg,mn).manualCorrections.applied,0);
assert.equal(applyCorrections({alerts:[],planned:[orig,orig]},cfg,mn).manualCorrections.applied,0);
assert.equal(applyCorrections({alerts:[],planned:[orig]},cfg,mn+86400000).manualCorrections.applied,0);
assert.throws(()=>validateCorrection('planned',{...orig,expiresAt:'2026-12-20T00:00:00Z'},mn));
console.log('TPF manual correction validation and identity OK');

// The real TPF markup puts the line image BEFORE the date in each card.
// Exercise the HTML collector and the parser together; never borrow a neighbouring badge.
import {spawnSync} from 'node:child_process';
const cardAt='2026-12-28T15:45:52.207Z';
const htmlCards=`<h2>Info trafic</h2><p>Aucune perturbation sur le réseau TPF</p>
<h2>Travaux et manifestations</h2>
<img src="/Images/Lines/2/999.gif">
<div id="filtered-results"><h2>Informations détaillées</h2><div class="bg">
<div class="row mt-4 mb-4"><div class="col-2 text-center"><div class="mb-1"><img class="line-logo-list" src="/Images/Lines/1/267.gif"></div></div>
<div><p>Du : 26.12.2026 - 07:00</p><p>Au : 30.12.2026 - 19:00</p><p>Cause: perturbation d'exploitation</p></div>
<div><p>En cours</p><p>Le service de bus est interrompu entre Charmey et La Fulateyre.</p><p>La restriction dure du 26.12.2026, 07:00 au 30.12.2026, 19:00.</p><p>Horaire en ligne adapté</p></div></div>
<div class="row mt-4 mb-4"><div><img src="/Images/Lines/2/6.gif"></div>
<div><p>Du : 13.12.2026 - 04:00</p><p>Au : 26.03.2027 - 17:00</p><p>Cause: travaux</p></div>
<div><p>En cours</p><p>L'arrêt Fribourg, Musy est déplacé.</p><p>La restriction dure jusqu'au 26.03.2027, 17:00.</p><p>La ligne 6 est concernée.</p></div></div>
<div class="row mt-4 mb-4"><div><img src="/Images/Lines/1/336.gif"><img src="/Images/Lines/1/471.gif"></div>
<div><p>Du : 28.12.2026 - 07:00</p><p>Au : 28.12.2026 - 19:00</p><p>Cause: travaux</p></div>
<div><p>En cours</p><p>L'arrêt Vuippens, village est déplacé.</p><p>La restriction dure jusqu'au 28.12.2026, 19:00.</p></div></div>
</div></div><h2>Questions fréquemment posées</h2>`;
const collectHtml=html=>{
 const result=spawnSync('python3',['-c',"import runpy,sys; sys.path.insert(0,'scripts'); cls=runpy.run_path('scripts/collect-tpf.py')['Text']; p=cls(); p.feed(sys.stdin.read()); p.close(); print(''.join(p.parts))"],{input:html,encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);return result.stdout;
};
const boundedFeed=parseTpfText(collectHtml(htmlCards),cardAt);
const charmey=boundedFeed.planned.find(x=>x.summary?.includes('Charmey'));
assert.deepEqual(charmey?.lines,['267'],'Charmey must keep its own leading badge, not the next card’s 6');
assert.deepEqual(boundedFeed.planned.find(x=>x.summary?.includes('Musy'))?.lines,['6']);
assert.deepEqual(boundedFeed.planned.find(x=>x.summary?.includes('Vuippens'))?.lines,['336','471']);
const cardTrip={operator:'TPF',start:Date.parse(cardAt)+60000};
assert.deepEqual(matchingAlerts(boundedFeed,{...cardTrip,line:'6'},Date.parse(cardAt)).map(x=>x.lines),[['6']]);
assert.deepEqual(matchingAlerts(boundedFeed,{...cardTrip,line:'267'},Date.parse(cardAt)).map(x=>x.lines),[['267']]);
console.log('TPF HTML card boundary regression OK');
// If TPF changes a card's markup, never interpret its dates or steal its badge.
const changedMarkup=htmlCards.replace('class="row mt-4 mb-4"','class="unknown-layout"');
const partialCards=parseTpfText(collectHtml(changedMarkup),cardAt);
assert.equal(partialCards.plannedStatus,'partial','a dated card outside recognized boundaries must mark collection partial');
assert.equal(partialCards.planned.some(x=>x.summary?.includes('Charmey')),false);
const allChanged=parseTpfText(collectHtml(htmlCards.replaceAll('class="row mt-4 mb-4"','class="unknown-layout"')),cardAt);
assert.equal(allChanged.plannedStatus,'unknown');
assert.deepEqual(allChanged.planned,[]);
// The browser fallback must preserve complete cards when it combines filtered results.
const rendered=spawnSync('python3',['-c',"import sys; sys.path.insert(0,'scripts'); from tpf_html import flatten_html, bounded_cards, render_planned_section; t=flatten_html(sys.stdin.read()); print(t.split('Travaux et manifestations',1)[0]); print(render_planned_section(bounded_cards(t)))"],{input:htmlCards,encoding:'utf8'});
assert.equal(rendered.status,0,rendered.stderr);
assert.deepEqual(parseTpfText(rendered.stdout,cardAt).planned.map(x=>({lines:x.lines,summary:x.summary})),boundedFeed.planned.map(x=>({lines:x.lines,summary:x.summary})));
const renderedPartial=spawnSync('python3',['-c',"import sys; sys.path.insert(0,'scripts'); from tpf_html import flatten_html, bounded_cards, incomplete_cards, render_planned_section; t=flatten_html(sys.stdin.read()); print(t.split('Travaux et manifestations',1)[0]); print(render_planned_section(bounded_cards(t), partial=incomplete_cards(t)))"],{input:changedMarkup,encoding:'utf8'});
assert.equal(renderedPartial.status,0,renderedPartial.stderr);
assert.equal(parseTpfText(renderedPartial.stdout,cardAt).plannedStatus,'partial');
console.log('TPF browser card round-trip and incomplete coverage tests OK');

// 31 December 2026: a named seasonal service can be out of service while
// another line remains available for a (possibly shorter) alternative journey.
const winterAt='2026-12-31T09:45:46.832Z';
const winterHeader='Info trafic\nAucune perturbation sur le réseau TPF\nTravaux et manifestations\nInformations détaillées\nOTTER_BOUNDED_CARDS\n';
const winterCard=(line,from,to,headline,restriction,advice,explicit=true,badge=true)=>[
 'OTTER_CARD_START',badge?'OTTER_LINE_BADGE:'+line:'',
 'Du : '+from,'Au : '+to,"Cause: perturbation d'exploitation",'En cours',
 headline,restriction,explicit?'La ligne '+line+' est concernée.':'',advice,'OTTER_CARD_END'
].filter(Boolean).join('\n');
const winterFixtures=[
 {line:'267',from:'31.12.2026 - 09:30',to:'31.12.2026 - 17:30',
  headline:'Le Skibus Charmey est hors-service entre Charmey (Gruyère),La Fulateyre et Charmey (Gruyère), télécabine.',
  restriction:'La restriction s’applique le 31.12.2026 de 09:30 à 17:30.',
  advice:'Les voyageurs Charmey (Gruyère),La Fulateyre-Charmey (Gruyère), Le Chêne utilisent la ligne 245 ou 260\nPlus d’informations',
  summary:'Skibus Charmey hors service entre Charmey (Gruyère), La Fulateyre et Charmey (Gruyère), télécabine',
  detail:'Alternative pour Charmey (Gruyère), La Fulateyre-Charmey (Gruyère), Le Chêne : ligne 245 ou 260.'},
 {line:'236',from:'31.12.2026 - 08:00',to:'01.01.2027 - 18:00',
  headline:'Le La Berra Express est hors-service entre Fribourg/Freiburg, gare rout. et La Roche FR, La Berra.',
  restriction:'La restriction dure du 31.12.2026, 08:00 au 01.01.2027, 18:00.',
  advice:'Les voyageurs Fribourg/Freiburg, gare rout.-La Roche FR, village utilisent la ligne 234',
  summary:'La Berra Express hors service entre Fribourg/Freiburg, gare rout. et La Roche FR, La Berra',
  detail:'Alternative pour Fribourg/Freiburg, gare rout.-La Roche FR, village : ligne 234.'},
 {line:'237',from:'31.12.2026 - 08:00',to:'01.01.2027 - 18:00',
  headline:'Le La Berra Express est hors-service entre Bulle, gare routière et La Roche FR, La Berra.',
  restriction:'La restriction dure du 31.12.2026, 08:00 au 01.01.2027, 18:00.',
  advice:'Les voyageurs Bulle, gare routière-La Roche FR, Le Stoutz utilisent la ligne 234',
  summary:'La Berra Express hors service entre Bulle, gare routière et La Roche FR, La Berra',
  detail:'Alternative pour Bulle, gare routière-La Roche FR, Le Stoutz : ligne 234.'}
];
const winterText=(explicit=true,badge=true)=>winterHeader+winterFixtures.map(f=>winterCard(f.line,f.from,f.to,f.headline,f.restriction,f.advice,explicit,badge)).join('\n');
const winter=parseTpfText(winterText(),winterAt);
assert.equal(winter.plannedStatus,'available');
assert.equal(winter.planned.length,3);
for(const f of winterFixtures){
 const alert=winter.planned.find(x=>x.lines.includes(f.line));
 assert.deepEqual(alert?.lines,[f.line]);
 assert.equal(alert.summary,f.summary);
 assert.deepEqual(alert.details,[f.detail]);
 assert.equal(alert.timing,'continuous');
 assert.equal(matchingAlerts(winter,{operator:'TPF',line:f.line,start:Date.parse(winterAt)},Date.parse(winterAt)).length,1);
}
for(const line of ['234','245','260']){
 assert.equal(matchingAlerts(winter,{operator:'TPF',line,start:Date.parse(winterAt)},Date.parse(winterAt)).length,0);
}
assert.deepEqual(parseTpfText(winterText(false),winterAt).planned.map(x=>x.lines),[['236'],['237'],['267']],'a replacement line must not override its own card badge');
const winterUnknown=parseTpfText(winterText(false,false),winterAt);
assert.equal(winterUnknown.plannedStatus,'partial');
assert.ok(winterUnknown.planned.every(x=>x.lines.length===0),'do not invent an affected line from an alternative');
console.log('TPF seasonal named services and alternative routes regression OK');

// OtterWatch 001: preserve passenger instructions beyond the headline.
// Exact factual cases from the official TPF traffic page on 31 December.
const auditAt='2026-12-31T10:01:18.891Z';
const auditHeader='Info trafic\nPerturbations en cours sur le réseau TPF\nLe trafic ferroviaire est restreint sur les lignes RE2, RE3 et S50.\nCause: dérangement à la ligne de contact\nRetards et suppressions à prévoir\nLa restriction dure jusqu’à 11:45 environ.\nDernière mise à jour : 31.12.2026 10:41:13\nTravaux et manifestations\nInformations détaillées\nOTTER_BOUNDED_CARDS\n';
const auditCards=[
 [6,'13.12.2026 - 04:00','26.03.2027 - 17:00','Travaux','Les arrêts Fribourg, Route-de-Tavel | Vieux-Chênes | Musy 24 ne sont pas desservis direction Fribourg, Musy 24.','La restriction dure jusqu’au 26.03.2027, 17:00.','La ligne 6 est concernée.','Horaire en ligne adapté\nLa ligne 6 est déviée et dessert exceptionnellement Fribourg, Bellevue'],
 [474,'21.10.2026 - 05:00','21.10.2027 - 05:00','Travaux','L’arrêt Moudon, Sorbiers n’est pas desservi.','La restriction dure du 21.10.2026, 05:00 au 21.10.2027, 05:00.','La ligne 474 est concernée.','Veuillez vous rendre à l’arrêt Moudon, Verger\nHoraire en ligne adapté'],
 [553,'30.03.2026 - 07:00','18.06.2027 - 17:00','Travaux','L’arrêt Font, village n’est pas desservi.','La restriction dure du 30.03.2026, 07:00 au 18.06.2027, 17:00.','La ligne 553 est concernée.','Veuillez vous rendre à l’arrêt Font, école\nHoraire en ligne adapté'],
 [496,'27.11.2026 - 05:00','29.01.2027 - 20:00','Glissement de terrain','Le service de bus est restreint sur la ligne 496.','La restriction dure jusqu’au 29.01.2027, 20:00.','','Il n’est actuellement pas possible de voyager entre Fiaugères, En Saubaz et Fiaugères, croisée\nMalgré la réouverture partielle de la route cantonale entre Fiaugères et St-Martin, les horaires provisoires mis en place sur la ligne 496 durant les travaux restent en vigueur jusqu’à nouvel avis\nLigne 496: circule selon un horaire modifié']
];
const auditText=auditHeader+auditCards.map(([line,from,to,cause,headline,period,scope,advice])=>[
 'OTTER_CARD_START','OTTER_LINE_BADGE:'+line,'Du : '+from,'Au : '+to,'Cause: '+cause,'En cours',headline,period,scope,advice,'OTTER_CARD_END'
].filter(Boolean).join('\n')).join('\n');
const audit=parseTpfText(auditText,auditAt);
assert.deepEqual(audit.alerts[0].lines,['RE2','RE3','S50']);
assert.equal(audit.alerts[0].end,'2026-12-31T10:45:00.000Z');
assert.equal(audit.alerts[0].approximate,true);
assert.equal(audit.plannedStatus,'available');
assert.equal(audit.planned.length,4);
const auditDetails=feed=>({
 rail:feed.alerts[0].details,
 ...Object.fromEntries(feed.planned.map(a=>[a.lines.join(','),a.details]))
});
const expectedAuditDetails={
 rail:['Retards et suppressions à prévoir.'],
 6:['Ligne 6 déviée · desserte exceptionnelle : Fribourg, Bellevue'],
 474:['Arrêt conseillé : Moudon, Verger'],
 553:['Arrêt conseillé : Font, école'],
 496:['Trajet impossible entre Fiaugères, En Saubaz et Fiaugères, croisée','Horaire modifié.']
};
assert.deepEqual(auditDetails(audit),expectedAuditDetails);
const auditFlattened=auditHeader+auditText.slice(auditHeader.length).replace(/\n/g,' ');
assert.deepEqual(auditDetails(parseTpfText(auditFlattened,auditAt)),expectedAuditDetails,'preserve details with a flattened browser collector');
const auditNegative=parseTpfText(auditText
 .replace('La ligne 6 est déviée et dessert exceptionnellement Fribourg, Bellevue','La ligne 6 est déviée et ne dessert pas exceptionnellement Fribourg, Bellevue')
 .replace('Retards et suppressions à prévoir','Aucun retard ni suppression à prévoir'),auditAt);
assert.deepEqual(auditNegative.planned.find(a=>a.lines.includes('6')).details,[],'a skipped stop is not an exceptional stop served');
assert.deepEqual(auditNegative.alerts[0].details,[],'do not infer disruption from a negative warning');
assert.equal(audit.planned.find(a=>a.lines.includes('6')).summary,'Arrêts non desservis : Fribourg, Route-de-Tavel | Vieux-Chênes | Musy 24 · direction Fribourg, Musy 24');
console.log('OtterWatch 001: five passenger instruction regressions OK');

// OtterWatch 002: the official 31 December update states that replacement buses run,
// but does not specify their route or an estimated end time.
const evAt='2026-12-31T12:01:23.421Z';
const evHeader=auditHeader.replace('La restriction dure jusqu’à 11:45 environ.','Des bus de remplacement (EV) circulent\nDurée de la perturbation n’est pas déterminée.').replace('10:41:13','12:15:13');
const ev=parseTpfText(evHeader,evAt);
assert.deepEqual(ev.alerts[0].lines,['RE2','RE3','S50']);
assert.equal(ev.alerts[0].cause,'Dérangement à la ligne de contact');
assert.equal(ev.alerts[0].end,null);
assert.deepEqual(ev.alerts[0].details,['Retards et suppressions à prévoir.','Des bus de remplacement circulent.']);
assert.deepEqual(parseTpfText(evHeader.replace('Retards et suppressions à prévoir\nDes bus de remplacement (EV) circulent\nDurée','Retards et suppressions à prévoir Des bus de remplacement (EV) circulent Durée'),evAt).alerts[0].details,ev.alerts[0].details);
for(const sentence of ['Les bus de remplacement ne circulent pas.','Aucun bus de remplacement ne circule.','Des bus de remplacement (EV) circulent uniquement en soirée.','Si des bus de remplacement circulent, veuillez consulter les horaires.','Des bus de remplacement circuleront.']){
 assert.deepEqual(parseTpfText(evHeader.replace('Des bus de remplacement (EV) circulent',sentence),evAt).alerts[0].details,['Retards et suppressions à prévoir.'],sentence);
}
console.log('OtterWatch 002: replacement buses, unknown duration and conservative scope regression OK');

// OtterWatch 003: the explicitly dated end of the New Year's Eve rail restriction.
const newYearHeader=evHeader.replaceAll('RE2, RE3 et S50','RE2 et RE3').replace('Durée de la perturbation n’est pas déterminée.',"La restriction dure jusqu'au 01.01.2027, 01:30 environ.").replace('12:15:13','17:41:01');
const newYearAt='2026-12-31T18:15:55.988Z';
const newYear=parseTpfText(newYearHeader,newYearAt).alerts[0];
assert.deepEqual(newYear.lines,['RE2','RE3']);
assert.deepEqual(newYear.details,['Retards et suppressions à prévoir.','Des bus de remplacement circulent.']);
assert.equal(newYear.start,null);
assert.equal(newYear.end,'2027-01-01T00:30:00.000Z');
assert.equal(newYear.approximate,true);
assert.equal(parseTpfText(newYearHeader,'2027-01-01T00:05:00Z').alerts[0].end,newYear.end,'explicit end remains valid after midnight even with yesterday’s update');
assert.equal(parseTpfText(newYearHeader.replace('01:30 environ','01:30'),newYearAt).alerts[0].approximate,false);
for(const invalid of ['31.02.2027, 01:30','01.01.2027, 25:00','28.03.2027, 02:30','31.10.2027, 02:30','01.01.2027, 01:30 et jusqu’au 02.01.2027, 01:30','01.01.2027, 01:30 et jusqu’à 02:00']){
 assert.equal(parseTpfText(newYearHeader.replace('01.01.2027, 01:30',invalid),newYearAt).alerts[0].end,null,invalid);
}
assert.equal(parseTpfText(newYearHeader.replace("jusqu'au 01.01.2027, 01:30","jusqu’à 01:30"),'2027-01-01T00:05:00Z').alerts[0].end,null,'do not assume a date for clock-only notice after midnight');
assert.equal(parseTpfText(newYearHeader.replace('01.01.2027, 01:30','01.07.2027, 01:30'),newYearAt).alerts[0].end,'2027-06-30T23:30:00.000Z','Swiss summer time');
console.log('OtterWatch 003: explicit end date, New Year, DST and ambiguous dates OK');

// OtterWatch 004/006/007/008: current rail notice, independent passenger advice,
// a precise substitute route and the upcoming Swiss midnight.
const jan1At='2027-01-01T14:15:57.239Z';
const jan1Header=['Info trafic','Perturbations en cours sur le réseau TPF','Le trafic ferroviaire est interrompu entre Romont FR et Broc-Chocolaterie.','Cause: dérangement à la ligne de contact','Suppressions à prévoir','Des bus de remplacement (EV) circulent entre Romont FR, gare et Broc-Chocolaterie','Les lignes RE2 et RE3 sont concernées.','Les correspondances ne sont pas garanties',"La restriction dure jusqu'à 00:00 environ.",'Toutes informations, correspondances et observation de l’horaire non garanties.','Dernière mise à jour : 01.01.2027 08:43:52','Travaux et manifestations'].join('\n');
const jan1=parseTpfText(jan1Header,jan1At).alerts[0];
assert.deepEqual(jan1.lines,['RE2','RE3']);
assert.equal(jan1.end,'2027-01-01T23:00:00.000Z');
assert.equal(jan1.approximate,true);
assert.deepEqual(jan1.details,['Suppressions à prévoir.','Bus de remplacement : Romont FR, gare et Broc-Chocolaterie.','Correspondances non garanties.']);
const jan1Flat=jan1Header.replace('Cause: dérangement à la ligne de contact\nSuppressions à prévoir\nDes bus de remplacement (EV) circulent entre Romont FR, gare et Broc-Chocolaterie\nLes lignes RE2 et RE3 sont concernées.\nLes correspondances ne sont pas garanties\nLa restriction','Cause: dérangement à la ligne de contact Suppressions à prévoir Des bus de remplacement (EV) circulent entre Romont FR, gare et Broc-Chocolaterie Les lignes RE2 et RE3 sont concernées. Les correspondances ne sont pas garanties La restriction');
assert.deepEqual(parseTpfText(jan1Flat,jan1At).alerts[0].details,jan1.details);
const jan1Delay=jan1Header.replace('Suppressions à prévoir','Retards à prévoir').replace('Les correspondances ne sont pas garanties','Horaire en ligne adapté');
assert.deepEqual(parseTpfText(jan1Delay,jan1At).alerts[0].details,['Retards à prévoir.','Bus de remplacement : Romont FR, gare et Broc-Chocolaterie.','Horaire en ligne adapté.']);
const jan1Negative=jan1Header.replace('Suppressions à prévoir','Pas de suppressions à prévoir').replace('Des bus de remplacement (EV) circulent','Des bus de remplacement (EV) ne circulent pas').replace('Les correspondances ne sont pas garanties','Les correspondances sont garanties');
assert.deepEqual(parseTpfText(jan1Negative,jan1At).alerts[0].details,[],'generic footer does not imply notice-specific advice');
assert.deepEqual(parseTpfText(jan1Delay.replace('Retards à prévoir','Pas de retards à prévoir').replace('Horaire en ligne adapté','Horaire en ligne non adapté').replace('Des bus de remplacement (EV) circulent','Des bus de remplacement (EV) ne circulent pas'),jan1At).alerts[0].details,[]);
assert.equal(parseTpfText(jan1Header.replace('08:43:52','00:00:00'),jan1At).alerts[0].end,null);
assert.equal(parseTpfText(jan1Header.replace('08:43:52','99:43:52'),jan1At).alerts[0].end,null);
assert.equal(parseTpfText(jan1Header,'2027-01-02T00:00:00Z').alerts[0].end,null);
assert.equal(parseTpfText(jan1Header.replace('01.01.2027 08:43:52','31.12.2026 08:43:52'),'2026-12-31T14:15:57Z').alerts[0].end,'2026-12-31T23:00:00.000Z');
console.log('OtterWatch 004/006/007/008: separate warnings, scoped EV, midnight and explicit advice OK');
