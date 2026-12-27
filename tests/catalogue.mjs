import {readFileSync} from 'node:fs';
import {runInNewContext,Script} from 'node:vm';
import assert from 'node:assert/strict';
import worker from '../showcase/_worker.js';
const read=f=>readFileSync(f,'utf8');
const code=read('admin/Code.gs');
new Script(code.split('<script>')[1].split('</script>')[0]);
const app=runInNewContext(code+';({catalogue_,link_,uploadPhoto,save_,next_})');
const rows={Products:[['MGS001','Kettle','Home',499,299,true,true,'Test'],['MGS002','Draft','Home',0,0,false,false,'']],Categories:[['CAT001','Home','',true]],'Product Images':[['MGS001','https://res.cloudinary.com/demo/image/upload/x.png']],'Purchase Links':[['MGS001','https://www.meesho.com/p/xyz','','https://amzn.in/d/123','https://wa.me/910000000000']]};
const make=()=>app.catalogue_(name=>rows[name],'G-TEST1234');
const {data}=make();
assert.equal(data.products.length,1);assert.ok(!JSON.stringify(data).includes('Draft'));
assert.equal(data.products[0].buyLinks.flipkart,'');
for(const url of ['http://amazon.in/a','https://amazon.in.invalid/a','https://user@amazon.in/a','https://amazon.in/','javascript:void(0)'])assert.throws(()=>app.link_(url,2));
assert.equal(app.link_('https://api.whatsapp.com/send?phone=910000000000&text=Hello',3),'https://wa.me/910000000000');
rows.Products[0][4]=900;assert.throws(make);rows.Products[0][4]=299;
rows.Categories[0][3]=false;assert.equal(make().data.products.length,0);rows.Categories[0][3]=true;
rows.Products.push(rows.Products[0]);assert.throws(make);rows.Products.pop();
rows['Purchase Links']=[];assert.equal(make().warnings.length,1);
const env={CATALOGUE:{put:async(k,v)=>{env.body=v},get:async()=>JSON.parse(env.body)},PUBLISH_TOKEN:'x'.repeat(48)};
const api=(method,doc,token=env.PUBLISH_TOKEN)=>worker.fetch(new Request('https://mgsnexus.pages.dev/catalogue.json',{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(doc)}),env);
data.version='test';
assert.equal((await api('PUT',data,'bad')).status,401);
assert.equal((await api('PUT',data)).status,200);
assert.equal((await api('PUT',{...data,products:[]})).status,409);
assert.equal((await api('PUT',{...data,products:[{}]})).status,422);
assert.deepEqual(await (await api('GET')).json(),JSON.parse(JSON.stringify(data)));
const el={},win={dataLayer:[]};
const mock={window:win,document:{querySelector:s=>el[s]??={},createElement:()=>({}),head:{append(){}}},localStorage:{getItem(){},setItem(){}},location:{reload(){}}};
for(const id of ['G-TEST1234','GTM-TEST123']){
 win.dataLayer=[];
 const metrics=runInNewContext(read('showcase/metrics.js')+';metrics',{...mock});
 metrics.init(id);metrics.send('view_item');assert.equal(win.dataLayer.length,0);
 el['#allow'].onclick();for(const e of ['view_item','buy_now_click','platform_click'])metrics.send(e,{product_id:'MGS001',platform:'amazon'});
 const events=win.dataLayer.map(d=>d.event||d[1]).filter(Boolean);
 assert.deepEqual(events.slice(-3),['view_item','buy_now_click','platform_click']);
}
const destination=runInNewContext(read('showcase/app.js').split('function node(')[0]+';destination',{document:mock.document,URL});
const p=data.products[0];
assert.match(destination(p,3),/MGS001/);assert.equal(destination(p,1),undefined);
assert.equal(destination({...p,buyLinks:{amazon:'https://www.amazon.in.evil.test/p'}},2),undefined);
assert.equal(destination(p,2),p.buyLinks.amazon);
const mockSheet={getRange(){return {getValue(){return ''},setValue(v){mock.photo=v}}}};
Object.assign(mock,{Utilities:{getUuid:()=> 'unique',DigestAlgorithm:{},Charset:{},computeDigest:()=>[1,-1]},UrlFetchApp:{fetch:(url,options)=>{assert.match(url,/cloudinary.com\/v1_1\/demo\/image\/upload/);assert.equal(options.payload.signature,'01ff');assert.equal(options.payload.asset_folder,'MGS-NEXUS/MGS001');assert.equal(options.payload.overwrite,'false');return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({secure_url:rows['Product Images'][0][1],public_id:options.payload.public_id})}}},mockSheet});
const upload=runInNewContext(code+";row_=()=>2;locked_=fn=>fn();dirty_=()=>{};uploadPhoto", {...mock,PropertiesService:{getScriptProperties:()=>({getProperty:()=> 'demo'})},SpreadsheetApp:{getActiveSpreadsheet:()=>({getSheetByName:()=>mockSheet})}});
assert.match(upload('MGS001',1,'data:image/webp;base64,abcd'),/f_auto/);
assert.match(mock.photo,/w_1080/);
console.log('PASS: export, IDs, invalid URLs, duplicate rows, drafts, prices, categories, no-link state, mock upload, authenticated KV write/read, empty protection, consent, event formats, WhatsApp');
const catSheet={getLastRow:()=>1000,getRange:i=>({getValues:()=>i===1?[['Category ID','Category name','Image URL','Active']]:[['CAT001','Kitchen','',true],...Array(998).fill(['','','',false])]})};
const getRows=runInNewContext(code+';rows_',{SpreadsheetApp:{getActiveSpreadsheet:()=>({getSheetByName:()=>catSheet})}});
assert.equal(getRows('Categories').length,1);
console.log('PASS: unused checkbox rows are ignored');
const props=new Map([['PUBLISH_TOKEN','test-credential'],['dirty','1']]);
let saves=0, editDuringPublish=false, failing=false, snapshot=data;
const config={
  PropertiesService:{getScriptProperties:()=>({
    getProperty:k=>props.get(k),deleteProperty:k=>props.delete(k),
    setProperties:o=>Object.entries(o).forEach(([k,v])=>props.set(k,v)),setProperty:(k,v)=>props.set(k,v)
  })},
  Utilities:{getUuid:()=>String(saves+1)},
  UrlFetchApp:{fetch:(url,options)=>{
    assert.equal(options.method,'put');assert.equal(options.headers.Authorization,'Bearer test-credential');
    saves++;
    if(editDuringPublish)props.set('dirty','9');
    return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({saved:String(saves),count:JSON.parse(options.payload).products.length})};
  }},
  current:()=>{if(failing)throw Error('Bad price');return {data:snapshot,warnings:[]}}
};
const auto=runInNewContext(code+';locked_=fn=>fn();read_=current;autoPublish',config);
auto();assert.equal(saves,1);assert.equal(props.has('dirty'),false);
auto();assert.equal(saves,1);
props.set('dirty','2');editDuringPublish=true;auto();assert.equal(saves,2);assert.equal(props.get('dirty'),'9');
failing=true;auto();assert.equal(saves,2);assert.match(props.get('lastStatus'),/Bad price/);
failing=false;snapshot={products:[]};auto();assert.equal(saves,2);assert.equal(props.has('dirty'),false);
assert.match(props.get('lastStatus'),/manual confirmation/);
console.log('PASS: scheduled publish, concurrent edits, validation failure and empty publication hold');
