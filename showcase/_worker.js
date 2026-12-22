// One dedicated KV namespace for this catalogue. Only /catalogue.json reaches the Worker.
export default {
  async fetch(request,env){
    const url=new URL(request.url);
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
