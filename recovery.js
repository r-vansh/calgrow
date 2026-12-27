// Account health. Read counts and versions only when the account panel is used.
let snapWrites=0,backupInfo=null,checkId=0;
const failedSnaps=new Set();
function cleanAccount(){
 return !!user&&!busy&&!dirty&&!collision&&!snapWrites&&syncStatus==='synced'&&
  Object.values(keys).every(k=>get(k)===(syncBase(k+'.sync').raw??null));
}
function matchesCloud(){
 return Object.entries(keys).every(([kind,k])=>
   (backupInfo?.versions?.[kind]||'')===(syncBase(k+'.sync').version||''));
}
window.calgrowBackupStatus=()=>{
 if(snapWrites)return 'Uploading Snap…';
 if(failedSnaps.size)return 'Snap change failed · retry in Snap';
 if(!navigator.onLine)return 'Offline · sync unconfirmed';
 if(!cleanAccount())return 'Sync incomplete';
 if(!backupInfo)return 'Checking cloud copies…';
 if(backupInfo.error)return 'Cloud check unavailable · retry sync';
 if(backupInfo.snaps!==backupInfo.verified)return 'Missing Snap files · keep your local data';
 if(!matchesCloud())return 'Journal changed · sync to verify';
 return 'Synced · '+backupInfo.verified+' Snap files verified';
};
window.checkBackups=async()=>{
 if(!user)return;
 const id=++checkId;
 backupInfo=null;
 try{
  const {data,error}=await client.rpc('calgrow_backup_state');
  if(error)throw error;
  if(id===checkId)backupInfo=data;
 }catch{if(id===checkId)backupInfo={error:true}}
 notifySync();
};
window.afterJournalSync=()=>{
 if(backupInfo&&!backupInfo.error&&!matchesCloud())checkBackups();
};
window.addEventListener('offline',notifySync);
const originalSnapAction=window.snapAction;
window.snapAction=async (op,key,data)=>{
 if(!user||!['add','replace','delete'].includes(op))return originalSnapAction(op,key,data);
 snapWrites++;notifySync();
 try{
  const r=await originalSnapAction(op,key,data);
  failedSnaps.delete(key);
  return r;
 }catch(e){failedSnaps.add(key);throw e}
 finally{snapWrites--;if(!window.recoveryBusy)checkBackups();notifySync()}
};

async function collectExpired(){
 if(!user)return;
 const stamp='calgrow-cleaned-'+user;
 if(Date.now()-Number(get(stamp))<86400000)return;
 const {data,error}=await client.from('calgrow_retired').select('revision').eq('owner_id',user).limit(100);
 if(error)return;
 if(data.length){
  const ids=data.map(r=>r.revision);
  const result=await client.storage.from('calgrow-snaps').remove(ids.map(id=>user+'/'+id+'.webp'));
  if(result.error)return;
  await client.from('calgrow_retired').delete().eq('owner_id',user).in('revision',ids);
 }
 localStorage.setItem(stamp,String(Date.now()));
}
setTimeout(()=>collectExpired().catch(()=>{}),30000);

function addText(parent,tag,text){
 const el=document.createElement(tag);
 el.textContent=text;parent.append(el);return el;
}
function missingRecords(old,current){
 const rows=[];
 const known=new Set(Object.values(current.days).flatMap(d=>d.entries.map(e=>e.id)));
 for(const [day,d] of Object.entries(old.days)){
  if(!/^\d{4}-\d\d-\d\d$/.test(day))continue;
  for(const item of d.entries)if(!known.has(item.id))rows.push({item,day,group:'entries'});
 }
 for(const group of ['samples','savedFoods','savedMeals','supplements']){
  const ids=new Set((current[group]||[]).map(i=>i.id));
  for(const item of old[group]||[])if(item.id&&!ids.has(item.id))
    rows.push({item,day:item.at?.slice(0,10),group});
 }
 return rows;
}
function mergeMissing(old,current,selected){
 const ids=new Set(selected.map(r=>r.item.id));
 const photos=new Set();
 for(const {item,day,group} of selected){
  if(group==='entries'){
   (current.days[day]??={entries:[],messages:[]}).entries.push(item);
  }else (current[group]??=[]).push(item);
  photos.add(item.id);photos.add(item.foodId);photos.add(item.photoId);
  if(Array.isArray(item.items))for(const x of item.items)photos.add(x.foodId||x.id);
 }
 current.samples.sort((a,b)=>a.at.localeCompare(b.at));
 for(const [day,d] of Object.entries(old.days)){
  if(!/^\d{4}-\d\d-\d\d$/.test(day))continue;
  for(const m of d.messages||[]){
   const recovered=m.entries?.filter(id=>ids.has(id));
   if(!recovered?.length)continue;
   const dest=current.days[day]??={entries:[],messages:[]};
   const prior=dest.messages.find(x=>x.id===m.id);
   if(prior)prior.entries=[...new Set([...(prior.entries||[]),...recovered])];
   else dest.messages.push({...m,entries:recovered});
   photos.add(m.mealPhotoId);
  }
 }
 for(const id of photos)if(id&&Object.hasOwn(old.foodPhotos||{},id)&&!Object.hasOwn(current.foodPhotos||{},id))
   (current.foodPhotos??={})[id]=old.foodPhotos[id];
 return JSON.stringify(current);
}

async function openRecovery(command){
 if(window.recoveryBusy)return;
 window.recoveryBusy=true;
 const dialog=document.createElement('dialog');
 dialog.className='sync-review';
 dialog.style.cssText='max-height:84dvh;overflow:auto;color:#30241c';
 const add=(tag,t)=>addText(dialog,tag,t);
 let working=false;
 const problem=e=>{dialog.replaceChildren();add('h2','Backup interrupted');add('p',e.safe||'Check your connection and available space, then refresh before retrying.');close()};
 const run=async fn=>{
   if(working)return;
   working=true;
   try{await fn()}catch(e){problem(e)}finally{working=false}
 };
 function button(label,fn){add('button',label).onclick=()=>run(fn)}
 function close(){button('Close',()=>dialog.close())}
 dialog.oncancel=e=>{if(working)e.preventDefault()};
 dialog.onclose=()=>{window.recoveryBusy=false;dialog.remove();if(user)checkBackups()};
 document.body.append(dialog);dialog.showModal();
 const date=t=>new Date(t).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
 async function rows(table,fields,order){
  const {data,error}=await client.from(table).select(fields).eq('owner_id',user).order(order,{ascending:false});
  if(error)throw error;
  return data;
 }
 async function history(){
  dialog.replaceChildren();add('h2','Recovery history');
  add('p','Daily at midnight IST. Up to 14 days, 30 versions or 8 MiB per section. Unchanged copies share a version.');
  close();
  const [points,trash]=await Promise.all([rows('calgrow_history','kind,version,saved_at,reason,bytes','saved_at'),rows('calgrow_trash','day,slot,revision,removed_at','removed_at')]);
  add('h3','Deleted & replaced Snaps · '+trash.length);
  add('p','Up to 14 days, 100 photos or 24 MiB. Restores use a free slot on the original date.');
  for(const photo of trash)button('Restore · '+photo.day+' · Photo '+photo.slot+' · '+date(photo.removed_at),async()=>{
    if(!confirm('Restore this photo without replacing current photos?'))return;
    const {error}=await client.rpc('calgrow_recover_photo',{photo:photo.revision});
    if(error)throw {safe:error.message.includes('No free slot')?'All three slots are occupied. The photo remains in recovery.':'Could not restore the photo. Refresh history and retry.'};
    snapRevisions.clear();await history();addText(dialog,'p','Restored. Refresh Snap to see it.');dialog.scrollTop=dialog.scrollHeight;
  });
  add('h3','Journal & planner');
  add('p','Select a journal version to recover individual missing items or restore that version.');
  for(const point of points)button((point.kind==='notes'?'Planner':'Journal')+' · '+date(point.saved_at)+' · '+point.reason,()=>details(point));
 }
 async function details(point){
  const {kind,version}=point,key=keys[kind];
  if(!cleanAccount())throw {safe:'Finish syncing or resolve the sync conflict first.'};
  const local=get(key),expected=syncBase(key+'.sync').version;
  const {data,error}=await client.from('calgrow_history').select('payload').eq('owner_id',user).eq('kind',kind).eq('version',version).single();
  if(error)throw error;
  const old=JSON.parse(data.payload),current=JSON.parse(local);
  const journal=kind==='journal';
  dialog.replaceChildren();add('h2',journal?'Journal':'Planner');add('p',date(point.saved_at));
  button('Back to history',history);
  async function restore(selected){
   if(!cleanAccount()||get(key)!==local||syncBase(key+'.sync').version!==expected)
     throw {safe:'Data changed. Refresh history before restoring.'};
   if(!confirm(selected?'Restore '+selected.length+' missing items and keep newer records?':'Replace this entire section on all devices? The current version will be saved first.'))return;
   const merged=selected?mergeMissing(old,current,selected):null;
   const {error}=await client.rpc('calgrow_recover_log',{section:kind,point_id:version,expected_version:expected,merged});
   if(error)throw error;
   location.reload();
  }
  if(journal){
   const missing=missingRecords(old,current);
   add('p',missing.length+' missing items · existing IDs are preserved.');
   if(missing.length){
     const choices=[];
     button('Restore selected',()=>{const items=choices.filter(x=>x.box.checked).map(x=>x.row);if(items.length)return restore(items)});
     for(const row of missing){
       const i=row.item,box=document.createElement('input');box.type='checkbox';
       const label=add('label',[row.day,i.name||i.meta?.name||i.k||row.group,i.v??i.qty].filter(v=>v!=null).join(' · '));
       label.style.cssText='display:block;padding:12px 0';label.prepend(box);choices.push({row,box});
     }
   }
  }
  if(expected!==version)button('Restore entire '+(journal?'journal':'planner'),()=>restore(null));
  close();
 }
 await run(async()=>{
  if(command==='history')return history();
  if(command==='importSnaps')return importPhotos(add,button,close,run);
  await archive(add,button,close,run);
 });
}

// ZIP STORE: already compressed photos, ASCII paths, independent small volumes.
function backupZip(){
 const files=[],index=[],encoder=new TextEncoder();
 const table=Uint32Array.from({length:256},(_,i)=>{
  for(let n=0;n<8;n++)i=(i>>>1)^((i&1)?0xedb88320:0);
  return i;
 });
 let offset=0;
 function header(...numbers){
  const bytes=new Uint8Array(numbers.length*2),view=new DataView(bytes.buffer);
  numbers.forEach((n,i)=>view.setUint16(i*2,n,true));
  return bytes;
 }
 return {
  get size(){return offset},
  put(path,data){
   const name=encoder.encode(path);
   if(typeof data==='string')data=encoder.encode(data);
   let crc=-1;
   for(let i=0;i<data.length;i++)crc=(crc>>>8)^table[(crc^data[i])&255];
   crc=~crc;
   const len=data.length;
   const common=[20,0,0,0,33,crc,crc>>>16,len,len>>>16,len,len>>>16,name.length,0];
   const local=header(0x4b50,0x0403,...common);
   files.push(local,name,new Blob([data]));
   index.push(header(0x4b50,0x0201,20,...common,0,0,0,0,0,offset,offset>>>16),name);
   offset+=local.length+name.length+len;
  },
  finish(){
   const count=index.length/2,size=index.reduce((a,b)=>a+b.length,0);
   return new Blob([...files,...index,header(0x4b50,0x0605,0,0,count,count,size,size>>>16,offset,offset>>>16,0)],{type:'application/zip'});
  }
 };
}
async function archive(add,button,close,run){
 const owner=user;
 add('h2','Download with photos');
 add('p','Private, unencrypted ZIP files. Save every part somewhere secure. Includes current records and Snaps, excluding recovery history.');
 const status=add('p','Reading photo list…');
 if(owner&&!cleanAccount())throw {safe:'Finish syncing first. You can still download the local JSON separately.'};
 const photos=JSON.parse(await window.snapAction('list',''));
 let pos=0,part=0;
 const when=new Date().toISOString();
 status.textContent=photos.length+' photos · prepared one at a time';
 async function prepare(){
  if(owner!==user)throw Error();
  const zip=backupZip();
  if(!part){
   zip.put('CalGrow.json',JSON.stringify({version:1,exportedAt:when,db:JSON.parse(get(keys.notes)||'{}'),journal:JSON.parse(get(keys.journal)||'null')}));
   zip.put('Restore.txt','Extract all parts. In Account & backups restore CalGrow.json first, then select the dated files inside Snaps using Restore extracted Snap photos. Existing photo slots are skipped.');
  }
  while(pos<photos.length&&zip.size<15*1024*1024){
   const key=photos[pos];
   status.textContent='Reading photo '+(pos+1)+' of '+photos.length;
   if(owner!==user||!/^\d{4}-\d\d-\d\d(-[23])?$/.test(key))throw Error();
   const encoded=await window.snapAction(owner?'export':'get',key);
   const binary=atob(encoded),bytes=new Uint8Array(binary.length);
   for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);
   zip.put('Snaps/'+key+(encoded.startsWith('UklG')?'.webp':'.jpg'),bytes);
   pos++;
  }
  const link=document.createElement('a');
  link.download='CalGrow-'+when.replace(/[:.]/g,'-')+'-part-'+(++part)+'.zip';
  const url=link.href=URL.createObjectURL(zip.finish());
  const save=add('button','Save ZIP · part '+part);
  status.textContent=pos+' of '+photos.length+' photos prepared';
  save.closest('dialog').addEventListener('close',()=>setTimeout(()=>URL.revokeObjectURL(url),5000),{once:true});
  save.onclick=()=>{
   link.click();save.remove();
   setTimeout(()=>URL.revokeObjectURL(url),5000);
   if(pos<photos.length){
    const next=add('button','Prepare next part');
    next.onclick=()=>{next.remove();run(prepare)};
   }else status.textContent='Check Downloads for all '+part+' part(s) before clearing any data.';
  };
 }
 const start=add('button','Prepare backup');
 start.onclick=()=>{start.remove();run(prepare)};
 close();
}

function importPhotos(add,button,close,run){
 add('h2','Restore Snap photos');
 add('p','Select the dated photos from an extracted Snaps folder. Occupied slots will be skipped. New photos use your usual Snap storage.');
 const status=add('p','');
 const input=add('input','');
 input.type='file';input.accept='.webp,.jpg,.jpeg';input.multiple=true;
 input.onchange=()=>run(async()=>{
  const owner=user;
  if(!input.files.length||!confirm('Add missing photos to '+(owner?'your signed-in account':'this browser')+'?'))return;
  input.disabled=true;
  const existing=new Set(JSON.parse(await window.snapAction('list','')));
  let added=0,skipped=0;
  for(const file of input.files){
   const key=file.name.match(/^(\d{4}-\d\d-\d\d(?:-[23])?)\.(webp|jpe?g)$/i)?.[1];
   if(!key||existing.has(key)||!file.size||file.size>5*1024*1024){skipped++;continue}
   const image=/\.webp$/i.test(file.name)?file:await snapPreview(file);
   const encoded=await snapBase64(image);
   if(owner!==user)throw Error();
   await window.snapAction('add',key,encoded);
   existing.add(key);
   status.textContent=++added+' restored';
  }
  status.textContent=added+' restored · '+skipped+' skipped. Refresh Snap to see changes.';
  input.disabled=false;input.value='';
 });
 close();
}
