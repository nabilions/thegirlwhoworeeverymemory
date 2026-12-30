const salt=Uint8Array.from(atob('gDm2qjIyrz3uhwxTEH0rFQ=='),c=>c.charCodeAt(0));
const form=document.querySelector('#unlock-form'), status=form.querySelector('output'), button=form.querySelector('button');
let opening=false;
form.addEventListener('submit', async e=>{
 e.preventDefault(); if(opening)return; opening=true;button.disabled=true;status.textContent='Opening your gift…';
 try{
  const secret=await crypto.subtle.importKey('raw',new TextEncoder().encode(document.querySelector('#key').value.trim()),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},secret,{name:'AES-GCM',length:256},false,['decrypt']);
  async function read(name){
   const r=await fetch('./'+name+'.bin');if(!r.ok)throw new Error('Missing asset: '+name);
   const b=new Uint8Array(await r.arrayBuffer());
   return crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},key,b.slice(12));
  }
  const body=new TextDecoder().decode(await read('gift'));
  const images=await Promise.all(['front.png','back.png'].map(async name=>URL.createObjectURL(new Blob([await read(name)],{type:'image/png'}))));
  window.archiveRead=read;window.archiveCovers=images;
  document.title='The Memory Archive';document.body.innerHTML=body;
  await import('./gift.js');
 }catch(err){if(form.isConnected){status.textContent='Could not open. Check your key or connection.';button.disabled=false;opening=false;}else{document.body.textContent='Could not open the gift. Refresh and try again.'}console.error(err)}
});
