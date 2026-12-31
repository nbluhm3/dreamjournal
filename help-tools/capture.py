"""Takes every screenshot in the help center.

It opens a throwaway copy of the app, fills it with made-up dreams, and saves
the pictures in help/images. It never reaches the real journal or its storage.
A picture is only replaced when the screen has really changed.

To add a picture: get the app to the right screen, then call shot(page, 'file-name', '#button-to-outline').
"""
import functools, http.server, io, os, pathlib, threading
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'help' / 'images'
F = pathlib.Path(os.environ['FONTS'])   # the folder that holds the two @fontsource packages
app = str(ROOT)

def keep(name, png):
    """Saves a picture, unless it looks the same as the one already there."""
    path, new = OUT / f'{name}.png', Image.open(io.BytesIO(png)).convert('RGB')
    if path.exists():
        old = Image.open(path).convert('RGB')
        if old.size == new.size:
            gap = ImageChops.difference(old, new).convert('L').point(lambda v: 255 if v > 48 else 0)
            if gap.histogram()[255] < 60: return print('same   ', name)
    path.write_bytes(png); print('CHANGED', name)

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8123),functools.partial(Q,directory=app))
threading.Thread(target=srv.serve_forever,daemon=True).start()
css=''.join(f"@font-face{{font-family:Figtree;font-weight:{w};src:url(https://fonts.gstatic.com/figtree/files/figtree-latin-{w}-normal.woff2)}}" for w in(400,500,600))+"@font-face{font-family:'Young Serif';src:url(https://fonts.gstatic.com/young-serif/files/young-serif-latin-400-normal.woff2)}"
def route(r):
    u=r.request.url
    if u.startswith('http://127.0.0.1:8123'): return r.continue_()
    if 'fonts.googleapis' in u: return r.fulfill(body=css,content_type='text/css')
    if 'fonts.gstatic' in u: return r.fulfill(body=(F/u.split('.com/')[1]).read_bytes(),headers={'access-control-allow-origin':'*','content-type':'font/woff2'})
    r.abort()   # nothing ever reaches the real journal
def box(p,sel,on=True):
    p.eval_on_selector(sel,"(e,on)=>{e.style.outline=on?'4px solid #ff7a59':'';e.style.outlineOffset='4px'}",on)
D=[("The library under the lake","2026-12-26","Home",["water","library"],"I swam down to a library where every book was dry. The librarian knew my name."),
("Late for a train","2026-12-24","Grandma's",["trains"],"The platform kept getting longer. Someone handed me a ticket made of leaves."),
("Flying over the old house","2026-12-21","Home",["flying","old house"],"I could fly as long as I didn't think about it.")]
def fresh(b,w,h,phone=False):
    c=b.new_context(viewport={'width':w,'height':h},device_scale_factor=2,service_workers='block',locale='en-US',timezone_id='America/New_York',reduced_motion='reduce',has_touch=phone,permissions=['microphone'])
    p=c.new_page(); p.on('pageerror',lambda e:print('ERR',e)); p.route('**/*',route)
    p.clock.set_fixed_time('2026-12-28T07:10:00-05:00')
    p.goto('http://127.0.0.1:8123/'); p.wait_for_function("!document.querySelector('#status').textContent.includes('Opening')")
    return p
def new(p): p.click('#menubar [data-press=new]' if p.is_visible('#menubar') else '#new')
def fill(p,d):
    t,dt,pl,tags,x=d; p.fill('#text',x); p.fill('#title',t); p.fill('#date',dt); p.fill('#place',pl)
    for g in tags: p.fill('#tag',g); p.click('#addtag')
def seed(p):
    for d in reversed(D): new(p); fill(p,d); p.click('#save'); p.wait_for_selector('#editor',state='hidden')
    p.wait_for_timeout(4300)
def top(p): p.evaluate("document.activeElement.blur();document.querySelectorAll('dialog').forEach(e=>e.scrollTop=0)"); p.wait_for_timeout(250)
def shot(p,name,hl=None,**k):
    if hl: box(p,hl)
    p.wait_for_timeout(150); keep(name,p.screenshot(**k))
    if hl: box(p,hl,False)
def upto(p,sel,pad=24): 
    r=p.eval_on_selector(sel,"e=>{const r=e.getBoundingClientRect();return r.bottom}"); return r+pad
def part(p,end,pad=24):
    t=p.eval_on_selector('#find label','e=>e.getBoundingClientRect().top')-18
    return dict(x=0,y=t,width=1000,height=upto(p,end,pad)-t)
with sync_playwright() as pw:
    b=pw.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    p=fresh(b,1000,760); seed(p)
    shot(p,'home-computer','#new',clip=dict(x=0,y=0,width=1000,height=350))
    new(p); p.click('#record'); p.wait_for_selector('#record.on'); p.clock.set_fixed_time('2026-12-28T07:10:24-05:00'); p.wait_for_timeout(900); top(p)
    shot(p,'recording','#record',clip=dict(x=100,y=0,width=800,height=420))
    p.click('#record'); p.wait_for_timeout(500); p.click('#close'); p.wait_for_timeout(300); new(p); p.click('#discard'); p.wait_for_timeout(300)
    p=fresh(b,1000,1000); seed(p); new(p); fill(p,("The library under the lake","2026-12-28","Home",["water","library"],D[0][4])); top(p); p.evaluate("document.querySelector('#editor').scrollTop=430"); 
    shot(p,'dream-details','#save',clip=dict(x=100,y=0,width=800,height=upto(p,'#suggest')))
    p.click('#close'); new(p); p.click('#discard'); p.wait_for_timeout(9500)
    p.fill('#search','water'); p.wait_for_timeout(200); p.evaluate("document.querySelector('#find').scrollIntoView()"); p.wait_for_timeout(200)
    shot(p,'search-computer',clip=part(p,'#list article:last-of-type'))
    p.click('#clear'); p.click('summary'); p.select_option('#fplace','Home'); top(p); p.evaluate("document.querySelector('#find').scrollIntoView()"); p.wait_for_timeout(200)
    shot(p,'filters','#fplace',clip=part(p,'#clear'))
    p.click('#clear'); p.click('summary'); top(p); p.evaluate("document.querySelector('#find').scrollIntoView()")
    shot(p,'settings-button-computer','#settings',clip=part(p,'.searchline'))
    p.click('#settings'); p.wait_for_timeout(300); top(p); shot(p,'sync-sign-in','#signin .main',clip=dict(x=100,y=0,width=800,height=upto(p,'#signin')))
    p.evaluate("document.querySelector('#export').scrollIntoView({block:'center'})"); p.wait_for_timeout(200)
    r=p.evaluate("(()=>{const r=document.querySelector('#export').closest('section').getBoundingClientRect();return [r.top,r.bottom]})()")
    shot(p,'backup','#export',clip=dict(x=100,y=r[0]-4,width=800,height=r[1]-r[0]+14))
    q=fresh(b,390,760,True); seed(q)
    shot(q,'home-phone','#menubar .first')
    q.evaluate("document.querySelectorAll('#list article')[1].scrollIntoView({block:'end'}); scrollBy(0,74)"); q.wait_for_timeout(200)
    shot(q,'night-button-phone','#menubar [data-press=quick]',clip=dict(x=0,y=440,width=390,height=320))
    q.evaluate('scrollTo(0,0)')
    q.click('#menubar [data-press=quick]'); q.fill('#text','A lake, a library, all the books dry. The librarian knew my name.'); top(q); shot(q,'quick-capture-phone')
    q.click('#save'); q.wait_for_timeout(4400)
    q.evaluate("document.querySelector('#list').scrollIntoView();scrollBy(0,-20)"); q.evaluate("[...document.querySelectorAll('article button')].find(b=>b.textContent=='Add details').id='hl'")
    shot(q,'add-details-phone','#hl')
    q.click('#menubar [data-press=search]'); q.fill('#search','water'); q.wait_for_timeout(300); shot(q,'search-phone')
    b.close()
