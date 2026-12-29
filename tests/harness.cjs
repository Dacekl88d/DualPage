const fs = require('node:fs');
const vm = require('node:vm');
const source = file => fs.readFileSync((process.env.DP_EXTENSION || '.')+'/'+file,'utf8');
function worker(settings={}, fetch=async()=>{throw Error('offline')}) {
  const event = {addListener(){}};
  const store = {get: async()=>({}),set:async()=>{}};
  const chrome = {
    runtime:{onInstalled:event,onMessage:{addListener(fn){chrome.receive=fn}}},
    contextMenus:{onClicked:event},
    storage:{session:store,sync:{...store,get:async()=>({settings})},local:store,onChanged:event},
    tabs:{onUpdated:{addListener(fn){chrome.updated=fn}},onRemoved:event,get:async()=>({id:1,url:chrome.url})},
    scripting:{executeScript:async()=>[],insertCSS:async()=>{}}
  };
  const env=vm.createContext({chrome,fetch,URL,URLSearchParams,AbortController,
    setTimeout:(fn,t)=>setTimeout(fn,t).unref(),clearTimeout,console});
  env.self=env;
  env.importScripts=file=>vm.runInContext(source(file),env);
  env.importScripts('background.js');
  return env;
}
module.exports={worker,source};
