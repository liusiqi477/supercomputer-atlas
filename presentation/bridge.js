'use strict';
(()=>{
 const input=$('time'),marker=document.querySelector('.seat-playhead'),rocket=document.querySelector('.ast-rocket');
 let shift;
 // Warm the lazy geometry getters while the presenter is speaking. No view state changes.
 let nextLayout=0;
 function warm(){
   for(let n=0;n<4&&nextLayout<VORONOI_LAYOUT.length;n++)void VORONOI_LAYOUT[nextLayout++].cells;
   if(nextLayout<VORONOI_LAYOUT.length)requestAnimationFrame(warm);
 }
 requestAnimationFrame(warm);
 const xPosition=node=>parseFloat(node.getAttribute('transform').slice(10));
 function instant(fn){
   storyMotion.instant=true;
   try{return fn()}finally{storyMotion.instant=false}
 }
 function point(t){
   rail.style.setProperty('--progress',positionAt(t));
   input.value=t;
   marker.setAttribute('transform','translate('+(47+883*t/lastPeriod)+',0)');
 }
 function fast(i){
   shift?.cancel();
   const before=xPosition(rocket);
   instant(()=>setPeriod(i));
   const after=xPosition(rocket);
   if(i&&before!==after)shift=rocket.animate([{translate:(before-after)+'px 0'},{translate:'0px 0'}],
     {duration:52,easing:'cubic-bezier(.25,0,.25,1)'});
 }
 function finish(){
   shift?.cancel();input.removeAttribute('step');point(view.current);
   leaderFlight.freeze();updateTimeline();
 }
 // Use the original hover renderer to foreground matching rows on the real canvas.
 // The predicate can span multiple attributes without changing the user's filters.
 function spotlight(predicate){
   const previous=hoverCategory;
   hoverCategory=predicate?{axis:{key:'key',displayKey:key=>predicate(byKey.get(key))},value:true}:null;
   try{paint()}finally{hoverCategory=previous}
 }
 function neutral(){
   hoverCategory=null;hoveredKey=null;
   renderNaturalAtlas.hoverFromLine(null);paint();emphasize();
 }
 window.storyAPI={
   spotlight,neutral,axis:key=>axes.find(a=>a.key===key),
   hide:()=>AtlasTip.hide(),readSeats:i=>drawSeats(i,accept,null),clearHiddenCountries:()=>view.countries.clear(),colors:VORONOI_COLORS,powerCell,countryName,instant,point,fast,finish,
   get current(){return view.current},get pinned(){return pinnedKey},
   get count(){return selectedRows.length},
   get rank(){return selection?.rank},
   get all(){return view.countries.size===countryKeys.length},
   get pair(){return view.countries.size===2&&view.countries.has('China')&&view.countries.has('United States')},
   get rows(){return selectedRows},
   start(){input.step='any';},
   test(){return [view.current,selectedRows[0]?.edition,document.querySelector('.system')?.__data__.edition,
     $('edition').selectedIndex,$('seat-guide').textContent.includes(dates[view.current]),
     $('asteroids').getAttribute('aria-label').startsWith(dates[view.current]),
     document.querySelectorAll('.original .system').length===500&&selectedRows.length===500&&Math.abs(xPosition(marker)-47-883*view.current/lastPeriod)<.001]}
 };
})();
