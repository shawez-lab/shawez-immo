/* Chargement différé. Aucune destination ni permission par défaut. */
(()=>{
 'use strict';
 if(window.SAMesure || /^\/(admin|visite|merci|api|mon-espace|dossier)(\/|$)/.test(location.pathname))return;
 let sink=null, started=false,done=false,step=0;
 const sent=new Set(), form=document.querySelector('#est-form');
 function emit(event,etape=0,once=false){
   if(!sink)return;
   const key=event+'-'+etape;
   if(once&&sent.has(key))return;
   sent.add(key);
   try{sink(Object.freeze({event,etape,version:1}))}catch(_){}
 }
 function visible(){
   if(!sink)return;
   if(/^\/biens\/[^/]+\/$/.test(location.pathname))emit('listing_view',0,true);
   if(document.querySelector('#rdv .rdvx-ok')?.getClientRects().length)emit('appointment_requested',0,true);
   if(!form)return;
   const active=form.querySelector('.step:not([hidden])');
   const n=Number(active?.dataset.step);
   if(started&&[1,2,3].includes(n)&&n!==step){step=n;emit('estimate_step',n,true)}
 }
 window.SAMesure=Object.freeze({
  activer(autorise,fn){if(autorise!==true||typeof fn!=='function'){window.SAMesure.retirer();return false;}sink=fn;visible();return true},
  retirer(){sink=null;sent.clear();started=false;step=0}
 });
 function debut(){if(!sink||started||done)return;started=true;emit('estimate_open',0,true);emit('estimate_start',0,true);visible()}
 document.addEventListener('click',e=>{
   const a=e.target.closest('a[href]');if(!a)return;
   const u=new URL(a.href,location.href);
   if(u.protocol==='tel:')emit('phone_click');
   if(['wa.me','api.whatsapp.com'].includes(u.hostname))emit('whatsapp_click');
   if(u.origin===location.origin&&u.pathname===location.pathname&&u.hash==='#formulaire'&&form)emit('estimate_open',0,true);
   if(/^https?:$/.test(u.protocol)&&u.origin===location.origin&&a.hasAttribute('data-document-public'))emit('document_click');
 },true);
 form?.addEventListener('input',debut);
 form?.addEventListener('click',e=>{if(e.target.closest('.pill,[data-next]'))debut()});
 document.addEventListener('sa:lead-confirmed',()=>{done=true;emit('estimate_confirmed',0,true)});
 document.addEventListener('playing',e=>{if(e.target.tagName==='VIDEO'&&!e.target.autoplay)emit('video_play',0,true)},true);
 const obs=new MutationObserver(visible);
 if(form)obs.observe(form,{attributes:true,attributeFilter:['hidden'],subtree:true});
 const rdv=document.querySelector('#rdv');if(rdv)obs.observe(rdv,{childList:true,subtree:true});
 window.addEventListener('pagehide',e=>{if(started&&!done&&!e.persisted)emit('estimate_exit',step,true)});
})();
