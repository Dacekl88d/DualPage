const {test}=require('node:test');
const assert=require('node:assert/strict');
const {worker}=require('./harness.cjs');
const foreign='This is a real sentence.';
test('empty and echo fallback only on failed items, preserve order, deduplicate', async()=>{
  const sw=worker({},async()=>Response.json([['译一'],null,[' '],[foreign],['2026'],['Apple'],['这已经是中文']]));
  const calls=[];
  sw.translateWithGoogle=async texts=>{calls.push([...texts]);return texts.map(t=>'译'+t)};
  const a=['First sentence here','The next one','Another line here',foreign,'2026','Apple','这已经是中文',foreign];
  const res=await sw.handleTranslateBatch(a);
  assert.deepEqual(calls,[a.slice(1,4)]);
  assert.deepEqual([...res.translations],['译一',...a.slice(1,4).map(t=>'译'+t),...a.slice(4,7),'译'+foreign]);
  assert.equal(res.statuses[5],'unchanged');
});
test('exhaustion does not poison cache, manual recovery succeeds',async()=>{
  const sw=worker();
  let calls=0;
  for (const k of ['GoogleClient5','Google','EdgeFree','BrowserLocal','Pollinations']) {
    sw['translateWith'+k]=async()=>{calls++;return [foreign]};
  }
  const a=await sw.handleTranslateBatch([foreign]);
  assert.equal(a.translations[0],null);
  assert.equal(a.statuses[0],'failed');
  assert.ok(calls<=5);
  sw.translateWithGoogleClient5=async()=>['成功'];
  assert.equal((await sw.handleTranslateBatch([foreign])).translations[0],'成功');
  assert.equal((await sw.handleTranslateBatch([foreign])).engineUsed,'cache');
});
test('bad alignment, 429 and timeout never shift indices', async()=>{
  const sw=worker();
  sw.translateWithGoogleClient5=async()=>['错误'];
  sw.translateWithGoogle=async()=>{throw Error('429')};
  sw.translateWithEdgeFree=async()=>{throw Error('timeout')};
  sw.translateWithBrowserLocal=async()=>['甲','乙'];
  assert.deepEqual([...(await sw.handleTranslateBatch(['one','two'])).translations],['甲','乙']);
});
test('legitimate brand, code, numbers and target-language identity, no fallback',async()=>{
  const sw=worker();
  sw.translateWithGoogleClient5=async a=>a;
  let more=0;
  sw.translateWithGoogle=async()=>{more++;return []};
  const a=['12345','Google Chrome','Bank of America','OpenAI','IBM','北京欢迎你','https://site.test','A1_B2'];
  assert.deepEqual([...(await sw.handleTranslateBatch(a)).translations],a);
  assert.equal(more,0);
});
test('strict engine probe rejects empty results and does not switch provider',async()=>{
  const sw=worker();
  sw.translateWithGoogle=async()=>[''];
  await assert.rejects(sw.handleTranslateBatch([foreign],{noFallback:true}));
});

test('custom provider stays selected; no service body or key in error',async()=>{
  const sw=worker({engine:'openai'});
  let fallback=0;
  sw.translateWithGoogle=async()=>{fallback++};
  sw.translateWithOpenAICompat=async()=>{throw Error('401 secret-example')};
  const res=await sw.handleTranslateBatch([foreign]);
  assert.equal(fallback,0);
  assert.equal(res.statuses[0],'failed');
  assert.doesNotMatch(JSON.stringify(res),/secret-example/);
});
test('invalid legacy cache ignored, healthy result reused',async()=>{
  const sw=worker();
  const key=sw.makeCacheKey(await sw.getSettings(),foreign);
  sw.chrome.storage.local.get=async()=>({dpCacheV3:[[key,'   ']]});
  let calls=0;
  sw.translateWithGoogleClient5=async()=>{calls++;return ['有效译文']};
  for(let i=0;i<2;i++)assert.equal((await sw.handleTranslateBatch([foreign])).translations[0],'有效译文');
  assert.equal(calls,1);
});

test('all-invalid transport response explicitly reports failure',async()=>{
  const sw=worker({},async()=>Response.json([]));
  const r=await new Promise(resolve=>sw.chrome.receive({type:'TRANSLATE_BATCH',texts:[foreign]},{},resolve));
  assert.equal(r.ok,false);
  assert.equal(r.translations[0],null);
  assert.equal(r.statuses[0],'failed');
});
