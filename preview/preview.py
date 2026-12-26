"""Build an isolated offline catalogue preview, never shipped in the production ZIP."""
import base64,json
from pathlib import Path
site=Path('showcase')
def uri(svg):
 return 'data:image/svg+xml;base64,'+base64.b64encode(svg.encode()).decode()
def art(i,alt=False):
 bg,base,shade=['#e4ebe3 #334942 #152825','#f3e9df #d67c37 #9c3c08','#e0e7f2 #4b6096 #193163','#f3e3e2 #b85156 #75373a'][i%4].split()
 if alt:base,shade='#5f6065','#202127'
 shape=[
 '<rect x="144" y="43" width="112" height="56" rx="14" fill="url(#g)"/><path d="M158 100h84q0 10 15 22q12 10 12 33v168q0 23-24 23h-90q-24 0-24-23V155q0-23 12-33q15-12 15-22" fill="url(#g)"/><path d="M145 76h110" stroke="#111" opacity=".45" stroke-width="4"/><path d="M189 284l11-18 11 18m-6 0l12-18 11 18" fill="none" stroke="white" stroke-width="3"/>',
 '<path d="M247 160q118-22 77 70q-12 38-76 40" fill="none" stroke="C" stroke-width="25"/><path d="M85 138h189l-9 148q-5 32-37 32H132q-31 0-36-32" fill="url(#g)"/><ellipse cx="179" cy="139" rx="94" ry="18" fill="S" stroke="C" stroke-width="6"/>',
 '<path d="M90 260V176a110 110 0 0 1 220 0v84" fill="none" stroke="S" stroke-width="25"/><path d="M90 176a110 110 0 0 1 220 0" fill="none" stroke="C" stroke-width="31"/><g transform="rotate(-14 117 260)"><rect x="74" y="188" width="90" height="146" rx="42" fill="url(#g)"/></g><g transform="rotate(14 283 260)"><rect x="236" y="188" width="90" height="146" rx="42" fill="url(#g)"/></g>',
 '<path d="M148 185V110a52 52 0 0 1 104 0v75" stroke="S" stroke-width="16" fill="none"/><path d="M92 131h216l20 193H72Z" fill="url(#g)"/><path d="M105 150h190M90 305h220" stroke="#fff" stroke-dasharray="5 3" opacity=".5"/><path d="M165 214h70v35h-70Z" fill="#eee6cf"/>'
 ][i%4].replace('"S"','"'+shade+'"').replace('"C"','"'+base+'"')
 return uri(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><linearGradient id="g"><stop stop-color="{shade}"/><stop offset=".32" stop-color="{base}"/><stop offset=".68" stop-color="{base}"/><stop offset="1" stop-color="{shade}"/></linearGradient></defs><rect width="400" height="400" fill="{bg}"/><ellipse cx="200" cy="345" rx="108" ry="9" opacity=".08"/>{shape}</svg>')
data={'products':[]}
for i,(name,cat,price) in enumerate([('Trail insulated bottle','Kitchen',449),('Clay coffee mug','Kitchen',299),('Studio headphones','Electronics',1299),('Canvas tote','Accessories',349),('Graphite flask','Kitchen',599),('Espresso cup','Kitchen',179),('Onyx headphones','Electronics',999),('Everyday tote','Accessories',399)]):
 data['products'].append(dict(name=name,id=f'DEMO0{i+1}',category=cat,active=True,featured=i<4,mrp=price+200,sellingPrice=price,images=[art(i,i>=4),art(i,i<4)],buyLinks=dict(meesho='https://www.meesho.com/preview' if i%3==0 else '',flipkart='https://www.flipkart.com/preview' if i%2==0 else '',amazon='https://www.amazon.in/preview' if i in (1,2) else '',whatsapp='https://wa.me/910000000000' if i<3 else '')))
Path('preview/demo.json').write_text(json.dumps(data))
html=(site/'products.html').read_text().replace('<body>','<body><div style="text-align:center;padding:8px;background:#baff0a;font-weight:bold">Preview only · Sample products and prices · Ordering disabled</div>').replace('href="/"','href="#products"').replace('href="/products"','href="#products"').replace('href="/#about"','href="#contact"').replace('href="/logo.webp"','href="data:,"').replace('<link rel="stylesheet" href="/style.css">','<style>'+(site/'style.css').read_text()+'</style>')
html=html.replace('<script src="/metrics.js"></script>','<script>window.MGS_DEMO='+json.dumps(data)+';\n'+(site/'metrics.js').read_text()+'</script>').replace('<script src="/app.js"></script>','<script>'+(site/'app.js').read_text().replace('href:url,rel:',"href:'#demo',rel:")+'</script>').replace("history.replaceState(null,'',location.pathname+(c?'?category='+encodeURIComponent(c):''));",'')
Path('preview/MGS-NEXus-Preview.html').write_text(html)
# Optional isolated preview deployment. No credentials, tracking IDs or working order URLs.
import zipfile
with zipfile.ZipFile('preview/MGS-Review.zip','w',zipfile.ZIP_DEFLATED) as archive:
 for name in ('logo.webp','style.css','metrics.js'):
  archive.write(site/name,name)
 for page in ('index.html','products.html'):
  archive.writestr(page,(site/page).read_text().replace('<body>','<body><div style="background:#baff0a;text-align:center;padding:6px">Preview only · Sample products and prices · Ordering disabled</div>'))
 archive.writestr('catalogue.json',json.dumps(data))
 archive.writestr('app.js',(site/'app.js').read_text().replace('if(window.MGS_DEMO){','if(true){').replace('href:url,rel:',"href:'#demo',rel:"))
 archive.writestr('_headers',(site/'_headers').read_text().replace('/*\n','/*\n  X-Robots-Tag: noindex\n',1))
 archive.writestr('robots.txt','User-agent: *\nDisallow: /\n')
 archive.write('tests/layout.html','checks.html')
