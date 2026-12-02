// Native, independent disclosures. Only explicit disclosure changes write UI preferences.
export function initBoardPanels(root,read,write,hasStation){
 const defaults={boardSearchPanel:!hasStation,boardFavoritesPanel:false,boardFiltersPanel:false};
 for(const [id,defaultOpen] of Object.entries(defaults)){
  const panel=root.getElementById(id);
  if(!panel)continue; // tolerate an older cached HTML shell
  const key='ui.'+id,stored=read(key,defaultOpen);
  panel.open=typeof stored==='boolean'?stored:defaultOpen;
  panel.addEventListener('toggle',()=>write(key,panel.open));
 }
}
export function filterSummary(mode,selections){
 const label={bus:'Bus',all:'Tous',train:'Trains',tram:'Trams'}[mode]||'Tous';
 const lines=selections.filter(s=>s.line).map(s=>s.line);
 const directions=selections.filter(s=>s.direction).map(s=>(s.line?s.line+' → ':'')+s.direction);
 return {text:label+' · '+(lines.length?lines.join(', '):'Toutes les lignes')+(!lines.length&&directions.length?' · 1 destination':''),
  title:[label,...(lines.length?lines:['Toutes les lignes']),...directions].join(' · ')};
}
