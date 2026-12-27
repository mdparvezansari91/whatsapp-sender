import{get,set,settings,render,isStop}from'./db.js';
let busy=false;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const setState=(status,note='')=>set('state',{status,note});
const schedule=sec=>{const when=Date.now()+sec*1000;set('next',when);chrome.alarms.create('tick',{when})};

async function waTab(){
  const tabs=await chrome.tabs.query({url:'https://web.whatsapp.com/*'});
  if(tabs[0])return tabs[0];
  return chrome.tabs.create({url:'https://web.whatsapp.com/',active:false});
}
async function waitState(id){
  let s='loading';
  for(let i=0;i<60;i++){
    await sleep(1000);
    try{if((await chrome.tabs.get(id)).status!=='complete')continue;s=(await chrome.tabs.sendMessage(id,{type:'state'})).state}catch{continue}
    if(s!=='loading')return s;
  }
  return s;
}
async function log(job,c){
  const h=await get('history',[]);
  h.push({campaign:job.name,name:c.name||'',phone:c.phone,message:c.text||'',attachment:(c.files||[]).join(', '),time:new Date().toISOString(),status:c.status,error:c.error||'',followup:!!c.followup,data:{...c}});
  await set('history',h);
}
async function finish(job,c,status,error=''){c.status=status;c.error=error;await set('campaign',job);await log(job,c)}

async function tick(){
  if(busy)return;busy=true;
  const alive=setInterval(()=>chrome.runtime.getPlatformInfo(),20000);
  try{
    if((await get('state',{})).status!=='running')return;
    const job=await get('campaign'),cfg=await settings();
    const c=job.contacts.find(x=>x.status==='pending');
    if(!c)return setState('completed');
    const out=new Set([...cfg.optOut.split(/\s+/).map(x=>x.replace(/\D/g,'')),...await get('autoOut',[])]);
    const d=new Date(Math.max(Date.now(),Date.parse(job.startAt)||0)),hm=d.toTimeString().slice(0,5),from=job.from||'00:00',to=job.to||'23:59';
    if(from<to&&(hm<from||hm>=to)){if(hm>=to)d.setDate(d.getDate()+1);d.setHours(...from.split(':').map(Number),0,0)}
    if(d-Date.now()>1000){await setState('running','Waiting until '+d.toLocaleString());return schedule((d-Date.now())/1000)}
    await setState('running');
    const {text,missing}=render(job.template,c);c.text=text;
    const files=await get('files',[]);
    const own=String(c.attachment||'').split(';').map(x=>x.trim()).filter(Boolean);
    const lost=own.filter(n=>!files.some(f=>f.name===n));
    const send=files.filter(f=>job.common.includes(f.name)||own.includes(f.name));
    c.files=send.map(f=>f.name);
    const skip=!c.valid?'Invalid number':!c.optIn?'No opt-in':out.has(c.phone)?'Opted out':missing.length?'Missing: '+missing.join(', '):lost.length?'File not uploaded: '+lost.join(', '):!text.trim()&&!send.length?'Empty message':'';
    if(skip){await finish(job,c,'skipped',skip);return schedule(1)}
    const day=new Date().toDateString();
    const today=(await get('history',[])).filter(h=>h.status==='sent'&&new Date(h.time).toDateString()===day).length;
    if(today>=cfg.dailyLimit)return setState('paused','Daily limit reached');
    if(!navigator.onLine){schedule(60);return}
    const steps=[...(text.trim()?[{text}]:[]),...send.map(f=>({file:f}))];
    c.done=c.done||0;
    // A text message goes first; files follow. The first file needs no caption because the text is already sent.
    if(job.asCaption&&text.trim()&&send.length){steps.shift();steps[0].caption=text}
    const tab=await waTab();
    while(c.done<steps.length){
      const step=steps[c.done];
      await chrome.tabs.update(tab.id,{autoDiscardable:false});
      const s=await waitState(tab.id);
      if(s==='qr')return setState('paused','Log in to WhatsApp Web (scan the QR code), then resume');
      if(s==='restricted')return setState('paused','WhatsApp reported a restriction. Check your account.');
      if(s!=='ready'){schedule(60);return}
      if((await get('state')).status!=='running')return;
      const prior=c.done?null:(await get('history',[])).find(x=>x.phone===c.phone&&x.status==='sent');
      if(prior){const got=await chrome.tabs.sendMessage(tab.id,{type:'replies',list:[{phone:c.phone,since:Date.parse(prior.time)-60000}]});
        if(isStop(got[c.phone]?.text,cfg.stopWords)){await set('autoOut',[...await get('autoOut',[]),c.phone]);await finish(job,c,'skipped','Opted out by reply');break}}
      c.status='processing';await set('campaign',job);
      let r;
      try{r=await chrome.tabs.sendMessage(tab.id,{type:'send',step:{...step,phone:c.phone}})}catch(e){r={result:'uncertain',error:'Lost contact with the tab'}}
      if(r.result!=='sent'){await finish(job,c,r.result,r.error);if(r.result==='uncertain')await setState('paused','Check the chat for '+c.phone+' before resuming');break}
      c.done++;c.receipt=r.receipt;await set('campaign',job);
      if(c.done===steps.length)await finish(job,c,'sent');else await sleep(3000);
    }
    if((await get('state')).status==='running'){const min=Math.max(30,cfg.interval),max=Math.max(min,cfg.intervalMax);schedule(min+Math.random()*(max-min))}
  }catch(e){await setState('paused','Error: '+e.message)}
  finally{clearInterval(alive);busy=false}
}
async function recover(){
  if(busy)return;
  const job=await get('campaign');if(!job)return;
  for(const c of job.contacts)if(c.status==='processing')await finish(job,c,'uncertain','Interrupted while sending');
  if((await get('state',{})).status==='running')schedule(30);
}
chrome.runtime.onStartup.addListener(recover);
chrome.runtime.onInstalled.addListener(recover);
chrome.alarms.onAlarm.addListener(tick);
chrome.runtime.onMessage.addListener((m,_,reply)=>{(async()=>{
  if(m.type==='replies'){try{const t=await waTab();reply(await chrome.tabs.sendMessage(t.id,m))}catch{reply(null)}return}
  if(m.type==='test'){
    if(busy||(await get('state',{})).status==='running')return reply('Pause the campaign before testing.');
    busy=true;let msg='Test sent. Check your phone.';
    try{const t=await waTab();if(await waitState(t.id)!=='ready')throw new Error('WhatsApp Web is not ready');
      for(const step of m.steps){const r=await chrome.tabs.sendMessage(t.id,{type:'send',step:{...step,phone:m.phone}});if(r.result!=='sent')throw new Error(r.error)}
    }catch(e){msg='Test failed: '+e.message}
    busy=false;return reply(msg)}
  if(m.type==='open'){const t=await waTab();await chrome.tabs.update(t.id,{active:true});await chrome.windows.update(t.windowId,{focused:true})}
  if(m.type==='start'||m.type==='resume'){await recover();await setState('running');tick()}
  if(m.type==='pause')await setState('paused');
  if(m.type==='stop'){await setState('stopped');chrome.alarms.clear('tick')}
  if(m.type==='retry'){const job=await get('campaign');if(job&&!busy){for(const c of job.contacts)if(c.status===m.status){c.status='pending';c.error=''}await set('campaign',job)}}
  reply(true)})();return true});
chrome.action.onClicked.addListener(async tab=>{
  let [wa]=await chrome.tabs.query({url:'https://web.whatsapp.com/*',windowId:tab.windowId});
  if(wa)await chrome.tabs.update(wa.id,{active:true});
  else wa=await chrome.tabs.create({url:'https://web.whatsapp.com/',windowId:tab.windowId});
  for(let i=0;i<60;i++){
    try{await chrome.tabs.sendMessage(wa.id,{type:'panel'});return}catch{}
    // A tab opened before installation has no scripts yet: reload it once.
    if(i===3&&(await chrome.tabs.get(wa.id)).status==='complete')await chrome.tabs.reload(wa.id);
    await sleep(1000);
  }
});
