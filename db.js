const open=()=>new Promise((res,rej)=>{const r=indexedDB.open('wabulk',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
async function run(mode,fn){const d=await open();return new Promise((res,rej)=>{const t=d.transaction('kv',mode),q=fn(t.objectStore('kv'));t.oncomplete=()=>{d.close();res(q.result)};t.onabort=t.onerror=()=>{d.close();rej(t.error)}})}
export const get=async(k,def)=>(await run('readonly',s=>s.get(k)))??def;
export const set=(k,v)=>run('readwrite',s=>s.put(v,k));
export const DEFAULTS={interval:300,intervalMax:800,dailyLimit:50,optOut:'',stopWords:'stop, unsubscribe, remove me, not interested',tags:'Interested, Follow up later, Not interested'};
export const settings=async()=>({...DEFAULTS,...(await chrome.storage.local.get('settings')).settings});
export const render=(tpl,c)=>{const missing=[];const text=(c.message||tpl).replace(/\{\{\s*([\w ]+?)\s*(?:\|([^}]*))?\}\}/g,(m,k,f)=>{const key=k.toLowerCase().replace(/ /g,'_'),v=String(c[key]??'').trim();if(v)return v;if(f!==undefined)return f;missing.push(key);return m});return{text,missing}};
export const STOP='stop, unsubscribe, remove me, not interested';
export const isStop=(text,words)=>String(text||'').toLowerCase().split('\n').some(l=>words.toLowerCase().split(',').map(w=>w.trim()).filter(Boolean).some(w=>l.trim()===w||(w.includes(' ')&&l.includes(w))));
