export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(url.pathname==='/sitemap.xml'){
      if(!['HEAD','GET'].includes(request.method))return new Response(null,{status:405});
      const catalogue=await env.CATALOGUE.get('published','json');
      if(!catalogue?.products)return new Response(null,{status:503});
      const paths=new Set(['/','/products','/about']);
      for(const item of catalogue.products){
        if(item.active===true && /^[a-zA-Z0-9_-]+$/.test(item.id||''))paths.add('/p/'+item.id);
      }
      const entries=Array.from(paths,path=>'<url><loc>https://mgsnexus.pages.dev'+path+'</loc></url>').join('');
      const xml='<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+entries+'</urlset>';
      return new Response(request.method==='HEAD'?null:xml,{headers:{'content-type':'application/xml; charset=utf-8','cache-control':'no-store'}});
    }
    if(url.pathname.startsWith("/p/"))return productPage(request,env,url);
    if(url.pathname!=='/catalogue.json')return env.ASSETS.fetch(request);
    const json=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
    try {
      if(request.method==='GET'||request.method==='HEAD'){
        const current=env.CATALOGUE&&await env.CATALOGUE.get('published','json');
        if(!current)return env.ASSETS.fetch(request);
        const r=json(current);
        return request.method==='HEAD'?new Response(null,{headers:r.headers}):r;
      }
      if(request.method!=='PUT')return json({error:'Method not allowed'},405);
      if(!env.CATALOGUE||!env.PUBLISH_TOKEN||env.PUBLISH_TOKEN.length<40)return json({error:'Publishing is not configured'},503);
      if(url.hostname!=='mgsnexus.pages.dev'||request.headers.get('Authorization')!=='Bearer '+env.PUBLISH_TOKEN)return json({error:'Unauthorized'},401);
      if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'Send JSON'},415);
      if(+request.headers.get('content-length')>2000000)return json({error:'Too large'},413);
      const body=await request.text();
      if(body.length>2000000)return json({error:'Too large'},413);
      let data;
      try{data=JSON.parse(body)}catch{return json({error:'Invalid JSON'},400)}
      if(!data||!Array.isArray(data.products)||!Array.isArray(data.categories)||!data.version||
          (data.analytics&&!/^(G|GTM)-[A-Z0-9]{5,16}$/.test(data.analytics))||
          data.products.some(p=>!p||p.active!==true||!p.id||!p.name||!p.category||!Array.isArray(p.images)||!p.images.length||!Number.isFinite(p.sellingPrice)))
        return json({error:'Invalid catalogue'},422);
      if(!data.products.length&&request.headers.get('X-Confirm-Empty')!=='yes')return json({error:'Confirm empty catalogue'},409);
      await env.CATALOGUE.put('published',body);
      return json({saved:data.version,count:data.products.length});
    }catch{return json({error:'Storage unavailable'},503)}
  }
};

async function productPage(request,env,url){
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405});
  const id=url.pathname.match(/^\/p\/([a-zA-Z0-9_-]+)\/?$/)?.[1];
  const data=id&&await env.CATALOGUE.get('published','json');
  const p=data?.products?.find(item=>item.active===true&&item.id===id);
  if(!p)return new Response('Product unavailable',{status:404});
  const page=await env.ASSETS.fetch(new Request(new URL('/products',url)));
  if(!page.ok)return page;
  const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const title=escape(p.name+' · ₹'+p.sellingPrice.toLocaleString('en-IN'));
  const description=escape((p.description||p.category).slice(0,160)+' · '+id+' · MGS NEXUS');
  const image=escape(p.images[0].replace('/image/upload/f_auto,q_auto,c_limit,w_1080,h_1080/','/image/upload/c_pad,w_600,h_600,b_white,f_jpg,q_75/'));
  const link=escape(url.origin+'/p/'+id);
  const schema=JSON.stringify({
    '@context':'https://schema.org','@type':'Product',sku:id,name:p.name,
    image:p.images,description:p.description||p.category,category:p.category,
    url:link,offers:{'@type':'Offer',url:link,price:p.sellingPrice,priceCurrency:'INR'}
  }).replaceAll('<','\\u003c');
  const meta=`<script type="application/ld+json">${schema}</script>
<title>${title} | MGS NEXUS</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${link}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="MGS NEXUS">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:image" content="${image}">
<meta property="og:url" content="${link}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${image}">`;
  const html=(await page.text()).replace(/<title>.*?<\/title>\s*<meta name="description"[^>]*>/,()=>meta);
  return new Response(request.method==='HEAD'?null:html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
}
