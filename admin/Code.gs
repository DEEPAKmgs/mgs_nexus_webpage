/** @OnlyCurrentDoc */
const URL_ = 'https://mgsnexus.pages.dev/catalogue.json';
const HEADERS_ = {
  Products: ['Product ID','Product name','Category','MRP','Selling price','Featured','Active','Description'],
  'Product Images':['Product ID','Image 1','Image 2','Image 3','Image 4','Image 5'],
  'Purchase Links':['Product ID','Meesho','Flipkart','Amazon','WhatsApp'],
  Categories:['Category ID','Category name','Image URL','Active']
};
const STORES_=['meesho','flipkart','amazon','whatsapp'];
const book_=()=>SpreadsheetApp.getActiveSpreadsheet();
const tab_=n=>book_().getSheetByName(n);
const props_=()=>PropertiesService.getScriptProperties();
const ui_=()=>SpreadsheetApp.getUi();
function locked_(fn){
  const lock=LockService.getDocumentLock();
  lock.waitLock(20000);
  try{return fn()}finally{SpreadsheetApp.flush();lock.releaseLock()}
}
function onOpen(){
  ui_().createMenu('MGS NEXus')
    .addItem('Add new product','addProduct').addItem('Upload product images','uploadImages')
    .addItem('Manage purchase links','editLinks').addItem('Preview product','previewProduct')
    .addSeparator().addItem('Manage categories','manageCategories').addItem('Upload category image','categoryUpload')
    .addItem('Manage banners','manageBanners').addItem('Upload banner image','bannerUpload').addItem('Preview banner','previewBanner').addItem('Manage reviews','manageReviews')
    .addSeparator().addItem('Validate products','validateProducts').addItem('Publish to website','publishNow')
    .addItem('Check live catalogue','checkLive').addSeparator()
    .addItem('Connections and automation','connections').addItem('Set up sheets','setup').addToUi();
}
function setup(){
  locked_(()=>{
    const ss=book_();
    for(const [n,h] of Object.entries(HEADERS_)){
      let t=tab_(n);
      if(!t&&n==='Products'&&tab_('Sheet1')&&!tab_('Sheet1').getLastRow())t=tab_('Sheet1').setName(n);
      t=t||ss.insertSheet(n);
      if(t.getLastRow()&&t.getRange(1,1,1,h.length).getValues()[0].join('|')!==h.join('|'))throw Error('Check column names on '+n);
      t.getRange(1,1,1,h.length).setValues([h]).setBackground('#06142c').setFontColor('#d1ff49').setFontWeight('bold');
      t.setFrozenRows(1);t.setFrozenColumns(1);t.setRowHeight(1,38);
      t.setColumnWidths(1,h.length,190);t.setColumnWidth(1,120);
      t.setTabColor(n==='Products'?'#628700':'#234681');
      t.getRange(2,1,t.getMaxRows()-1,h.length).setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    }
    const p=tab_('Products'),c=tab_('Categories');
    const boxes=SpreadsheetApp.newDataValidation().requireCheckbox().setAllowInvalid(false).build();
    p.getRange('F2:G').setDataValidation(boxes);
    c.getRange('D2:D').setDataValidation(boxes);
    p.getRange('C2:C').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(c.getRange('B2:B'),true).setAllowInvalid(false).build());
    p.getRange('D2:E').setNumberFormat('"₹"#,##0.00').setDataValidation(SpreadsheetApp.newDataValidation().requireNumberGreaterThan(0).setAllowInvalid(false).build());
    p.setColumnWidth(8,320);p.setColumnWidths(4,4,114);
    if(!rows_('Categories').length){
      c.getRange(2,1,4,4).setValues(['Kitchen','Home Essentials','Electronics','Accessories'].map((n,i)=>['CAT00'+(i+1),n,'',true]));
    }
    setupDesign();
    if(!props_().getProperty('PUBLISH_TOKEN'))props_().setProperty('PUBLISH_TOKEN',Utilities.getUuid().replace(/-/g,'')+Utilities.getUuid().replace(/-/g,''));
    ss.setActiveSheet(p);
  });
  onOpen();book_().toast('Start with MGS NEXus → Add new product.','Catalogue ready');
}
function rows_(name){
  const t=tab_(name),h=HEADERS_[name];
  if(!t||t.getRange(1,1,1,h.length).getValues()[0].join('|')!==h.join('|'))throw Error('Check setup and headers on '+name);
  const rows=t.getLastRow()<2?[]:t.getRange(2,1,t.getLastRow()-1,h.length).getValues();
  // Sheets initializes checkbox ranges to false, even in unused rows.
  while(rows.length&&!rows[rows.length-1].some(v=>v!==''&&v!==false))rows.pop();
  return rows;
}
function next_(prefix,rows){
  let n=Number(props_().getProperty(prefix)||0);
  for(const [id] of rows)if(String(id).startsWith(prefix))n=Math.max(n,Number(String(id).slice(prefix.length))||0);
  props_().setProperty(prefix,String(++n));return prefix+String(n).padStart(3,'0');
}
function sync_(){
  const products=rows_('Products'),cats=rows_('Categories');
  for(const [rs,t,prefix] of [[products,'Products','MGS'],[cats,'Categories','CAT']]){
    rs.forEach((r,i)=>{
      if(r[1]&&!r[0]){r[0]=next_(prefix,rs);tab_(t).getRange(i+2,1).setValue(r[0])}
    });
  }
  for(const t of ['Product Images','Purchase Links']){
    const ids=new Set(rows_(t).map(r=>r[0]));
    for(const [id] of products)if(id&&!ids.has(id)){tab_(t).appendRow([id]);ids.add(id)}
  }
}
function onEdit(e){
  if(e&&['Reviews','Banners'].includes(e.range.getSheet().getName())){
    locked_(()=>{reviewIds_();dirty_()});return
  }
  if(!e||!Object.prototype.hasOwnProperty.call(HEADERS_,e.range.getSheet().getName()))return;
  if(e.range.getColumn()<=2)locked_(sync_);
  dirty_();
}
function dirty_(){props_().setProperty('dirty',String(Date.now()))}
function index_(rows,name){
  const m=new Map();
  rows.forEach((r,i)=>{
    if(!r.some(v=>v!==''&&v!==false))return;
    if(!r[0]||m.has(r[0]))throw Error(name+' row '+(i+2)+': missing or duplicate ID');
    m.set(r[0],r);
  });
  return m;
}
function link_(raw,i){
  const value=String(raw||'').trim();
  if(!value)return '';
  const hosts=['(?:www\\.)?meesho\\.com','(?:(?:www\\.|dl\\.)?flipkart\\.com|fkrt\\.it)','(?:(?:www\\.)?amazon\\.in|amzn\\.(?:in|to))'];
  if(i===3){
    const m=value.match(/^https:\/\/(?:wa\.me\/|api\.whatsapp\.com\/send\?phone=)([1-9]\d{7,14})\/?(?:[?&][^\s]*)?$/i);
    if(m)return 'https://wa.me/'+m[1];
  }else if(new RegExp('^https://'+hosts[i]+'/[^/?#][^\\s]*$','i').test(value)&&!/[\s\\]/.test(value)&&!value.includes('/../'))return value;
  throw Error('Invalid '+STORES_[i]+' link. Enter a full HTTPS product URL or leave blank.');
}
function image_(s){
  if(!/^https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/[^\s\\]+$/.test(String(s)))throw Error('Use a Cloudinary image URL.');
  return s;
}
function catalogue_(read,analytics,preview){
  if(analytics&&!/^(G|GTM)-[A-Z0-9]{5,16}$/.test(analytics))throw Error('Check analytics ID');
  const products=[],categories=[],warnings=[];
  const ps=index_(read('Products'),'Products'),cs=index_(read('Categories'),'Categories');
  const images=index_(read('Product Images'),'Images'),links=index_(read('Purchase Links'),'Links');
  const names=new Set();
  for(const [id,name,url,active] of cs.values()){
    if(!name||names.has(name))throw Error('Missing or duplicate category name '+id);
    names.add(name);
    if(active===true||preview)categories.push({name:String(name),image:url?image_(url):''});
  }
  for(const [id,name,cat,mrp,sellingPrice,featured,active,description] of ps.values()){
    if(preview?id!==preview:active!==true)continue;
    try{
      if(!/^MGS\d{3,}$/.test(id)||!String(name).trim()||!names.has(cat))throw Error('Check product ID, name and category');
      if(!categories.some(c=>c.name===cat)){warnings.push(id+' hidden by category');continue}
      if(!Number.isFinite(mrp)||!Number.isFinite(sellingPrice)||sellingPrice<=0||mrp<sellingPrice)throw Error('Check MRP and selling price');
      const pics=(images.get(id)||[]).slice(1).filter(Boolean).map(image_);
      if(!pics.length)throw Error('Upload a product photo');
      const buyLinks={};
      STORES_.forEach((key,i)=>buyLinks[key]=link_((links.get(id)||[])[i+1],i));
      if(!Object.values(buyLinks).some(Boolean))warnings.push(id+' has no buying links');
      products.push({id,name:String(name).trim(),category:String(cat),mrp,sellingPrice,featured:featured===true,active:true,description:String(description||''),images:pics,buyLinks});
    }catch(e){throw Error(id+' · '+e.message)}
  }
  return {data:{categories:categories.filter(c=>products.some(p=>p.category===c.name)),products,analytics:analytics||''},warnings};
}
function read_(preview){sync_();const out=catalogue_(rows_,props_().getProperty('ANALYTICS'),preview);if(!preview)designData_(out.data);return out}
function validateProducts(){
  const v=locked_(()=>read_());
  ui_().alert(v.data.products.length+' products ready. '+v.warnings.join('\n'));
}
function save_(allowEmpty){
  const store=props_(),token=store.getProperty('PUBLISH_TOKEN'),stamp=store.getProperty('dirty');
  if(!token)throw Error('Run setup first');
  const {data,warnings}=read_();
  if(!data.products.length&&!allowEmpty)return 'empty';
  data.version=Utilities.getUuid();
  const response=UrlFetchApp.fetch(URL_,{method:'put',contentType:'application/json',payload:JSON.stringify(data),
    headers:{Authorization:'Bearer '+token,'X-Confirm-Empty':allowEmpty?'yes':'no'},followRedirects:false,muteHttpExceptions:true});
  if(response.getResponseCode()!==200)throw Error('Publish failed (HTTP '+response.getResponseCode()+'). Check Cloudflare binding and secret.');
  const result=JSON.parse(response.getContentText());
  if(result.saved!==data.version||result.count!==data.products.length)throw Error('No matching publication receipt');
  store.setProperties({lastVersion:data.version,lastStatus:'Saved '+result.count+' products at '+new Date().toISOString()});
  if(store.getProperty('dirty')===stamp)store.deleteProperty('dirty');
  return store.getProperty('lastStatus')+'\n'+warnings.join('\n');
}
function publishNow(){
  let r=locked_(()=>save_(false));
  if(r==='empty'){
    if(ui_().alert('Publish an empty collection?','This hides all products on the website.',ui_().ButtonSet.YES_NO)!==ui_().Button.YES)return;
    r=locked_(()=>save_(true));
  }
  ui_().alert(r+'\nAllow a few minutes, then use Check live catalogue.');
}
function autoPublish(){
  const store=props_(),stamp=store.getProperty('dirty');
  if(!stamp||Date.now()-Number(stamp)<60000)return;
  try{locked_(()=>{
    if(store.getProperty('dirty')!==stamp)return;
    if(save_(false)==='empty'){
      store.setProperty('lastStatus','Empty catalogue held for manual confirmation');
      if(store.getProperty('dirty')===stamp)store.deleteProperty('dirty');
    }
  })}catch(e){store.setProperty('lastStatus','Automatic update paused. '+e.message)}
}
function checkLive(){
  const r=JSON.parse(UrlFetchApp.fetch(URL_).getContentText()),s=props_();
  ui_().alert((r.version&&r.version===s.getProperty('lastVersion')?'Verified live':'No matching live version yet')+' · '+r.products.length+' products\n'+(s.getProperty('lastStatus')||''));
}
function addProduct(){panel_('Add new product')}
function uploadImages(){panel_('Upload product images')}
function editLinks(){panel_('Manage purchase links')}
function previewProduct(){panel_('Preview product')}
function connections(){panel_('Connections and automation')}
function panel_(mode){
  const html=HtmlService.createHtmlOutput(PANEL_.replace('__MODE__',mode)).setWidth(520).setHeight(580);
  ui_().showModalDialog(html,mode);
}
function initialData(){
  return locked_(()=>{
    sync_();
    const s=props_(),range=book_().getActiveRange();
    return {products:rows_('Products').filter(r=>r[0]).map(r=>[r[0],String(r[1])]),
      picked:range?String(range.getSheet().getRange(range.getRow(),1).getValue()):'',
      cats:rows_('Categories').filter(r=>r[3]===true).map(r=>String(r[1])),
      cloud:s.getProperty('CLOUD_NAME')||'',analytics:s.getProperty('ANALYTICS')||'',
      connected:!!s.getProperty('CLOUD_SECRET'),auto:ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='autoPublish'),
      status:s.getProperty('lastStatus')||'No publication yet'};
  });
}
function saveConnections(d){
  const s=props_(),v={ANALYTICS:d.analytics.trim(),CLOUD_NAME:d.cloud.trim()};
  if(v.CLOUD_NAME&&!/^[a-zA-Z0-9_-]+$/.test(v.CLOUD_NAME))throw Error('Invalid cloud name');
  if(v.ANALYTICS&&!/^(G|GTM)-[A-Z0-9]{5,16}$/.test(v.ANALYTICS))throw Error('Invalid analytics ID');
  if(d.key||d.secret){if(!d.key||!d.secret||!v.CLOUD_NAME)throw Error('Provide all Cloudinary fields');v.CLOUD_KEY=d.key.trim();v.CLOUD_SECRET=d.secret.trim()}
  if(d.token){if(!/^[a-zA-Z0-9_-]{40,128}$/.test(d.token))throw Error('Use 40–128 random letters, digits, - or _');v.PUBLISH_TOKEN=d.token}
  s.setProperties(v);
  for(const t of ScriptApp.getProjectTriggers())if(t.getHandlerFunction()==='autoPublish')ScriptApp.deleteTrigger(t);
  if(d.auto)ScriptApp.newTrigger('autoPublish').timeBased().everyMinutes(5).create();
  dirty_();return 'Saved. '+(d.auto?'Auto-publish checks every five minutes.':'Use Publish to website when ready.');
}
function createProduct(d){
  return locked_(()=>{
    if(!d.name.trim()||[d.name,d.description].some(s=>/^\s*=/.test(s))||!rows_('Categories').some(r=>r[1]===d.category&&r[3]===true))throw Error('Check name, description and category.');
    const mrp=Number(d.mrp),price=Number(d.price);
    if(!(price>0&&mrp>=price))throw Error('Check prices.');
    const id=next_('MGS',rows_('Products'));
    const row=rows_('Products').length+2,p=tab_('Products');
    if(row>p.getMaxRows())p.insertRowsAfter(p.getMaxRows(),100);
    p.getRange(row,1,1,8).setValues([[id,d.name.trim(),d.category,mrp,price,d.featured===true,false,d.description.trim()]]);
    sync_();dirty_();book_().setActiveSheet(p);p.getRange(row,1).activate();
    return id+' saved as a draft. Upload photos, add links, then tick Active in Products.';
  });
}
function row_(name,id){
  const rows=rows_(name);
  if(!/^MGS\d{3,}$/.test(id)||!index_(rows,name).has(id))throw Error('Choose a product first');
  return rows.findIndex(r=>r[0]===id)+2;
}
function getItem(id,mode){
  if(mode==='Preview product')return locked_(()=>read_(id).data.products[0]);
  const n=mode==='Manage purchase links'?'Purchase Links':'Product Images';
  return tab_(n).getRange(row_(n,id),2,1,HEADERS_[n].length-1).getDisplayValues()[0];
}
function saveLinks(id,links){
  return locked_(()=>{
    const n='Purchase Links';
    tab_(n).getRange(row_(n,id),2,1,4).setValues([STORES_.map((_,i)=>link_(links[i],i))]);
    dirty_();return 'Links saved for '+id;
  });
}
function uploadPhoto(id,slot,file){
  if(!Number.isInteger(slot)||slot<1||slot>5||!/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(file)||file.length>6000000)throw Error('Invalid photo or file too large');
  const [n,col]=mediaTarget_(id,slot),row=mediaRow_(n,id),old=tab_(n).getRange(row,col).getValue();
  const s=props_(),cloud=s.getProperty('CLOUD_NAME'),key=s.getProperty('CLOUD_KEY'),secret=s.getProperty('CLOUD_SECRET');
  if(!cloud||!key||!secret)throw Error('Set Cloudinary details in Connections and automation.');
  const public_id='MGS-NEXUS/'+id+'/photo-'+slot+'-'+Utilities.getUuid(), timestamp=Math.floor(Date.now()/1000);
  const asset_folder='MGS-NEXUS/'+id;
  const signed='asset_folder='+asset_folder+'&overwrite=false&public_id='+public_id+'&timestamp='+timestamp+secret;
  const signature=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,signed,Utilities.Charset.UTF_8).map(b=>('0'+(b&255).toString(16)).slice(-2)).join('');
  const r=UrlFetchApp.fetch('https://api.cloudinary.com/v1_1/'+cloud+'/image/upload',{method:'post',payload:{api_key:key,file,asset_folder,overwrite:'false',public_id,timestamp:String(timestamp),signature},followRedirects:false,muteHttpExceptions:true});
  if(r.getResponseCode()===403)throw Error('Cloudinary denied the upload. Check Contributor access on the MGS-NEXUS folder.');
  if(r.getResponseCode()!==200)throw Error('Cloudinary upload failed ('+r.getResponseCode()+'). Check account and keys.');
  const result=JSON.parse(r.getContentText());
  if(result.public_id!==public_id)throw Error('Upload receipt did not match');
  const url=image_(result.secure_url).replace('/image/upload/','/image/upload/f_auto,q_auto,c_limit,w_1080,h_1080/');
  return locked_(()=>{
    const cell=tab_(n).getRange(mediaRow_(n,id),col);
    if(cell.getValue()!==old)throw Error('Photo changed during upload. Refresh and check images.');
    cell.setValue(url);dirty_();return url;
  });
}
const PANEL_=`<!doctype html><html><head><base target="_top">
<style>
*{box-sizing:border-box}body{font:14px/1.45 Arial;color:#081833;margin:10px 18px}
label{display:block;font-weight:bold;margin:10px 0}input:not([type=checkbox]),select,textarea{width:100%;font:inherit;padding:8px;border:1px solid #bdc9d6;border-radius:7px;display:block;margin-top:3px}
button{background:#081833;color:#d3ff51;border:0;padding:12px 18px;font-weight:bold;border-radius:30px;cursor:pointer}button:disabled{opacity:.55}
img{width:22%;height:96px;object-fit:contain;background:#f1f4f9;margin:3px;border-radius:6px}
p{color:#415574;overflow-wrap:anywhere}#status{font-weight:bold;color:#174992}#status.bad{color:#a52a15}
</style></head><body>
<div id="main"></div><p id="status" role="status">Opening catalogue…</p>
<script>
const mode="__MODE__",main=document.getElementById('main'),statusText=document.getElementById('status');
function add(tag,text,parent=main){const e=document.createElement(tag);e.textContent=text||'';parent.append(e);return e}
function field(title,type='text',value=''){const e=add(type==='select'?'select':'input','',add('label',title));if(type!=='select'){e.type=type;e.value=value}return e}
function option(select,name,value){add('option',name,select).value=value}
function msg(t,bad=false){statusText.textContent=t;statusText.className=bad?'bad':''}
function run(method,...args){return new Promise((ok,fail)=>google.script.run.withSuccessHandler(ok).withFailureHandler(fail)[method](...args))}
function error(e){msg(e.message||String(e),true)}
function action(text,fn,area=main){
 const b=add('button',text,area);
 b.onclick=async()=>{b.disabled=true;msg('Working…');try{msg(await fn())}catch(e){error(e);b.disabled=false}};
}
function photo(url,parent){if(url&&url.startsWith('https://res.cloudinary.com/'))add('img','',parent).src=url}
async function compress(file){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>12582912)throw Error('Choose a JPEG, WebP or PNG under 12 MB');
 const bitmap=await createImageBitmap(file),c=document.createElement('canvas'),scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
 c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale));
 c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);bitmap.close();return c.toDataURL('image/webp',.9);
}
async function start(){
 const d=await run('initialData');msg('');
 if(mode==='Connections and automation'){
  add('p','Private owner access only. Empty key, secret and token inputs keep existing values. '+(d.connected?'Cloudinary keys saved.':'Cloudinary keys missing.'));
  const cloud=field('Cloudinary cloud name','text',d.cloud),key=field('Cloudinary API key','password'),secret=field('Cloudinary API secret','password'),token=field('Cloudflare publishing token','password'),analytics=field('GA4 or GTM ID (optional)','text',d.analytics);
  const auto=field(' Automatically publish active edits','checkbox');auto.checked=d.auto;
  add('p',d.status);action('Save connections',()=>run('saveConnections',{cloud:cloud.value,key:key.value,secret:secret.value,token:token.value,analytics:analytics.value,auto:auto.checked}));return;
 }
 if(mode==='Add new product'){
  const name=field('Product name'),category=field('Category','select'),mrp=field('MRP in ₹','number'),price=field('Selling price in ₹','number'),description=field('Short description'),featured=field(' Featured on homepage','checkbox');
  d.cats.forEach(c=>option(category,c,c));
  action('Save draft',()=>run('createProduct',{name:name.value,category:category.value,mrp:mrp.value,price:price.value,description:description.value,featured:featured.checked}));return;
 }
 if(mode==='Upload category image'||mode==='Upload banner image'){
   const pick=field('Select item','select');(await run('designList',mode)).forEach(([k,v])=>option(pick,k+' · '+v,k));
   const f=field('Choose image','file');f.accept='image/jpeg,image/png,image/webp';
   action('Upload and save',async()=>{if(!pick.value||!f.files.length)throw Error('Select item and image');const url=await run('uploadPhoto',pick.value,1,await compress(f.files[0]));photo(url,main);return 'Image saved'});return
 }
 if(!d.products.length){msg('Add your first product using MGS NEXus → Add new product.');return}
 const pick=field('Product','select');d.products.forEach(([id,n])=>option(pick,id+' · '+n,id));
 if(d.products.some(p=>p[0]===d.picked))pick.value=d.picked;
 const area=add('div');
 async function change(){
  area.replaceChildren();msg('Loading…');const id=pick.value,v=await run('getItem',id,mode);
  if(pick.value!==id)return;msg('');
  if(mode==='Manage purchase links'){
   const fields=['Meesho','Flipkart','Amazon India','WhatsApp · https://wa.me/91XXXXXXXXXX'].map((s,i)=>{const input=field(s,'url',v[i]);area.append(input.parentNode);return input});
   add('p','Blank links are shown as unavailable.',area);action('Save links',()=>run('saveLinks',id,fields.map(f=>f.value)),area);
  }else if(mode==='Upload product images'){
   v.forEach(url=>photo(url,area));
   const slot=field('Starting photo position','select');area.append(slot.parentNode);
   v.forEach((url,i)=>option(slot,(i+1)+(url?' · replace existing':' · empty'),i+1));
   slot.value=Math.max(1,v.indexOf('')+1);
   const files=field('Select up to five photos','file');files.multiple=true;files.accept='image/jpeg,image/png,image/webp';area.append(files.parentNode);
   const selection=add('p','Choose photos above or paste a copied photo into this dialog.',area);
   let pasted=[];
   document.onpaste=e=>{
     const list=Array.from(e.clipboardData.files).filter(f=>f.type.startsWith('image/'));
     if(!list.length)return;
     e.preventDefault();files.value='';pasted=list;
     selection.textContent=pasted.length+' pasted photo(s) ready to upload.';
   };
   files.onchange=()=>{pasted=[];selection.textContent=files.files.length+' selected photo(s).'};
   action('Upload and save photos',async()=>{
     const list=pasted.length?pasted:Array.from(files.files),pos=Number(slot.value);
     if(!list.length||pos+list.length>6)throw Error('Check the number of free photo positions.');
     if(v.slice(pos-1,pos-1+list.length).some(Boolean)&&!confirm('Replace the photos in these slots?'))throw Error('Upload cancelled');
     pick.disabled=true;
     try{
       for(let i=0;i<list.length;i++){msg('Uploading '+(i+1)+' of '+list.length+'…');const url=await run('uploadPhoto',id,pos+i,await compress(list[i]));photo(url,area)}
       return 'Saved '+list.length+' photos to '+id;
     }finally{pick.disabled=false}
   },area);
  }else{
   v.images.forEach(url=>photo(url,area));add('h2',v.name,area);add('p',v.category+' · ₹'+v.sellingPrice+' · MRP ₹'+v.mrp,area);add('p',v.description,area);
   Object.entries(v.buyLinks).forEach(([k,url])=>{const el=add(url?'a':'span',k+(url?' ↗':' · Unavailable'),add('p','',area));if(url){el.href=url;el.target='_blank';el.rel='noopener noreferrer'}});
  }
 }
 pick.onchange=()=>change().catch(error);await change();
}
start().catch(error);
</script></body></html>`;

const designHeaders_={
 Banners:['Banner ID','Type','Heading','Subheading','Image URL','Button','Destination path','Start date','End date','Display order','Active'],
 Reviews:['Review ID','Customer display name','Rating','Review','Platform','Product ID','Display date','Active']
};
function setupDesign(){
 const c=tab_('Categories');if(!c)throw Error('Run setup first');
 if(!c.getRange('E1').getValue())c.getRange('E1').setValue('Display order');
 for(const [n,h] of Object.entries(designHeaders_)){
  let t=tab_(n)||book_().insertSheet(n);
  if(t.getLastRow()&&t.getRange(1,1,1,h.length).getValues()[0].join('|')!==h.join('|'))throw Error('Check columns in '+n);
  t.getRange(1,1,1,h.length).setValues([h]).setBackground('#06142c').setFontColor('#baff0a').setFontWeight('bold');t.setFrozenRows(1);t.setColumnWidths(1,h.length,154);
  if(n==='Banners'&&t.getLastRow()<2)t.getRange(2,1,3,11).setValues([
   ['BAN001','Brand','','','','','','','',1,true],
   ['BAN002','Marketplaces','','','','','','','',2,true],
   ['BAN003','Reviews','','','','','','','',3,true]]);
  t.getRange(n==='Banners'?'K2:K':'H2:H').setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
  t.getRange(n==='Banners'?'H2:I':'G2:G').setNumberFormat('yyyy-mm-dd');
 }
}
function manageCategories(){book_().setActiveSheet(tab_('Categories'))}
function manageBanners(){setupDesign();book_().setActiveSheet(tab_('Banners'))}
function manageReviews(){setupDesign();book_().setActiveSheet(tab_('Reviews'))}
function categoryUpload(){panel_('Upload category image')}
function bannerUpload(){panel_('Upload banner image')}
function designList(mode){return tab_(mode==='Upload category image'?'Categories':'Banners').getDataRange().getDisplayValues().slice(1).filter(r=>r[0]).map(r=>r.slice(0,2))}
function mediaTarget_(id,slot){
 if(/^CAT\d+$/.test(id))return ['Categories',3];
 if(/^BAN\d+$/.test(id))return ['Banners',5];
 return ['Product Images',slot+1]
}
function mediaRow_(n,id){
 if(n==='Product Images')return row_(n,id);
 const i=tab_(n).getDataRange().getValues().findIndex(r=>r[0]===id);
 if(i<1)throw Error('Check selected ID');return i+1
}
function reviewIds_(){
 const t=tab_('Reviews');if(!t)return;
 const rows=t.getDataRange().getValues().slice(1);
 rows.forEach((r,i)=>{if(!r[0]&&r[1])t.getRange(i+2,1).setValue(next_('REV',rows))})
}
function designData_(data){
 if(!tab_('Banners')||!tab_('Reviews'))return;
 reviewIds_();
 const cats=tab_('Categories').getDataRange().getValues();
 data.categories.forEach(c=>c.order=Number((cats.find(r=>r[1]===c.name)||[])[4])||9999);
 const date=v=>v instanceof Date?Utilities.formatDate(v,'Asia/Kolkata','yyyy-MM-dd'):String(v||'');
 data.banners=tab_('Banners').getDataRange().getValues().slice(1).filter(r=>r[0]).map(([id,type,heading,sub,image,button,url,a,b,order,active])=>{
  if(active!==true)return {type,active:false};
  if((a&&!/^\d{4}-\d\d-\d\d$/.test(date(a)))||(b&&!/^\d{4}-\d\d-\d\d$/.test(date(b)))||(a&&b&&date(a)>date(b)))throw Error('Check dates '+id);
  if(url&&!/^\/(products|about|p\/[\w-]+)(\?[^\s]*)?$/.test(url))throw Error('Use an internal destination path '+id);
  return {type,heading,sub,image:image?image_(image):'',button,url,start:date(a),end:date(b),order,active:true}
 });
 data.reviews=tab_('Reviews').getDataRange().getValues().slice(1).filter(r=>r[7]===true).map(([id,name,rating,text,platform,product,day])=>{
  if(!name||!text||!platform||!Number.isFinite(rating)||rating<1||rating>5)throw Error('Check review '+id+' - enter a name, a numeric rating from 1 to 5 (e.g. 4.5), review text and platform.');
  return {name:String(name),rating,text:String(text),platform:String(platform),product,date:date(day)}
 })
}
function previewBanner(){
 const t=tab_('Banners'),r=book_().getActiveRange();
 if(!t||r.getSheet().getName()!=='Banners'||r.getRow()<2)return ui_().alert('Select a banner row first');
 const v=t.getRange(r.getRow(),1,1,11).getDisplayValues()[0];
 const tpl=HtmlService.createTemplate('<body style="background:#06142c;color:white;font:16px Arial"><h2><?= v[2]||v[1] ?></h2><p><?= v[3] ?></p><? if(v[4]){ ?><img width="360" src="<?= v[4] ?>"><? } ?><p><?= v[5] ?> <?= v[6] ?></p><small>Blank fields use website defaults. Visibility depends on dates and content.</small></body>');
 tpl.v=v;ui_().showModalDialog(tpl.evaluate().setHeight(420),'Banner content')
}
