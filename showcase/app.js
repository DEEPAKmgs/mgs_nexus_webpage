'use strict';
const $=s=>document.querySelector(s);
const home=!$('.search'), dialog=$('#detail'), statusLine=$('[role=status]');
const vendors=['Meesho','Flipkart','Amazon','WhatsApp'];
const hosts=[['meesho.com','www.meesho.com'],['flipkart.com','www.flipkart.com','dl.flipkart.com','fkrt.it'],['amazon.in','www.amazon.in','amzn.in','amzn.to'],['wa.me','api.whatsapp.com']];
function destination(p,i){
  let raw=p.buyLinks?.[vendors[i].toLowerCase()];
  if(typeof raw!=='string'||!/^https:\/\//i.test(raw)||/[\s\\]/.test(raw))return;
  try{
    const u=new URL(raw);
    if(u.username||u.password||u.port||!hosts[i].includes(u.hostname)||u.pathname==='/')return;
    if(i===3){
      const number=u.hostname==='wa.me'?u.pathname.slice(1).replace(/\/$/,''):u.pathname==='/send'?u.searchParams.get('phone'):'';
      if(!/^[1-9]\d{7,14}$/.test(number))return;
      return 'https://wa.me/'+number+'?text='+encodeURIComponent('Hi MGS NEXus, I’m interested in '+p.name+' ('+p.id+'). Please confirm the price and availability.');
    }
    return u.href;
  }catch{return}
}
function node(parent,tag,text='',cls=''){
  const el=document.createElement(tag);
  el.textContent=text;el.className=cls;parent.append(el);return el;
}
function photo(parent,src,alt){
  const img=node(parent,'img');img.alt=alt;img.loading='lazy';
  img.onerror=()=>{img.onerror=null;img.src='/logo.webp';img.alt='Photo unavailable – '+alt};
  img.src=src;return img;
}
const rupees=n=>'₹'+n.toLocaleString('en-IN',{maximumFractionDigits:2});
function price(parent,p){
  const box=node(parent,'div',rupees(p.sellingPrice),'prices');
  if(p.mrp>p.sellingPrice)node(box,'del',rupees(p.mrp));
}
const productPath=p=>'#item-'+encodeURIComponent(p.id);
const item=p=>({item_id:p.id,item_name:p.name,item_category:p.category,price:p.sellingPrice});
const measure=(name,p,extra={})=>metrics.send(name,{product_id:p.id,...extra},{currency:'INR',value:p.sellingPrice,items:[item(p)]});
function detail(p){
  const box=$('.content');box.replaceChildren();
  const left=node(box,'div'),right=node(box,'div');
  const image=photo(node(left,'div','','gallery'),p.images[0],p.name);
  if(p.images.length>1){
    const thumbs=node(left,'div','','thumbs');
    p.images.forEach((src,i)=>{
      const button=node(thumbs,'button');
      button.setAttribute('aria-pressed',String(i===0));
      photo(button,src,'Photo '+(i+1));
      button.onclick=()=>{
        image.src=src;image.alt=p.name+' – photo '+(i+1);
        for(const b of thumbs.children)b.setAttribute('aria-pressed',String(b===button));
      };
    });
  }
  node(right,'small',p.category+' / '+p.id);
  node(right,'h2',p.name).id='itemName';price(right,p);
  if(p.description)node(right,'p',p.description);
  node(right,'h3','Choose where to buy');
  vendors.forEach((label,i)=>{
    const url=destination(p,i), key=label.toLowerCase();
    const option=node(right,url?'a':'button','','option '+key);
    node(option,'b',['m','F','a','☏'][i]).setAttribute('aria-hidden','true');
    node(option,'span','Buy on '+label);
    if(url){
      Object.assign(option,{href:url,rel:'noopener noreferrer',target:'_blank'});
      option.onclick=e=>{
        if(window.MGS_DEMO){e.preventDefault();$('.note').textContent='Demo only · '+label+' selected. No order was placed.'}
        measure('platform_click',p,{platform:key});
      };
    }else{option.disabled=true;node(option,'i','Unavailable')}
  });
  node(right,'p','Confirm final price and delivery with your chosen seller.','note');
  const share=node(right,'button','Share product','share');
  share.onclick=async()=>{
    const url=location.origin+"/p/"+encodeURIComponent(p.id);
    try{
      if(navigator.share)await navigator.share({title:p.name,url});
      else {await navigator.clipboard.writeText(url);share.textContent='Link copied'}
      metrics.send('share',{item_id:p.id,content_type:'product'});
    }catch(e){if(e.name!=='AbortError')share.textContent=url}
  };
  dialog.showModal();dialog.scrollTop=0;
  measure('view_item',p);
}
const params=new URLSearchParams(location.search),savedOnly=!home&&params.get('saved')==='1';
let wishes=new Set();
try{wishes=new Set(JSON.parse(localStorage.getItem('mgs.wishes')||'[]'))}catch{}
function highlights(data,items){
 const box=$('#slider');if(!box)return;
 const shops=vendors.slice(0,3).filter((_,i)=>items.some(p=>destination(p,i)));
 const reviews=(data.reviews||[]).filter(r=>r.name&&r.text&&Number.isFinite(r.rating)&&r.rating>=1&&r.rating<=5);
 const area=$('#reviews');
 for(const r of reviews){
   area.hidden=false;const q=node(area,'blockquote');node(q,'strong','★ '+r.rating+'/5'+' · '+r.name+' · '+r.platform);node(q,'p',r.text)
 }
 const wrap=$('#slides'),ctrl=$('#controls'),first=wrap.firstElementChild;
 const date=new Date(Date.now()+19800000).toISOString().slice(0,10);
 const defaults=[
 ['Brand','Smart shopping.','Simple living.','Everyday essentials & digital products','Explore products','/products'],
 ['Marketplaces','One brand.','Multiple platforms.','Order our products on','Shop now','/products?market=1'],
 ['Reviews','Real customers.','Real experiences.','What customers say','Read reviews','#reviews']];
 let slides=[];
 for(const [type,line,accent,sub,cta,url] of defaults){
  const row=data.banners?.find(r=>r.type===type);
  if(row&&(!row.active||row.start>date||(row.end&&row.end<date)))continue;
  if(type==='Marketplaces'&&!shops.length||type==='Reviews'&&!reviews.length)continue;
  const el=node(wrap,'div','','slide'),title=node(el,type==='Brand'?'h1':'h2',row?.heading||line);
  if(!row?.heading){node(title,'br');node(title,'em',accent)}
  node(el,'p',row?.sub||sub);
  if(type==='Marketplaces')node(el,'strong',shops.join('  •  '));
  if(type==='Reviews'){const r=reviews[0];node(el,'strong','★ '+r.rating+'/5'+'  '+r.name);node(el,'p',r.text.length>90?r.text.slice(0,87)+'…':r.text)}
  node(el,'a',(row?.button||cta)+' →','cta').href=row?.url&&/^\/(?:products|about|p\/[\w-]+)(?:\?[^\s]*)?$/.test(row.url)?row.url:url;
  slides.push({el,image:row?.image,order:Number(row?.order)||slides.length+1})
 }
 if(!slides.length)return;
 first.remove();slides.sort((a,b)=>a.order-b.order);
 let i=0,paused=matchMedia('(prefers-reduced-motion: reduce)').matches,start=0,timer;
 const dots=[];
 function show(n){
  i=(n+slides.length)%slides.length;
  slides.forEach(({el},k)=>{el.hidden=k!==i;dots[k]?.setAttribute('aria-pressed',String(k===i))});
  let img=slides[i].image;
  box.style.setProperty('--picture',/^https:\/\/res\.cloudinary\.com\/[\w.,/=-]+$/.test(img)?'url("'+img+'")':'url("/hero.jpg")');
  clearTimeout(timer);if(!paused&&slides.length>1)timer=setTimeout(()=>show(i+1),5000)
 }
 function control(label,text,cb){const b=node(ctrl,'button',text);b.setAttribute('aria-label',label);b.onclick=cb;return b}
 if(slides.length>1){
  control('Previous slide','‹',()=>show(i-1));
  slides.forEach((_,k)=>dots.push(control('Slide '+(k+1),'●',()=>show(k))));
  control('Next slide','›',()=>show(i+1));
  const pause=control('Pause slideshow','',()=>{paused=!paused;syncControl();show(i)});
  pause.className='autoplay';
  pause.innerHTML='<svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="currentColor"><g class="bars"><rect x="4" y="3" width="4" height="14" rx="1.5"/><rect x="12" y="3" width="4" height="14" rx="1.5"/></g><path class="play" d="M5 4Q5 2 7 3L17 9Q19 10 17 11L7 17Q5 18 5 16Z"/></svg>';
  function syncControl(){
    pause.classList.toggle('paused',paused);
    pause.setAttribute('aria-label',paused?'Play slideshow':'Pause slideshow');
  }
  syncControl();
  box.ontouchstart=e=>start=e.touches[0].clientX;
  box.ontouchend=e=>{let dx=e.changedTouches[0].clientX-start;if(Math.abs(dx)>50)show(i-Math.sign(dx))};
  wrap.onfocusin=()=>clearTimeout(timer);wrap.onfocusout=()=>show(i)
 }
 show(0)
}
function card(p){
  const article=node($('#cards'),'article','','card');
  const a=node(article,'a','','photo');a.href=productPath(p);
  photo(a,p.images[0],p.name);
  const heart=node(article,'button','','like');
  function update(){heart.textContent=wishes.has(p.id)?'♥':'♡';heart.setAttribute('aria-pressed',String(wishes.has(p.id)));heart.setAttribute('aria-label','Wishlist '+p.name)}
  update();heart.onclick=()=>{
   if(wishes.has(p.id))wishes.delete(p.id);else wishes.add(p.id);
   try{localStorage.setItem('mgs.wishes',JSON.stringify([...wishes]))}catch{}
   update();if(savedOnly)$('input').dispatchEvent(new Event('input'))
  };
  const discount=Math.floor(100*(p.mrp-p.sellingPrice)/p.mrp);
  if(discount>0)node(a,'span',discount+'% OFF','discount');
  node(article,'small',p.category);
  const title=node(node(article,'h3'),'a',p.name);title.href=a.href;
  price(article,p);
  const canBuy=vendors.some((_,i)=>destination(p,i));
  const buy=node(article,'button',canBuy?'Buy Now':'Currently unavailable','buy');
  buy.disabled=!canBuy;
  buy.onclick=()=>{measure('buy_now_click',p);location.hash=productPath(p)};
  a.onclick=title.onclick=()=>measure('select_item',p);
}
function start(data){
  metrics.init(data.analytics);
  const items=data.products.filter(p=>p.active===true&&p.images?.length);
  if(home)highlights(data,items);
  else{
   $('input').value=params.get('q')||'';
   if(savedOnly||params.has('market')){
     $('h1').textContent=savedOnly?'My wishlist':'Marketplace products';
     node($('.intro div'),'a','View all products →').href='/products';
   }
  }
  if(!items.length){
    if(home){
      $('.cta').textContent='Find us on Google';$('.cta').href=$('footer a').href;
      $('#products h2').textContent='Coming soon';$('.all').hidden=true;
    }else{$('.tools').hidden=$('.search').hidden=true}
    statusLine.textContent='We’re preparing our first collection. Check back soon for new arrivals.';
    return;
  }
  const categories=[...new Set(items.map(p=>p.category))];
  let category=new URLSearchParams(location.search).get('category');
  if(!categories.includes(category))category='';
  categories.sort((a,b)=>{const order=c=>Number(data.categories?.find(x=>x.name===c)?.order)||9999;return order(a)-order(b)});
  let limit=12;
  function render(){
    const grid=$('#cards');grid.replaceChildren();
    let list=items.filter(p=>p.featured).slice(0,8);
    if(home){
      if(!list.length)list=items.slice(-8).reverse();else $('#products h2').textContent='Featured products'
      statusLine.hidden=true;
    }else{
      const query=$('input').value.toLowerCase().trim();
      list=items.filter(p=>(!savedOnly||wishes.has(p.id))&&(!params.has("market")||[0,1,2].some(i=>destination(p,i)))&&(!category||p.category===category)&&[p.name,p.id,p.description,p.category].join(' ').toLowerCase().includes(query));
      const sort=$('select').value;
      if(sort==='new')list.sort((a,b)=>b.id.localeCompare(a.id,'en',{numeric:true}));
      else list.sort((a,b)=>sort==='featured'?Number(b.featured)-Number(a.featured):(a.sellingPrice-b.sellingPrice)*(sort==='low'?1:-1));
      for(const btn of $('#filters').children)btn.setAttribute('aria-pressed',String(btn.value===category));
      statusLine.textContent=list.length?list.length+' product'+(list.length===1?'':'s'):savedOnly?'No matching favourites. Tap a heart to save products on this device.':'No matching products. Try a different search or category.';
      $('#more').hidden=list.length<=limit;list=list.slice(0,limit);
    }
    list.forEach(card);
    if(list.length)metrics.send('view_item_list',{item_list_name:home?'Home':category||'All'},{items:list.slice(0,200).map(item)});
  }
  if(home){
    $('#categories').hidden=false;
    for(const c of categories){
      const a=node($('#tiles'),'a');a.href='/products?category='+encodeURIComponent(c);
      photo(a,data.categories?.find(x=>x.name===c)?.image||items.find(p=>p.category===c).images[0],'');
      node(a,'span',c);
    }
  }else{
    const reset=()=>{limit=12;render()};
    for(const c of ['',...categories]){
      const b=node($('#filters'),'button',c||'All');b.value=c;
      b.onclick=()=>{
        category=c;history.replaceState(null,'',location.pathname+(c?'?category='+encodeURIComponent(c):''));reset();
        metrics.send('category_filter',{category:c||'All'});
      };
    }
    $('input').oninput=reset;$('select').onchange=reset;
    $('#more').onclick=()=>{limit+=12;render()};
  }
  function route(){
    const shared=location.pathname.match(/^\/p\/([a-zA-Z0-9_-]+)\/?$/)?.[1];
    if(shared&&!location.hash){const item=items.find(p=>p.id===shared);if(item){detail(item);return}}
    const p=items.find(p=>location.hash===productPath(p));
    if(p)detail(p);else dialog.close();
  }
  $('.close').onclick=()=>dialog.close();
  dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
  dialog.onclose=()=>{if(location.pathname.startsWith('/p/'))history.replaceState(null,'','/products');else if(location.hash.startsWith('#item-'))history.replaceState(null,'',location.pathname+location.search)};
  window.addEventListener('hashchange',route);render();route();
}
(window.MGS_DEMO?Promise.resolve(window.MGS_DEMO):fetch('/catalogue.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()}))
  .then(start).catch(()=>{statusLine.hidden=false;statusLine.textContent='We couldn’t load the collection. Please refresh or contact us below.'});
