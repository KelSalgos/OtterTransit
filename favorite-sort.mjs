// Move by final index; never mutate the saved input array.
export function moveFavorite(items,from,to){
 if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=items.length||to>=items.length||from===to)return items;
 const next=items.slice();next.splice(to,0,next.splice(from,1)[0]);return next;
}
export function favoriteHandle(root,wrap,label,onMove){
 const handle=document.createElement('button');handle.type='button';handle.className='favorite-handle';handle.textContent='⠿';
 handle.title='Déplacer : glisser ou utiliser les flèches du clavier';
 handle.setAttribute('aria-label','Déplacer '+label+' (flèches du clavier)');
 let drag=null;
 const items=()=>Array.from(root.querySelectorAll(':scope > .favorite-chip'));
 function move(from,to,focus=false){if(from===to||to<0||to>=items().length)return;onMove(from,to);if(focus)items()[to]?.querySelector('.favorite-handle')?.focus()}
 function clear(){if(!drag)return;root.classList.remove('favorite-sorting');wrap.classList.remove('favorite-dragging');drag.target?.classList.remove('favorite-drop');drag=null}
 function targetAt(x,y){const node=document.elementFromPoint(x,y)?.closest('.favorite-chip');return node?.parentElement===root?node:null}
 handle.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0||drag)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,from:items().indexOf(wrap),target:null,active:false};handle.setPointerCapture(e.pointerId)});
 handle.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;if(!drag.active&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;drag.active=true;root.classList.add('favorite-sorting');wrap.classList.add('favorite-dragging');drag.target?.classList.remove('favorite-drop');drag.target=targetAt(e.clientX,e.clientY);if(drag.target!==wrap)drag.target?.classList.add('favorite-drop')});
 handle.addEventListener('pointerup',e=>{if(!drag||e.pointerId!==drag.id)return;const from=drag.from,to=drag.active?items().indexOf(targetAt(e.clientX,e.clientY)):-1;clear();if(handle.hasPointerCapture(e.pointerId))handle.releasePointerCapture(e.pointerId);if(to>=0)move(from,to)});
 handle.addEventListener('pointercancel',clear);handle.addEventListener('lostpointercapture',clear);
 handle.addEventListener('keydown',e=>{const from=items().indexOf(wrap);let to;switch(e.key){case 'ArrowLeft':case 'ArrowUp':to=from-1;break;case 'ArrowRight':case 'ArrowDown':to=from+1;break;case 'Home':to=0;break;case 'End':to=items().length-1;break;default:return}e.preventDefault();move(from,to,true)});
 return handle;
}
