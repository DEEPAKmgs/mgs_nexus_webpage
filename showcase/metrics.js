// Direct GA4 OR a GTM container. No tags before consent. Never forward destination URLs.
const metrics=(()=>{
  let enabled=false,direct=false;
  const layer=window.dataLayer=window.dataLayer||[];
  function gtag(){layer.push(arguments)}
  function init(id){
    if(window.MGS_DEMO||! /^(G|GTM)-[A-Z0-9]{5,16}$/.test(id))return;
    direct=id.startsWith('G-');
    const panel=document.querySelector('#privacy');
    const prefs=document.querySelector('#preferences');
    const key='mgs.analytics';
    let permission;
    try{permission=localStorage.getItem(key)}catch{}
    function enable(){
      if(enabled)return;
      const script=document.createElement('script');
      script.async=true;
      if(direct){
        window.gtag=gtag;gtag('js',new Date());
        gtag('config',id,{allow_google_signals:false,allow_ad_personalization_signals:false});
        script.src='https://www.googletagmanager.com/gtag/js?id='+id;
      }else{
        layer.push({'gtm.start':Date.now(),event:'gtm.js'});
        script.src='https://www.googletagmanager.com/gtm.js?id='+id;
      }
      document.head.append(script);enabled=true;
    }
    prefs.hidden=false;prefs.onclick=()=>panel.hidden=false;
    function choose(value){
      try{localStorage.setItem(key,value)}catch{}
      panel.hidden=true;
      if(value==='allow')enable();
      else if(enabled)location.reload();
    }
    document.querySelector('#allow').onclick=()=>choose('allow');
    document.querySelector('#decline').onclick=()=>choose('decline');
    if(permission==='allow')enable();else if(permission!=='decline')panel.hidden=false;
  }
  function send(event,params={},ecommerce){
    if(!enabled)return;
    if(direct)gtag('event',event,{...params,...ecommerce});
    else{
      layer.push({ecommerce:null,platform:null,product_id:null});
      layer.push({event,...params,ecommerce});
    }
  }
  return {init,send};
})();
