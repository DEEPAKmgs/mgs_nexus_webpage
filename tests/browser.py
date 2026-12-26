from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
import json,os
data=json.loads(Path('preview/demo.json').read_text())
site=Path('showcase')
with sync_playwright() as pw:
 b=pw.chromium.launch(**({'executable_path':os.getenv('CHROMIUM','/usr/bin/chromium')} if Path(os.getenv('CHROMIUM','/usr/bin/chromium')).exists() else {}))
 page=b.new_page()
 page.set_default_timeout(3500)
 errors=[]
 page.on('pageerror',lambda e: errors.append(str(e)))
 def route(r):
  u=urlparse(r.request.url)
  if u.netloc!='local.test':return r.abort()
  path=u.path.strip('/') or 'index.html'
  if path=='catalogue.json':return r.fulfill(json=data)
  if path=='products':path='products.html'
  r.fulfill(path=site/path)
 page.route('https://**/*',route)
 for width in [320,390,768,1440]:
  page.set_viewport_size(dict(width=width,height=850))
  page.goto('https://local.test/')
  page.wait_for_selector('.card')
  assert page.locator('.card').count()==4
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  page.click('#tiles a')
  page.wait_for_selector('.card');assert page.locator('.card').count()==4
  page.click('#filters button')
  assert page.locator('.card').count()==8
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  if width==1440:page.screenshot(path='../grid.png')
  page.click('.buy');page.wait_for_selector('dialog[open]')
  assert page.locator('.option').count()==4 and page.locator('button.option:disabled').count()==1
  assert 'DEMO01' in page.locator('.whatsapp').get_attribute('href')
  assert page.evaluate("document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth")
  if width==390:page.screenshot(path='../phone.png')
  page.locator('.thumbs button').last.click()
  page.keyboard.press('Escape')
  page.fill('input','Tote')
  assert page.locator('.card').count()==2 and page.locator('.buy').last.is_disabled()
  page.select_option('select','high');assert 'Everyday tote' in page.locator('.card').first.inner_text()
  page.fill('input','unmatched')
  assert page.locator('.card').count()==0
  print('Responsive catalogue, availability and gallery passed',width)
 data['products'][0]['buyLinks']={'amazon':'https://www.amazon.in.evil.org/dp/X','whatsapp':'https://wa.me/123','meesho':'javascript:alert(1)','flipkart':'https://www.flipkart.com@evil.org/p'}
 data['products']*=2
 page.goto('https://local.test/products')
 page.wait_for_selector('.card')
 assert page.locator('.buy').first.is_disabled()
 assert page.locator('.card').count()==12
 page.click('#more');assert page.locator('.card').count()==16
 for analytics in ['G-TEST123456','GTM-TEST1234']:
  page.evaluate('localStorage.clear()')
  data['analytics']=analytics
  page.goto('https://local.test/products')
  page.wait_for_selector('#allow')
  assert page.evaluate('dataLayer.length')==0
  page.click('#decline')
  page.click('#preferences');page.click('#allow')
  page.locator('.buy').nth(1).click()
  page.wait_for_selector('.amazon')
  page.evaluate("document.querySelector('.amazon').addEventListener('click',e=>e.preventDefault())")
  page.click('.amazon')
  events=page.evaluate("dataLayer.map(d=>d.event||d[1])")
  assert events[-3:]==['buy_now_click','view_item','platform_click'] or [e for e in events if e][-3:]==['buy_now_click','view_item','platform_click'],events
  assert 'amazon' in page.evaluate("JSON.stringify(dataLayer.at(-1))")
  print('Local analytics consent and events passed',analytics)
 data.clear();data['products']=[]
 page.goto('https://local.test/')
 page.wait_for_selector('h2:text("Coming soon")')
 assert page.locator('.cta').get_attribute('href').startswith('https://share.google/')
 page.goto(Path('preview/MGS-NEXus-Preview.html').resolve().as_uri());page.click('.buy');page.click('.meesho')
 assert 'Demo only' in page.locator('.note').inner_text()
 assert not errors,errors
 print('Demo, empty collection, invalid URLs and pagination passed')
