const {test}=require('node:test');
const assert=require('node:assert/strict');
const {source,worker}=require('./harness.cjs');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {execFileSync}=require('node:child_process');
const {JSDOM}=require('jsdom');
const url='https://example.test/v/index.m3u8';
const signal=new AbortController().signal;
function media(fetch,downloads={}) {
  return vm.runInNewContext(source('ui/media.js')+'\nDPMedia',{fetch,chrome:{downloads},
    AbortSignal,URL,Blob,TextDecoder,Uint8Array,setTimeout});
}
const playlist=(text)=>media(async()=>new Response(text)).playlist(url,signal);
test('master quality and relative addresses',async()=>{
  const list=await playlist('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=122000,RESOLUTION=640x360\nsmall.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=3200000,RESOLUTION=1920x1080\n../large.m3u8');
  assert.equal(list.variants[0].url,'https://example.test/large.m3u8');
  assert.equal(list.variants[0].label,'1080p · 3200 kb/s');
});
test('any key, session key, live, missing segments, unsupported tracks fail closed',async()=>{
  for(const tag of ['#EXT-X-KEY:METHOD=NONE\n#EXT-X-KEY:METHOD=AES-128,URI="key"',
    '#EXT-X-SESSION-KEY:METHOD=SAMPLE-AES','#EXT-X-BYTERANGE:255',
    '#EXT-X-MEDIA:TYPE=AUDIO,URI="a.m3u8"','#EXT-X-GAP','#EXT-X-MAP:URI="file:///etc/invalid"']){
    await assert.rejects(playlist('#EXTM3U\n'+tag+'\n#EXTINF:2,\nv.ts\n#EXT-X-ENDLIST'));
  }
  await assert.rejects(playlist('#EXTM3U\n#EXTINF:2,\nv.ts'),/直播/);
  await assert.rejects(playlist('#EXTM3U\n#EXTINF:2,\n#EXT-X-ENDLIST'),/不完整/);
});
test('expired, denied and missing media do not save an error page',async()=>{
  for(const status of [403,410,404,500,200]) {
    const m=media(async()=>new Response('html',{status}));
    await assert.rejects(m.assemble({segments:[url]},signal,()=>{}),/权限|读取失败|仅支持/);
  }
});
test('MP4 and HLS network discovery, range, tab isolation, dedup and navigation',async()=>{
  const sw=worker();
  const h=(type)=>[{name:'Content-Type',value:type},{name:'Content-Range',value:'bytes 0-99/2000000'}];
  const item=sw.parseMediaFromHeaders('https://example.test/1920x1080/movie.mp4',h('video/mp4'));
  assert.equal(item.quality,'1080p');assert.equal(item.sizeBytes,2000000);
  assert.equal(sw.parseMediaFromHeaders(url,h('application/vnd.apple.mpegurl')).isHls,true);
  assert.equal(sw.parseMediaFromHeaders(url,h('text/html')),null);
  assert.equal(sw.parseMediaFromHeaders('https://example.test/v.ts',h('video/mp2t')),null);
  await sw.ensureMediaSessionLoaded();
  sw.recordTabMedia(1,item);sw.recordTabMedia(1,item);
  assert.equal(sw.getSortedTabVideos(1).length,1);assert.equal(sw.getSortedTabVideos(2).length,0);
  sw.chrome.updated(1,{url:'https://example.test/another'});
  await new Promise(r=>setImmediate(r));
  assert.equal(sw.getSortedTabVideos(1).length,0);
});
test('download interrupted, cancel and invalid content',async()=>{
  let cancelId;
  const m=media(null,{cancel:async id=>{cancelId=id},search:async({id})=>id===1?
    [{state:'interrupted',error:'SERVER_FORBIDDEN'}]:[{state:'complete',bytesReceived:10,mime:'text/html'}]});
  await assert.rejects(m.monitor(1,signal),/权限/);
  await assert.rejects(m.monitor(2,signal),/不是视频/);
  await assert.rejects(m.monitor(3,AbortSignal.abort()),/取消/);assert.equal(cancelId,3);
});
for(const format of ['mpegts','fmp4'])test('assemble and decode synthetic HLS '+format,async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dp-vod-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const run=(args)=>execFileSync('ffmpeg',['-nostdin','-loglevel','error','-xerror',...args],{cwd:dir});
  run(['-f','lavfi','-i','testsrc2=size=128x96:rate=10','-f','lavfi','-i','sine=frequency=400',
    '-t','3','-c:v','libx264','-threads','1','-g','10','-c:a','aac','original.mp4']);
  run(['-i','original.mp4','-c','copy','-f','hls','-hls_time','1','-hls_segment_type',format,'index.m3u8']);
  const m=media(async u=>new Response(fs.readFileSync(path.join(dir,path.basename(u)))));
  const list=await m.playlist(url,signal);
  assert.equal(list.segments.length,3);
  const progress=[];
  const {blob,ext}=await m.assemble(list,signal,(i,n)=>progress.push(i/n));
  assert.equal(progress.at(-1),1);
  assert.equal(ext,format==='mpegts'?'ts':'mp4');
  fs.writeFileSync(path.join(dir,'saved.'+ext),Buffer.from(await blob.arrayBuffer()));
  run(['-i','saved.'+ext,'-map','0:v','-map','0:a','-f','null','-']);
});
test('popup entry opens scanner, selects quality, waits for actual MP4 completion, handles denial',async t=>{
  const w=new JSDOM(source('popup.html'),{url:'https://extension.test/popup.html',runScripts:'outside-only'}).window;
  t.after(()=>w.close());
  const q=s=>w.document.querySelector(s);
  let attempts=0;
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const sw=worker();
  const requests=[];
  sw.chrome.downloads={download(options,cb){requests.push(options);cb(9)}};
  const tab={id:9,url:'https://example.test'};
  w.chrome={tabs:{query:async()=>[tab],sendMessage:async()=>({ok:true,isActive:false})},
    downloads:{search:async()=>[++attempts===1?{state:'in_progress',bytesReceived:5,totalBytes:10}:{state:'complete',bytesReceived:10,mime:'video/mp4'}]},
    runtime:{sendMessage:async m=>{
      if(m.type==='SCAN_TAB_DEEP')return {ok:true,videos:[{url:tab.url+'/film.mp4',ext:'mp4'},{url,isHls:true}]};
      if(m.type==='DOWNLOAD_VIDEO')return new Promise(r=>sw.chrome.receive(m,{},r));
      return new Promise(r=>{if(!sw.chrome.receive(m,{},r))r()});
    }}};
  Object.assign(w,{AbortSignal,AbortController,Blob,TextDecoder,fetch:async u=>u===url?
    new Response('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=123000,RESOLUTION=640x360\nlow.m3u8'):new Response('',{status:403})});
  w.eval([...w.document.querySelectorAll('script[src]')].map(el=>source(el.getAttribute('src'))).join('\n'));
  await wait(40);
  q('[data-tab="video"]').click();await wait(40);
  const [mp4,hls]=w.document.querySelectorAll('.ios-vid-dl');
  mp4.click();await wait(40);assert.match(q('#videoList').textContent,/50%/);
  await wait(550);assert.match(q('#videoList').textContent,/已保存/);
  assert.equal(requests.length,1);assert.equal(requests[0].url,tab.url+'/film.mp4');
  hls.click();await wait(40);assert.match(q('#videoList select:not(.hidden)').textContent,/360p/);
  hls.click();await wait(40);assert.match(q('#videoList').textContent,/无访问权限/);
});
