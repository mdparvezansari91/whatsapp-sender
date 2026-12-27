const waiting=new Map();
window.addEventListener('message',e=>{const m=e.data;if(e.source!==window||m?.to!=='wabulk-ext')return;waiting.get(m.id)?.(m.data);waiting.delete(m.id)});
const ask=msg=>new Promise(res=>{const id=crypto.randomUUID();waiting.set(id,res);window.postMessage({...msg,id,to:'wabulk-page'},location.origin)});
const restricted=()=>/banned|restricted|unusual activity|temporarily/i.test([...document.querySelectorAll('[role="dialog"]')].map(e=>e.innerText).join(' '));
let panel;
function toggle(){
  if(panel){panel.hidden=!panel.hidden;return}
  panel=document.createElement('div');
  panel.style.cssText='position:fixed;top:8px;right:8px;bottom:8px;width:min(600px,95vw);z-index:2147483647;box-shadow:0 8px 32px #0006;border-radius:10px;overflow:hidden;background:#fff';
  const f=document.createElement('iframe');f.src=chrome.runtime.getURL('dashboard.html');f.style.cssText='width:100%;height:100%;border:0';
  const x=document.createElement('button');x.textContent='✕';x.title='Hide panel';x.style.cssText='position:absolute;top:6px;right:18px;border:0;background:#128c4a;color:#fff;border-radius:6px;padding:4px 9px;cursor:pointer';x.onclick=toggle;
  panel.append(f,x);document.body.append(panel);
}
chrome.runtime.onMessage.addListener((m,_,reply)=>{
  if(m.type==='ping'){reply(true);return}
  if(m.type==='panel'){toggle();reply(true);return}
  if(m.type==='state'&&restricted()){reply({state:'restricted'});return}
  ask(m).then(reply);return true;
});
