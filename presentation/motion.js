'use strict';
// Installed only in the presentation's srcdoc before the deferred chart scripts.
// Let the original chart use its existing non-tween branch in a fast frame.
// Release the media-query hook at DOMContentLoaded. No global patch in the live dashboard.
(()=>{
 const native=window.matchMedia;
 const state=window.storyMotion={instant:false};
 window.matchMedia=function(query){
   const media=native.call(window,query);
   if(!query.includes('prefers-reduced-motion'))return media;
   return {get matches(){return state.instant||media.matches}};
 };
 document.addEventListener('DOMContentLoaded',()=>{window.matchMedia=native},{once:true});
})();
