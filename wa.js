// Runs inside WhatsApp Web. Sends through wa-js, so no chat has to be opened.
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function send({phone,text,file,caption}){
  let chat;
  try{const found=await WPP.contact.queryExists(phone+'@c.us');if(!found)return{result:'failed',error:'Number is not on WhatsApp'};chat=found.wid.toString()}
  catch(e){return{result:'failed',error:e.message}}
  try{
    const opts={createChat:true,waitForAck:true};
    const r=file?await WPP.chat.sendFileMessage(chat,file.data,{...opts,type:'auto-detect',filename:file.name,caption}):await WPP.chat.sendTextMessage(chat,text,opts);
    // ack: 1 = sent, 2 = delivered, 3 = read
    for(let i=0;i<(file?240:60);i++){
      const ack=(await WPP.chat.getMessageById(r.id))?.ack;
      if(ack>=1)return{result:'sent',receipt:ack>=2?'delivered':'sent'};
      if(ack<0)return{result:'failed',error:'WhatsApp rejected the message'};
      await sleep(500);
    }
    return{result:'uncertain',error:'Submitted but not confirmed'};
  }catch(e){return{result:'uncertain',error:e.message}}
}
async function replies(list){
  const out={};
  for(const {phone,since} of list){
    try{
      const found=await WPP.contact.queryExists(phone+'@c.us');if(!found)continue;
      const got=(await WPP.chat.getMessages(found.wid.toString(),{count:30})).filter(x=>!x.id.fromMe&&x.t*1000>=since);
      const text=got.map(x=>x.type==='chat'?x.body:`[${x.type}] ${x.caption||''}`).join('\n');
      if(text)out[phone]={text,at:got.at(-1).t*1000};
    }catch(e){console.warn('Reply check failed',phone,e.message)}
  }
  return out;
}
window.addEventListener('message',async e=>{
  const m=e.data;if(e.source!==window||m?.to!=='wabulk-page')return;
  const reply=data=>window.postMessage({to:'wabulk-ext',id:m.id,data},location.origin);
  if(m.type==='replies')return reply(await replies(m.list));
  if(m.type==='send')return reply(await send(m.step));
  reply({state:!window.WPP?.isReady?'loading':WPP.conn.isAuthenticated()?'ready':'qr'});
});
