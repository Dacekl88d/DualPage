const {test}=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const {worker,source}=require('./harness.cjs');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(check) {
  const deadline=Date.now()+3500;
  while (!check() && Date.now()<deadline) await wait(35);
}
const x='<article data-testid="tweet"><div data-testid="User-Name">Name Name</div><div id="post" lang="en" data-testid="tweetText"><span>Here is the first post.</span></div><button>Show more</button></article>';
async function page(t,html=x,url='https://x.com/home',settings={}) {
  const sw=worker(settings);
  const calls=[];
  const w=new JSDOM('<!doctype html><body>'+html+'</body>',{url,runScripts:'outside-only',pretendToBeVisual:true}).window;
  t.after(()=>w.close());
  for (const name of ['GoogleClient5','Google','EdgeFree','BrowserLocal','Pollinations']) {
    sw['translateWith'+name]=async a=>{
      calls.push([...a]);
      if(w.delay)await wait(w.delay);
      return a.map(s=>w.down || (name==='GoogleClient5'&&w.partial)?null:'译'+s);
    };
  }
  const bg=sw.chrome;
  bg.url=url;
  const tab={id:1,url};
  w.chrome={storage:bg.storage,runtime:{id:'test',onMessage:{addListener(fn){w.receive=fn}},
    sendMessage:m=>new Promise(r=>bg.receive(m,{tab,frameId:0},r))}};
  bg.tabs.sendMessage=(id,m)=>new Promise(r=>{if(!w.receive(m,{},r))r()});
  w.IntersectionObserver=class {observe(){} unobserve(){} disconnect(){}};
  w.HTMLElement.prototype.getBoundingClientRect=function(){
    const top=Number(this.dataset.top||0);
    return {top,left:0,width:300,height:48,right:300,bottom:top+48};
  };
  w.HTMLElement.prototype.setPointerCapture=()=>{};
  w.HTMLElement.prototype.hasPointerCapture=()=>false;
  const manifest=JSON.parse(source('manifest.json'));
  for(const file of manifest.content_scripts[0].js)w.eval(source(file));
  await wait(50);
  const q=s=>w.document.querySelector(s);
  const btn=q('#dualpage-ui-host').shadowRoot.querySelector('.pill-btn');
  const click=()=>['pointerdown','pointerup'].forEach(e=>btn.dispatchEvent(new w.MouseEvent(e)));
  const key=()=>w.dispatchEvent(new w.KeyboardEvent('keydown',{key:'t',altKey:true}));
  const tags=()=>Array.from(w.document.querySelectorAll('.dp-bi-tag'),e=>e.textContent);
  return {w,q,click,key,tags,calls,sw,state:()=>w.__DP__.translator.getState()};
}
test('floating button, X partial response, ignore controls, expand, scroll, recycle, back',async t=>{
  const {w,q,click,tags,key}=await page(t);
  w.partial=true;
  click();await until(()=>tags().length);
  assert.deepEqual(tags(),['译Here is the first post.']);
  q('#post span').firstChild.data='Expanded version of the original post.';
  await wait(240);
  assert.deepEqual(tags(),['译Expanded version of the original post.']);
  q('article').insertAdjacentHTML('beforeend','<div data-testid="tweetText" id="later" data-top="5000">The next post loaded later.</div>');
  await wait(160);assert.equal(tags().length,1);
  q('#later').dataset.top=1;
  w.dispatchEvent(new w.Event('scroll'));await wait(300);
  assert.equal(tags().length,2);
  w.history.pushState({},'', '/user/status/1');
  q('#later').textContent='This is a new post.';
  await wait(220);assert.ok(tags().includes('译This is a new post.'));
  w.history.back();await wait(400);assert.equal(tags().length,2);
  key();await wait(100);assert.equal(tags().length,0);
  key();await wait(160);assert.equal(tags().length,2);
});
test('X short translate=no text and semantic fallback within article',async t=>{
  const {tags,key}=await page(t,'<article data-testid="tweet"><div data-testid="tweetText" translate="no"><span>We are live today!</span></div><span dir="auto" lang="en">A new reply appears here.</span></article>');
  key();await until(()=>tags().length===2);
  assert.deepEqual(tags().sort(),['译A new reply appears here.','译We are live today!']);
});
test('generic nested hydration, remove-only edit and body replacement',async t=>{
  const {q,w,key,tags}=await page(t,'<p><span>First article paragraph.</span></p>','https://example.test');
  key();await until(()=>tags().length);assert.equal(tags().length,1);
  q('p span').innerHTML='<em>Updated text inside the article.</em> extra';
  await wait(230);assert.ok(tags()[0].includes('Updated text'));
  q('p span').lastChild.remove();await wait(230);assert.ok(!tags()[0].includes('extra'));
  w.document.body=w.document.createElement('body');
  w.document.body.innerHTML='<p>New page after hydration.</p>';
  await wait(300);assert.ok(tags()[0]?.includes('New page'));
});
test('replace mode: changed text survives stale response and restore',async t=>{
  const {q,w,key}=await page(t,'<p>Old English text here.</p>','https://example.test',{displayMode:'replace'});
  w.delay=180;key();await wait(70);
  q('p').firstChild.data='New message in this node.';
  await wait(450);assert.equal(q('p').textContent,'译New message in this node.');
  q('p').firstChild.data='Another edit after translation.';
  await wait(420);assert.equal(q('p').textContent,'译Another edit after translation.');
  key();await wait(80);assert.equal(q('p').textContent,'Another edit after translation.');
});
test('failures stop even across sweeps; Alt+T retries; restore cancels late result',async t=>{
  const {w,q,key,tags,calls,state}=await page(t,x.replace('<button>Show more</button>',''));
  w.down=true;key();await wait(400);
  assert.equal(q('#post').hasAttribute('data-dp-orig'),false);
  for(let i=0;i<6;i++){w.dispatchEvent(new w.Event('scroll'));await wait(260)}
  assert.equal(state().failedCount,1);assert.ok(calls.length<=10);
  w.down=false;key();await wait(250);assert.equal(tags().length,1);
  w.delay=350;q('#post span').textContent='This will be cancelled.';
  await wait(160);key();await wait(550);assert.equal(tags().length,0);
  assert.equal(state().inFlightBatches,0);
});
test('fresh document respects automatic domain setting',async t=>{
  const {tags}=await page(t,'<p>Automatic translation after refresh.</p>','https://example.test/',{autoTranslateDomains:['example.test']});
  await wait(200);assert.equal(tags().length,1);
});

test('repeated shortcuts and selection stay independent',async t=>{
  const {w,q,key,tags,sw,state}=await page(t);
  key();key();key();await until(()=>tags().length);
  assert.equal(state().isActive,true);
  assert.equal(tags().length,1);
  await sw.chrome.tabs.sendMessage(1,{type:'TRANSLATE_SELECTION_FROM_MENU',text:'Selected text here.'});
  const card=()=>q('#dualpage-ui-host').shadowRoot.querySelector('.sc-body')?.textContent;
  await until(()=>card()==='译Selected text here.');
  assert.equal(card(),'译Selected text here.');
  key();key();await wait(250);assert.equal(tags().length,1);
});
test('settings change discards the previous language while pending',async t=>{
  const {key,tags,sw,state}=await page(t);
  let finish;
  sw.translateWithGoogleClient5=async(a,lang)=>lang==='zh-CN' ? new Promise(r=>{finish=r}) : ['new language'];
  key();await until(()=>finish);
  const settings={...state().settings,targetLang:'en'};
  sw.getSettings=async()=>settings;
  await sw.chrome.tabs.sendMessage(1,{type:'APPLY_SETTINGS_AND_RETRANSLATE',settings});
  await until(()=>tags().length);
  finish(['旧译文']);await wait(100);
  assert.deepEqual(tags(),['new language']);
  assert.equal(state().inFlightBatches,0);
});
test('long text never renders partial chunks; manual retry recovers',async t=>{
  const {w,q,key,click,tags,state,sw}=await page(t,'<p>'+('A plain sentence about dogs. '.repeat(40))+'Second paragraph is different.</p>','https://news.test');
  for(const name of ['GoogleClient5','Google','EdgeFree','BrowserLocal','Pollinations']) {
    sw['translateWith'+name]=async texts=>texts.map(s=>w.down && s.includes('Second paragraph') ? null : '译'+s);
  }
  w.down=true;key();await until(()=>state().failedCount>0);
  assert.equal(state().failedCount,1);
  assert.equal(tags().length,0);
  assert.ok(!q('p').hasAttribute('data-dp-orig'));
  w.down=false;click();await until(()=>tags().length);
  assert.equal(tags().length,1);
  assert.match(tags()[0],/Second paragraph/);
});

test('settings page initializes from extension storage and switches providers',async t=>{
  const sw=worker();
  const w=new JSDOM(source('options.html'),{url:'https://extension.test/options.html',runScripts:'outside-only'}).window;
  t.after(()=>w.close());
  w.chrome={runtime:{sendMessage:m=>new Promise(r=>sw.chrome.receive(m,{},r))}};
  w.eval([...w.document.querySelectorAll('script[src]')].map(el=>source(el.getAttribute('src'))).join('\n'));
  const selected=()=>w.document.querySelector('.p-tab.active')?.dataset.engine;
  await until(()=>selected());
  assert.equal(selected(),'google');
  w.document.querySelector('[data-engine="gemini"]').click();
  assert.equal(selected(),'gemini');
});
