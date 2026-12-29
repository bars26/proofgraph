from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
import os,json,threading,pathlib
root=pathlib.Path(__file__).resolve().parents[1]
receipt=json.load(open(root/'public/receipt.json'))
headers=json.load(open(root/'vercel.json'))['headers'][0]['headers']
rpc=json.load(open(root/'tests/transaction.json'))
terms=receipt['payment']
def word(s):return '0x'+s[2:].lower().zfill(64)
rpc.update(transactionHash=terms['hash'],blockNumber=hex(79847225),status='0x1',gasUsed='0x1',cumulativeGasUsed='0x1',transactionIndex='0x1',type='0x2')
rpc['logs'][0]['topics'][1:]=[word(terms['payer']),terms['nonce']]
rpc['logs'][1]['topics'][1:]=[word(terms['payer']),word(terms['recipient'])]
class Server(SimpleHTTPRequestHandler):
 def end_headers(self):
  for h in headers:self.send_header(h['key'],h['value'])
  super().end_headers()
 def log_message(self,*args):pass
os.chdir(root/'public')
s=ThreadingHTTPServer(('127.0.0.1',0),Server)
threading.Thread(target=s.serve_forever,daemon=True).start()
url='http://127.0.0.1:%d/'%s.server_port
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
 for w in (1280,375,320,768,920):
  page=b.new_page(viewport={'width':w,'height':860},reduced_motion="reduce",locale='tr-TR' if w<=768 else 'en-US')
  page.set_default_timeout(3600)
  counts=dict.fromkeys(['visit','complete','clear','unclear','problem'],0)
  events=[];errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  def count(r):
   if r.request.method=='POST':
    assert r.request.headers.get('origin')==url.rstrip('/'),r.request.headers
    key=r.request.post_data_json['action'];events.append(key);counts[key]+=1
   r.fulfill(json=counts)
  page.route('**/api/activity',count)
  def mock(r):
   obj=r.request.post_data_json
   value=hex(5042002) if obj['method']=='eth_chainId' else rpc
   r.fulfill(json=dict(jsonrpc='2.0',id=obj['id'],result=value))
  page.route('https://rpc.testnet.arc.io/**',mock)
  if w==375:
   page.goto(url+'?lang=tr#stats')
   page.get_by_text('Anladım 0',exact=False).wait_for()
   assert not events
  page.goto(url+'?lang='+('tr' if w<=768 else 'en')+'#receipt')
  assert page.evaluate('window.scrollY')==0
  page.locator('#visits').get_by_text('1',exact=True).wait_for()
  assert page.evaluate("document.documentElement.scrollWidth")<=w
  page.click('#go')
  page.locator('#respond').wait_for()
  assert '4 / 4'==page.inner_text('#progress'),page.inner_text('#test')
  page.locator('#completions').get_by_text('1',exact=True).wait_for()
  page.click('#feedback [data-action=clear]')
  page.locator('#votes').get_by_text('1',exact=True).wait_for()
  page.click('#en')
  assert 'Test complete' in page.inner_text('#lead')
  page.select_option('#task','Research')
  assert 'Agent #2' in page.locator('#rank button').first.inner_text()
  page.click('#tr')
  assert 'Ajan #2' in page.locator('#rank button').first.inner_text()
  assert 'undefined' not in page.inner_text('#jobs')
  page.locator('summary').click()
  assert page.evaluate("document.documentElement.scrollWidth")<=w
  page.reload();page.click('#go');page.locator('#respond').wait_for()
  assert page.locator('#feedback').is_hidden()
  assert events==['visit','complete','clear'],events
  assert not errors,errors
  print('OK',w,events)
  page.close()
 for phase in ('offline','wrongblock','edited','storage'):
  page=b.new_page(reduced_motion='reduce',locale='en-US')
  page.set_default_timeout(8000)
  rpc['blockNumber']=hex(79847226 if phase=='wrongblock' else 79847225)
  events=[]
  page.route('**/api/activity',count if phase!='storage' else lambda r:r.fulfill(status=503))
  page.route('https://rpc.testnet.arc.io/**',mock if phase!='offline' else lambda r:r.abort())
  if phase=='edited':page.route('**/receipt.json',lambda r:r.fulfill(json=dict(receipt,body=receipt['body']+' ')))
  page.goto(url);page.click('#go');page.locator('#respond').wait_for()
  assert 'complete' not in events
  if phase=='storage':
   assert page.inner_text('#progress')=='4 / 4'
   page.click('[data-action=problem]');page.get_by_text('Could not save',exact=False).wait_for()
  else: assert page.inner_text('#progress')!='4 / 4'
  print(phase,page.inner_text('#lead'))
  page.close()
 b.close()
s.shutdown()
