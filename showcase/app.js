const $ = selector => document.querySelector(selector);
const dialog = $('dialog'), search = $('input'), article = $('article');
const stores = {Meesho:'meesho.com', Flipkart:'flipkart.com', Amazon:'amazon.in'};
const track = (event, data) => (window.dataLayer ||= []).push({event,...data});
function add(parent,tag,text){
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}
function link(parent,label,url){
  const a = add(parent,'a',label);
  Object.assign(a,{href:url,target:'_blank',rel:'noopener noreferrer'});
  return a;
}
function start({products,whatsapp}){
  const items = products.filter(p=>p.active && p.images?.length);
  const phone = /^[1-9]\d{7,14}$/.test(whatsapp) && 'https://wa.me/'+whatsapp;
  if(phone) link($('footer .row'),'WhatsApp',phone);
  if(!items.length){
    $('.hero p').textContent='Our first collection of everyday essentials is coming soon to MGS NEXUS.';
    $('.cta').textContent='Find us on Google';
    $('.cta').href=$('footer a').href;
    $('#products h2').textContent='Coming soon';
    $('[role=status]').textContent='We’re preparing our first collection. Each product will have photos, a short description and links to the marketplaces where you can buy it.';
    $('#about p').textContent='MGS NEXUS is an e-commerce brand based in Vellore, Tamil Nadu. Our catalogue will let you browse everyday essentials without creating an account. You’ll complete your order with the seller you choose.';
    return;
  }
  let category='All';
  search.hidden=false;
  function detail(p){
    article.replaceChildren();
    const image=add(article,'img','');
    function show(i){
      image.src=p.images[i];
      image.alt=p.name+' — photo '+(i+1);
    }
    show(0);
    if(p.images.length>1) p.images.forEach((_,i)=>add(article,'button','Photo '+(i+1)).onclick=()=>show(i));
    add(article,'h2',p.name);
    add(article,'small',p.id+' / '+p.category);
    add(article,'p',p.description);
    const list=add(article,'ul','');
    for(const feature of p.features||[]) add(list,'li',feature);
    for(const [store,domain] of Object.entries(stores)){
      let url;
      try{url=new URL(p[store.toLowerCase()])}catch{continue}
      if(url.protocol!=='https:' || ![domain,'www.'+domain].includes(url.hostname)) continue;
      link(article,'Buy on '+store,url.href).onclick=()=>track(store.toLowerCase()+'_click',{product_id:p.id});
    }
    if(phone && p.whatsapp) link(article,'Order on WhatsApp',phone+'?text='+encodeURIComponent('Hi MGS NEXUS, please confirm the price and availability of '+p.name+' ('+p.id+').')).onclick=()=>track('whatsapp_click',{product_id:p.id});
    if(!article.querySelector('a')) add(article,'p','Ordering is currently unavailable.');
    const share=add(article,'button','Share product');
    share.onclick=async()=>{
      const url=location.href;
      try{
        if(navigator.share) await navigator.share({title:p.name,url});
        else {await navigator.clipboard.writeText(url);share.textContent='Link copied'}
        track('share',{product_id:p.id});
      }catch(e){if(e.name!=='AbortError') share.textContent=url}
    };
    dialog.showModal();
    dialog.scrollTop=0;
    track('view_item',{ecommerce:{items:[{item_id:p.id,item_name:p.name}]}});
  }
  function route(){
    const item=items.find(p=>location.hash==='#item-'+encodeURIComponent(p.id));
    if(item) detail(item);
    else dialog.close();
  }
  dialog.onclose=()=>{if(location.hash.startsWith('#item-')) history.replaceState(null,'','#products')};
  window.addEventListener('hashchange',route);
  function render(){
    const grid=$('#cards');
    grid.replaceChildren();
    for(const btn of $('#filters').children) btn.setAttribute('aria-pressed',btn.textContent===category);
    const query=search.value.trim().toLowerCase();
    for(const p of items){
      if(category!=='All' && p.category!==category) continue;
      if(![p.name,p.category,p.id,p.description].join(' ').toLowerCase().includes(query)) continue;
      const card=add(grid,'button','');
      Object.assign(add(card,'img',''),{src:p.images[0],alt:p.name,loading:'lazy'});
      add(card,'small',p.category);
      add(card,'h3',p.name);
      add(card,'p',p.description);
      card.onclick=()=>location.hash='item-'+encodeURIComponent(p.id);
    }
    $('[role=status]').textContent=grid.childElementCount ? grid.childElementCount+' results' : 'No matches. Try another category or search term.';
  }
  for(const name of new Set(['All',...items.map(p=>p.category)])){
    add($('#filters'),'button',name).onclick=()=>{category=name;render();track('view_item_list',{item_list_name:name})};
  }
  search.oninput=render;
  search.onchange=()=>track('search',{search_term:search.value});
  render();
  route();
}
fetch('catalogue.json').then(r=>r.json()).then(start).catch(()=>{
  $('[role=status]').textContent='Unable to load the collection. Please refresh the page.';
});
