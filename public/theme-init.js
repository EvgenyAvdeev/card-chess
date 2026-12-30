/* Standalone iOS reports navigator.standalone; iPad desktop UA needs touch detection. */
{
 const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 if(ios&&(navigator.standalone===true||matchMedia('(display-mode: standalone)').matches))document.documentElement.dataset.iosStandalone='1';
}
/* Run synchronously in <head>, before first styles are applied.
   A single, persisted preference controls native widgets and page colors. */
window.CCTheme=(()=>{
 const key='card-chess-theme', dark=matchMedia('(prefers-color-scheme: dark)');
 const valid=x=>['system','light','dark'].includes(x);
 let pref='system';
 try{const x=localStorage.getItem(key);if(valid(x))pref=x}catch{}
 function apply(){
   const effective=pref==='system'?(dark.matches?'dark':'light'):pref;
   document.documentElement.dataset.theme=effective;
   document.documentElement.style.colorScheme=effective;
   const bg=effective==='dark'?'#211b28':'#f3e6cd';
   document.documentElement.style.backgroundColor=bg;
   const meta=document.querySelector('meta[name=theme-color]');
   if(meta)meta.content=bg;
 }
 function set(x){if(!valid(x))return;pref=x;try{localStorage.setItem(key,pref)}catch{}apply()}
 if(dark.addEventListener)dark.addEventListener('change',apply);else dark.addListener?.(apply);
 addEventListener('storage',e=>{if(e.key===key){pref=valid(e.newValue)?e.newValue:'system';apply()}});
 apply();return{set,preference:()=>pref};
})();
