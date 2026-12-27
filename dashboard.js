import{get,set,settings,render,isStop,STOP}from'./db.js';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let draft=await get('draft',{contacts:[],template:'',name:'',common:[],asCaption:false}),files=await get('files',[]),rows=[];
const keep=()=>set('draft',draft);
document.querySelectorAll('section').forEach((s,i)=>{const b=document.createElement('button');b.textContent={Overview:'Progress','New Campaign':'Send','Message Templates':'Templates','Campaign History':'History'}[s.id]||s.id;b.onclick=()=>{document.querySelectorAll('section,nav button').forEach(x=>x.classList.remove('on'));s.classList.add('on');b.classList.add('on')};document.querySelector('nav').append(b);if(i===1)b.click()});

function contact(o){const raw=String(o.phone??'').trim();const phone=raw.replace(/\D/g,'').replace(/^00/,'');return{...o,phone,valid:/^[1-9]\d{7,14}$/.test(phone)&&!/[a-z]/i.test(raw),status:'pending'}}
function add(list){const seen=new Set(draft.contacts.map(c=>c.phone));let dup=0;for(const c of list.map(contact)){if(c.phone&&seen.has(c.phone)){dup++;continue}seen.add(c.phone);draft.contacts.push(c)}keep();draw();alert(`Added ${list.length-dup}. Removed ${dup} duplicates.`)}
function draw(){
  $('count').textContent=`${draft.contacts.length} contacts, ${draft.contacts.filter(c=>!c.valid).length} invalid (first 300 shown; click a name or phone to edit)`;
  $('contacts').innerHTML='<tr><th>Name<th>Phone<th>Check<th>'+draft.contacts.slice(0,300).map((c,i)=>`<tr><td contenteditable data-i="${i}" data-k="name">${esc(c.name)}<td contenteditable data-i="${i}" data-k="phone">${esc(c.phone)}<td>${!c.valid?'Invalid':c.optIn?'Ready':'No opt-in'}<td><button data-del="${i}">Remove</button>`).join('');
  const keys=[...new Set(['name','phone',...draft.contacts.flatMap(c=>Object.keys(c))])].filter(k=>!['valid','status','optIn'].includes(k));
  $('vars').innerHTML='<option value="">Insert variable</option>'+keys.map(k=>`<option>${esc(k)}</option>`).join('');
  $('preview').textContent=draft.contacts[0]?render(draft.template,draft.contacts[0]).text:draft.template;
  $('fileList').innerHTML=files.map((f,i)=>`<p><label><input type="checkbox" data-common="${i}" ${draft.common.includes(f.name)?'checked':''}> Send to all: ${esc(f.name)}</label> <button data-rm="${i}">Remove</button><br>${f.type.startsWith('image')?`<img src="${f.data}" width="120" alt="">`:f.type.startsWith('video')?`<video src="${f.data}" width="200" controls></video>`:''}</p>`).join('');
}
$('contacts').addEventListener('focusout',e=>{const{i,k}=e.target.dataset;if(!k)return;const c=draft.contacts[i];if(c[k]===e.target.textContent||(!c[k]&&!e.target.textContent))return;draft.contacts[i]=contact({...c,[k]:e.target.textContent});if(draft.contacts.some((x,j)=>j!=i&&x.phone===draft.contacts[i].phone))draft.contacts.splice(i,1);keep();draw()});
document.addEventListener('click',async e=>{const d=e.target.dataset;
  if(d.del){draft.contacts.splice(d.del,1);keep();draw()}
  if(d.rm){const[f]=files.splice(d.rm,1);draft.common=draft.common.filter(n=>n!==f.name);await set('files',files);keep();draw()}
  if(d.cmd){
    if(d.cmd==='start'){const s=await get('state',{});if(['running','paused'].includes(s.status)&&!confirm('Replace the unfinished campaign?'))return;if(s.status==='running')return alert('Stop the running campaign first.');
      const c=draft.contacts;if(!c.length)return alert('Add contacts first.');if(!confirm(`Send to ${c.filter(x=>x.valid&&x.optIn).length} opted-in contacts?`))return;
      await set('campaign',{...draft,name:draft.name||'Campaign '+new Date().toLocaleDateString()})}
    await chrome.runtime.sendMessage({type:d.cmd,status:d.status});refresh()}});
$('addPaste').onclick=()=>add($('paste').value.split(/[\n,;]+/).filter(x=>x.trim()).map(phone=>({phone,optIn:$('consent').checked})));
$('sheet').onchange=async e=>{const wb=XLSX.read(await e.target.files[0].arrayBuffer(),{cellDates:true});rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:''});rows.forEach(r=>{for(const k in r)if(r[k] instanceof Date)r[k]=new Date(+r[k]+432e5).toLocaleDateString('en-GB')});if(!rows.length)return alert('The sheet is empty.');
  const heads=Object.keys(rows[0]);const sel=(id,label,re)=>`<label>${label} <select id="m_${id}"><option value="">None</option>${heads.map(h=>`<option ${re.test(h)?'selected':''}>${esc(h)}</option>`).join('')}</select></label> `;
  $('map').innerHTML=sel('phone','Phone',/phone|mobile|number/i)+sel('name','Name',/^name/i)+sel('optIn','Opt-in (yes/no)',/opt|consent/i)+sel('due_date','Due date',/due|expir|renew|end/i)+sel('attachment','Attachment file name',/attach|file/i)+`<button id="import">Import ${rows.length} rows</button>`;
  $('import').onclick=()=>{const m=k=>$('m_'+k).value;if(!m('phone')||!m('optIn'))return alert('Map both the phone and opt-in columns.');
    add(rows.map(r=>{const o={};for(const h in r)o[h.trim().toLowerCase().replace(/\s+/g,'_')]=r[h];return{...o,phone:r[m('phone')],name:r[m('name')]??'',due_date:r[m('due_date')]??'',attachment:r[m('attachment')]??'',optIn:/^(yes|y|true|1)$/i.test(String(r[m('optIn')]).trim())}}))}};
$('tpl').value=draft.template;$('name').value=draft.name;$('asCaption').checked=draft.asCaption;
$('tpl').oninput=()=>{draft.template=$('tpl').value;keep();draw()};
$('name').oninput=()=>{draft.name=$('name').value;keep()};
$('asCaption').onchange=()=>{draft.asCaption=$('asCaption').checked;keep()};
$('vars').onchange=()=>{$('tpl').setRangeText(`{{${$('vars').value}}}`,$('tpl').selectionStart,$('tpl').selectionEnd,'end');$('tpl').oninput()};
$('files').onchange=async e=>{for(const f of e.target.files){if(f.size>16e6){alert(f.name+' is over 16 MB');continue}const data=await new Promise(r=>{const x=new FileReader();x.onload=()=>r(x.result);x.readAsDataURL(f)});files=files.filter(x=>x.name!==f.name).concat({name:f.name,type:f.type,data});if(!draft.common.includes(f.name))draft.common.push(f.name)}await set('files',files);await keep();e.target.value='';draw()};
$('fileList').onchange=e=>{const f=files[e.target.dataset.common];draft.common=draft.common.filter(n=>n!==f.name);if(e.target.checked)draft.common.push(f.name);keep()};
$('save').onclick=()=>{if($('paste').value.trim()){$('addPaste').onclick();$('paste').value=''}if(files.length&&!draft.common.length&&!draft.contacts.some(c=>c.attachment)&&!confirm('No file is ticked. Send without files?'))return;document.querySelector('[data-cmd=start]').click();document.querySelector('nav button').click()};
async function tpls(){const t=await get('templates',[]);$('tpls').innerHTML='';t.forEach(x=>{const b=document.createElement('button');b.textContent=x.slice(0,50);b.onclick=()=>{$('tpl').value=x;$('tpl').oninput();alert('Template loaded')};$('tpls').append(b)})}
$('saveTpl').onclick=async()=>{await set('templates',[...await get('templates',[]),draft.template]);tpls()};
const cfg=await settings();for(const k of['interval','intervalMax','dailyLimit','optOut','tags','stopWords'])$(k).value=cfg[k];
$('saveSet').onclick=async()=>{await chrome.storage.local.set({settings:{interval:Math.max(30,+$('interval').value),intervalMax:Math.max(30,+$('interval').value,+$('intervalMax').value),dailyLimit:Math.max(1,+$('dailyLimit').value),optOut:$('optOut').value,tags:$('tags').value,stopWords:$('stopWords').value||STOP}});alert('Settings saved')};
$('export').onclick=async()=>{const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet((await shown()).map(({data,...x})=>x)),'Report');XLSX.writeFile(wb,'whatsapp-report.xlsx')};
let last='';
async function refresh(){const job=await get('campaign',{contacts:[]}),s=await get('state',{status:'idle'}),h=await withReplies(),c=job.contacts;
  const key=JSON.stringify([s,h.length,c.map(x=>x.status)]);if(key===last)return;last=key;
  const n=v=>c.filter(x=>x.status===v).length;
  $('status').textContent=({idle:'Ready to start',running:'Sending…',paused:'Paused',stopped:'Stopped',completed:'All done'}[s.status]||s.status)+(s.note?': '+s.note:'');
  const show={start:false,pause:s.status==='running',resume:['paused','stopped'].includes(s.status),stop:['running','paused'].includes(s.status),open:s.status==='paused'};
  document.querySelectorAll('[data-cmd]').forEach(b=>b.hidden=b.dataset.cmd==='retry'?s.status==='running'||!n(b.dataset.status):!show[b.dataset.cmd]);$('bar').value=c.length?100*(c.length-n('pending')-n('processing'))/c.length:0;
  $('stats').innerHTML=Object.entries({Total:c.length,Valid:c.filter(x=>x.valid).length,Invalid:c.filter(x=>!x.valid).length,Pending:n('pending'),Sent:n('sent'),Failed:n('failed'),Skipped:n('skipped'),Uncertain:n('uncertain'),'Progress %':Math.round($('bar').value)}).map(([k,v])=>`<div>${k}<b>${v}</b></div>`).join('');
  const tags=(await settings()).tags.split(',').map(t=>t.trim()).filter(Boolean),opts=(sel,first)=>[first,...tags].map((t,i)=>`<option value="${i?esc(t):''}" ${i&&t===sel?'selected':''}>${esc(t)}</option>`).join('');
  const f=$('filter').value;$('filter').innerHTML=opts(f,'All');$('auto').textContent='Opted out by reply: '+((await get('autoOut',[])).join(', ')||'none');
  $('history').innerHTML='<tr><th>Time<th>Campaign<th>Contact<th>Status<th>Details<th>Reply<th>Tag'+(await shown()).slice(-300).reverse().map(x=>`<tr><td>${esc(new Date(x.time).toLocaleString())}<td>${esc(x.campaign)}<td>${esc(x.name)} ${esc(x.phone)}<td>${x.status}<td>${esc(x.error)}<td style="white-space:pre-wrap">${esc(x.reply)}<td><select data-tag="${esc(x.phone)}">${opts(x.tag,'No tag')}</select>`).join('')}
draw();tpls();refresh();setInterval(refresh,2000);

window.alert=text=>{const t=document.createElement('div');t.className='toast';t.setAttribute('role','status');t.textContent=text;document.body.append(t);setTimeout(()=>t.remove(),4000)};
$('paste').oninput=()=>{const l=$('paste').value.split(/[\n,;]+/).filter(x=>x.trim()).map(phone=>contact({phone}));const ok=l.filter(c=>c.valid).length;$('live').textContent=l.length?`${ok} valid, ${l.length-ok} invalid`:''};
const addNumbers=$('addPaste').onclick;
$('addPaste').onclick=()=>{if(!$('consent').checked)return alert('Tick the agreement box first.');addNumbers();$('paste').value='';$('live').textContent=''};
$('save').onclick=()=>{if($('paste').value.trim()){if(!$('consent').checked)return alert('Tick the agreement box first.');$('addPaste').onclick()}if(!draft.contacts.length)return alert('Add at least one number.');document.querySelector('[data-cmd=start]').click();document.querySelector('nav button').click()};
$('interval').onchange=$('intervalMax').onchange=()=>$('saveSet').onclick();
$('clear').onclick=()=>{if(confirm('Remove all contacts from the list?')){draft.contacts=[];keep();draw()}};
$('sample').onclick=()=>{const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet([{Name:'Ahmed',Phone:'971501234567','Opt-in':'yes',Attachment:''}]),'Contacts');XLSX.writeFile(wb,'sample-contacts.xlsx')};
setInterval(async()=>{const s=await get('state',{}),left=Math.round((await get('next',0)-Date.now())/1000);$('next').textContent=s.status==='running'&&left>0?`Next message in ${Math.floor(left/60)}:${String(left%60).padStart(2,'0')}`:''},1000);

async function withReplies(){const r=await get('replies',{}),g=await get('tags',{});return(await get('history',[])).map(x=>({...x,tag:g[x.phone]||'',reply:x.status==='sent'&&r[x.phone]?.at>=Date.parse(x.time)-60000?r[x.phone].text:''}))}
$('check').onclick=async()=>{
  const since={};for(const x of await get('history',[]))if(x.status==='sent')since[x.phone]=Date.parse(x.time)-60000;
  const list=Object.entries(since).map(([phone,t])=>({phone,since:t}));if(!list.length)return alert('No sent messages yet.');
  $('check').disabled=true;alert('Checking replies…');
  const found=await chrome.runtime.sendMessage({type:'replies',list});$('check').disabled=false;
  if(!found)return alert('Could not read replies. Refresh WhatsApp Web and try again.');
  await set('replies',{...await get('replies',{}),...found});last='';refresh();alert(`${Object.keys(found).length} of ${list.length} contacts have replied.`)};

async function shown(){const f=$('filter').value;return(await withReplies()).filter(x=>!f||x.tag===f)}
$('filter').onchange=()=>{last='';refresh()};
$('history').onchange=async e=>{const p=e.target.dataset.tag;if(p)await set('tags',{...await get('tags',{}),[p]:e.target.value})};
async function checkReplies(){
  const since={};for(const x of await get('history',[]))if(x.status==='sent')since[x.phone]??=Date.parse(x.time)-60000;
  const list=Object.entries(since).map(([phone,t])=>({phone,since:t}));if(!list.length){alert('No sent messages yet.');return}
  alert('Checking replies…');const found=await chrome.runtime.sendMessage({type:'replies',list});
  if(!found){alert('Could not read replies. Refresh WhatsApp Web and try again.');return}
  await set('replies',{...await get('replies',{}),...found});const words=(await settings()).stopWords;
  await set('autoOut',[...new Set([...await get('autoOut',[]),...Object.keys(found).filter(p=>isStop(found[p].text,words))])]);
  last='';refresh();alert(`${Object.keys(found).length} of ${list.length} contacts have replied.`);return found}
$('check').onclick=checkReplies;
$('follow').onclick=async()=>{
  if(!await checkReplies())return;
  const h=await withReplies(),out=new Set(await get('autoOut',[])),done=new Set(h.filter(x=>x.followup&&x.status==='sent').map(x=>x.phone)),replied=await get('replies',{}),cut=Date.now()-$('after').value*864e5,due=new Map();
  for(const x of h)if(x.status==='sent'&&Date.parse(x.time)<cut&&!replied[x.phone]&&!done.has(x.phone)&&!out.has(x.phone))due.set(x.phone,{...x.data,name:x.name,phone:x.phone,optIn:true,followup:true,message:'',status:'pending',done:0,error:''});
  if(!due.size)return alert('Nobody needs a follow-up.');
  if(!confirm(`Replace the contact list and message with a follow-up to ${due.size} people?`))return;
  draft.contacts=[...due.values()].map(c=>({...c,valid:true}));draft.template=READY.General['Follow-up'];draft.name='Follow-up';draft.common=[];await keep();$('tpl').value=draft.template;$('name').value=draft.name;draw();document.querySelectorAll('nav button')[1].click();alert('Review the message, then start sending.')};
const READY={General:{'Renewal reminder':'Hello {{name|there}},\n\nA reminder that {{item|your plan}} is due on {{due_date|soon}}. Would you like help renewing it?\n\nReply STOP to opt out.','New offer':'Hello {{name|there}},\n\nWe have a new offer on {{item|our products}}. Would you like the details?\n\nReply STOP to opt out.','Appointment reminder':'Hello {{name|there}}, this is a reminder of your appointment on {{due_date|the agreed date}}. Please reply to confirm.','Payment reminder':'Hello {{name|there}}, a friendly reminder that your payment of {{amount|the balance}} is due on {{due_date|soon}}.','Follow-up':'Hello {{name|there}}, just following up on my earlier message. Can I help with anything?\n\nReply STOP to opt out.'},
Property:{'Tenancy renewal':'Hello {{name|there}},\n\nThe tenancy for {{property|your property}} ends on {{due_date|soon}}. Is your tenant renewing? I can help with the renewal or finding a new tenant.','New tenant search':'Hello {{name|there}}, are you looking for a new tenant for {{property|your property}}? I can help.'}};
$('ready').innerHTML='<option value="">Ready-made templates</option>'+Object.entries(READY).map(([g,t])=>`<optgroup label="${g}">${Object.keys(t).map(k=>`<option value="${g}|${k}">${k}</option>`).join('')}</optgroup>`).join('');
$('ready').onchange=()=>{const[g,k]=$('ready').value.split('|');if(k){$('tpl').value=READY[g][k];$('tpl').oninput()}};
$('dueOnly').onclick=()=>{const today=new Date().setHours(0,0,0,0),end=today+$('days').value*864e5;
  const keepers=draft.contacts.filter(c=>{const s=String(c.due_date||''),iso=s.match(/^(\d{4})-(\d\d?)-(\d\d?)/),dmy=s.match(/^(\d\d?)[\/-](\d\d?)[\/-](\d{4})/),t=iso?new Date(iso[1],iso[2]-1,iso[3]):dmy?new Date(dmy[3],dmy[2]-1,dmy[1]):null;return t&&+t>=today&&+t<=end});
  if(!keepers.length)return alert('No contacts are due in that period. Check the Due date column.');
  if(confirm(`Keep ${keepers.length} due contacts and remove ${draft.contacts.length-keepers.length} others?`)){draft.contacts=keepers;keep();draw()}};
draft.from??='10:00';draft.to??='18:00';
for(const k of['startAt','from','to','testNo']){$(k).value=draft[k]||'';$(k).onchange=()=>{draft[k]=$(k).value;keep()}}
$('test').onclick=async()=>{const c=contact({phone:$('testNo').value});if(!c.valid)return alert('Enter your number with country code.');
  const{text}=render(draft.template,draft.contacts[0]||{}),steps=[...(text.trim()?[{text}]:[]),...files.filter(f=>draft.common.includes(f.name)).map(file=>({file}))];
  if(!steps.length)return alert('Write a message or add a file first.');
  alert('Sending test…');alert(await chrome.runtime.sendMessage({type:'test',phone:c.phone,steps}))};
