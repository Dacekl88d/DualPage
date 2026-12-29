"""Load the actual unpacked extension in an isolated profile. Only synthetic sites and translation responses."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(os.getenv('DP_EXTENSION', Path(__file__).resolve().parents[1])).resolve()
X = '''<html translate="no"><body><article data-testid="tweet">
<div data-testid="User-Name">Some Name</div>
<div id="post" data-testid="tweetText" lang="en"><span>Here is the opening post today.</span></div>
<button>Show more</button></article></body></html>'''
MOCK = r"""() => {
    self.calls = []; self.mode = 'partial';
    self.fetch = async (url, options) => {
      const q = new URLSearchParams(options.body).getAll('q');
      calls.push(q);
      if (mode === 'down') return new Response('', {status:503});
      if (mode === 'slow') await new Promise(r=>setTimeout(r,600));
      const tr = s => '译' + s;
      if (url.includes('clients5')) return Response.json(q.map(s=>[mode==='partial' ? null : tr(s),'en']));
      if (url.includes('googleapis')) return Response.json([[[q[0].split('\n\n[DP_9981]\n\n').map(tr).join('\n\n[DP_9981]\n\n')]]]);
      return new Response('',{status:503});
    }
}"""
with sync_playwright() as pw:
    ctx = pw.chromium.launch_persistent_context('', executable_path=os.environ['DP_CHROME'],
        headless=True, args=[f'--disable-extensions-except={ROOT}',f'--load-extension={ROOT}'])
    sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker',timeout=6000)
    base = sw.url.rsplit('/',1)[0]
    sw.evaluate(MOCK)
    page = ctx.pages[0]
    page.set_default_timeout(4000)
    errors = []
    page.on('pageerror',lambda e: errors.append(e.name))
    for ui in ['options', 'popup']:
        page.goto(f'{base}/{ui}.html')
        page.wait_for_timeout(200)
        assert page.locator('script[src]').count() and not errors, errors
    def fixture(route):
        route.fulfill(content_type='text/html; charset=utf-8',body=X if 'x.com' in route.request.url else
                      '<p id="p"><span>Some ordinary article text here.</span></p>')
    page.route('https://**',fixture)
    page.goto('https://x.com/home')
    pill = page.locator('.pill-btn')
    pill.wait_for()
    print('PASS',ctx.browser.version,'MV3 worker, options, popup, floating button')
    pill.click()
    page.wait_for_timeout(850)
    print('First screen: requests',sw.evaluate('calls.length'),'tags',page.locator('.dp-bi-tag').count(),
          'marked', page.locator('#post[data-dp-orig]').count())
    def translated(text, count=1):
        page.wait_for_function("""([s,n]) => [...document.querySelectorAll('.dp-bi-tag')]
            .filter(el => el.textContent.includes('译'+s)).length===n""",arg=[text,count])
    translated("Here is")
    assert not page.locator('button .dp-bi-tag,[data-testid="User-Name"] .dp-bi-tag').count()
    print('PASS partial response + X first screen')
    sw.evaluate("mode='ok'")
    page.evaluate("document.querySelector('#post span').firstChild.data='Expanded text is much longer now.'")
    translated('Expanded')
    page.evaluate("""document.body.insertAdjacentHTML('beforeend','<div style="height:3000px"></div><article><div id="next" data-testid="tweetText">Scrolling reveals another post.</div></article>')""")
    page.locator('#next').scroll_into_view_if_needed()
    translated('Scrolling')
    page.evaluate("""history.pushState({},'', '/profile/status/1');
        document.querySelector('#next').textContent='New content after navigation.'""")
    translated('New content')
    translated('Scrolling',0)
    page.go_back()
    page.evaluate("document.querySelector('#next').textContent='Content after going back again.'")
    translated('Content after')
    print('PASS expansion, scroll, SPA, virtual reuse, back')
    page.reload()
    pill.wait_for()
    page.keyboard.press('Alt+t')
    translated('Here is')
    page.keyboard.press('Alt+t')
    page.wait_for_function("!document.querySelector('.dp-bi-tag')")
    page.keyboard.press('Alt+t')
    translated('Here is')
    print('PASS refresh, keyboard, restore, restart')
    page.goto('https://news.test/article')
    pill.click()
    translated('Some ordinary')
    page.evaluate("document.querySelector('#p span').replaceChildren(Object.assign(document.createElement('em'),{textContent:'Updated inside nested inline element.'}))")
    translated('Updated inside')
    sw.evaluate("mode='slow'")
    page.evaluate("document.querySelector('#p span').textContent='Slow pending translation now.'")
    page.wait_for_timeout(180)
    page.keyboard.press('Alt+t')
    page.wait_for_timeout(900)
    assert page.locator('.dp-bi-tag').count()==0
    print('PASS generic page, hydration, cancel pending')
    page.evaluate("document.querySelector('#p span').textContent='New outage after cancellation.'")
    sw.evaluate("mode='down'; calls=[]")
    pill.click()
    page.locator('.pill.has-error').wait_for(timeout=10000)
    assert not page.locator('[data-dp-orig],.dp-bi-tag').count()
    before=sw.evaluate('calls.length')
    page.wait_for_timeout(1300)
    assert before==sw.evaluate('calls.length') and 0<before<=10
    sw.evaluate("mode='ok'")
    page.keyboard.press('Alt+t')
    translated('New outage')
    print('PASS bounded outage, no false success, manual recovery')
    assert not errors,errors
    ctx.close()
