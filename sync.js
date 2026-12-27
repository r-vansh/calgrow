const badge=document.createElement('button');
badge.type='button';
badge.hidden=true;
badge.className='sync-notice';
badge.setAttribute('aria-live','polite');
document.body.append(badge);
let syncStatus='connecting', noticeTimer;
const syncKey=()=> 'calgrow-last-sync:'+user;
window.calgrowSyncTime=()=>user ? get(syncKey()) || '' : '';
window.calgrowSyncState=()=>busy ? 'saving' : syncStatus;
const notifySync=()=>window.dispatchEvent(new Event('calgrow-sync'));
window.calgrowSyncNow=()=>{
 if(collision){badge.click();return}
 if(!user||busy)return;
 clearTimeout(timer);
 sync(true).then(()=>window.checkBackups?.());
};
function show(status) {
 syncStatus=status;
 notifySync();
 if (status==='saving') return;
 const previous=badge.dataset.state;
 if (status==='synced' && (!previous || previous==='synced')) return;
 if (previous===status) return;
 clearTimeout(noticeTimer);
 badge.dataset.state=status;
 badge.textContent=status==='conflict'?'Sync conflict · Review':
   status==='offline'?'Sync unavailable · Retry':'✓  Sync restored';
 badge.disabled=status==='synced';
 badge.hidden=false;
 if(status==='synced') noticeTimer=setTimeout(()=>{badge.hidden=true},2200);
 if(status==='offline') noticeTimer=setTimeout(()=>{badge.hidden=true},6000);
}
const keys={notes:'vr-fieldnotes-1',journal:'morsel_journal.json'};
let busy=false,ready=false,dirty=false,collision=null;
const get=k=>localStorage.getItem(k);
const cachedBase=new Map();
function syncBase(meta){
 const raw=get(meta);
 const last=cachedBase.get(meta);
 if(last&&last.raw===raw)return last.value;
 const value=JSON.parse(raw||'{}');
 cachedBase.set(meta,{raw,value});
 return value;
}
// JSON object key order and whitespace can change between Dart and the server.
// Preserve array order, nulls and types when comparing real journal contents.
function sameData(a,b){
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const fields=Object.keys(a);
 return fields.length===Object.keys(b).length &&
   fields.every(k=>Object.hasOwn(b,k)&&sameData(a[k],b[k]));
}
// Allow independent food and measurement additions, never resurrect deletions.
function mergeAdditions(old,left,right){
 const omitLogs=({days,samples,...rest})=>rest;
 if(!sameData(omitLogs(left),omitLogs(right)))return null;
 const additions=(base,list)=>{
  if(!Array.isArray(base)||!Array.isArray(list))return null;
  const ids=new Set(base.map(x=>x.id));
  if(ids.size!==base.length||list.some(x=>typeof x.id!=='string'||!x.id)||
     new Set(list.map(x=>x.id)).size!==list.length||
     !sameData(base,list.filter(x=>ids.has(x.id))))return null;
  return list.filter(x=>!ids.has(x.id));
 };
 const food=sameData(old.samples,left.samples)?left:right;
 const activity=food===left?right:left;
 if(!sameData(old.samples,food.samples))return null;
 const added=additions(old.samples,activity.samples);
 if(!added?.length)return null;
 const days={...food.days}, ids=new Set(added.map(x=>x.id)),linked=new Set();
 let count=0;
 for(const date of new Set([...Object.keys(old.days),...Object.keys(left.days),...Object.keys(right.days)])){
  if(!/^\d{4}-\d\d-\d\d$/.test(date))return null;
  const empty={entries:[],messages:[]};
  if(Object.hasOwn(old.days,date)&&(!food.days[date]||!activity.days[date]))return null;
  const base=old.days[date]??empty,a=food.days[date]??empty,b=activity.days[date]??empty;
  if(sameData(a,base)&&sameData(b,base))continue;
  if(![base,a,b].every(d=>Object.keys(d).every(k=>['entries','messages'].includes(k))))return null;
  const entries=additions(base.entries,a.entries);
  const fm=additions(base.messages,a.messages),am=additions(base.messages,b.messages);
  if(!entries||!fm||!am||!sameData(base.entries,b.entries))return null;
  const foods=new Set(entries.map(e=>e.id)),msgIds=new Set(a.messages.map(m=>m.id));
  if(entries.some(e=>ids.has(e.id))||am.some(m=>msgIds.has(m.id))||
     fm.some(m=>!(m.entries||[]).every(id=>foods.has(id))))return null;
  for(const m of am){
   if(!(m.entries||[]).every(id=>ids.has(id)))return null;
   for(const id of m.entries||[])linked.add(id);
  }
  count+=entries.length;
  const messages=[...a.messages,...am];
  if(messages.some(m=>!Number.isFinite(Date.parse(m.at))))return null;
  messages.sort((x,y)=>Date.parse(x.at)-Date.parse(y.at));
  days[date]={entries:a.entries,messages};
 }
 if(!count||linked.size!==ids.size)return null;
 const source=x=>x===left?'this device':'cloud';
 return {raw:JSON.stringify({...food,days,samples:activity.samples}),sources:[
  count+' new food '+(count===1?'entry':'entries')+' from '+source(food),
  added.length+' new '+(added.length===1?'measurement or activity':'measurements or activities')+' from '+source(activity),
  'Linked log messages from both copies'
 ]};
}
function mergeJournal(base,local,cloud){
 if(!base.version||!base.raw)return null;
 const old=JSON.parse(base.raw), left=JSON.parse(local), right=JSON.parse(cloud);
 if(![old,left,right].every(x=>x?.v===2&&x.days&&Array.isArray(x.savedMeals)))return null;
 if(!sameData(left.samples,right.samples))return mergeAdditions(old,left,right);
 const result={...right,days:{...right.days}};
 const sources=[];
 for(const key of new Set([...Object.keys(left),...Object.keys(right)])){
  if(key!=='days'&&key!=='savedMeals'&&!sameData(left[key],right[key]))return null;
 }
 function combine(target,a,b,previous,key,label){
  if(sameData(a[key],b[key]))return true;
  if(!Object.hasOwn(a,key)||!Object.hasOwn(b,key)||!Object.hasOwn(previous,key))return false;
  if(sameData(a[key],previous[key]))sources.push(label+' from cloud');
  else if(sameData(b[key],previous[key])){
   target[key]=a[key];
   sources.push(label+' from this device');
  }else return false;
  return true;
 }
 if(!combine(result,left,right,old,'savedMeals','Saved meals'))return null;
 for(const day of new Set([...Object.keys(left.days),...Object.keys(right.days)])){
  if(!/^\d{4}-\d\d-\d\d$/.test(day)||!combine(result.days,left.days,right.days,old.days,day,day))return null;
 }
 return sources.length?{raw:JSON.stringify(result),sources}:null;
}
function describeDifference(key,local,cloud){
 const a=JSON.parse(local), b=JSON.parse(cloud);
 const fields=(x,y)=>[...new Set([...Object.keys(x),...Object.keys(y)])]
   .filter(k=>!sameData(x[k],y[k]));
 const summary=fields(a,b);
 const describe=items=>items.slice(0,6).join(', ')+(items.length>6?' …':'');
 if(key===keys.notes)return 'Planner records that differ: '+describe(summary);
 const counts=x=>Object.values(x.days||{}).reduce((n,d)=>n+(d.entries?.length||0),0)+
   ' food entries, '+(x.samples?.length||0)+' measurements and activities';
 const days=fields(a.days||{},b.days||{}).sort().reverse();
 const lines=['This device: '+counts(a),'Cloud: '+counts(b),'Different sections: '+describe(summary)];
 function compareRecords(title,left=[],right=[]){
  if(sameData(left,right))return;
  const byId=list=>new Map(list.map(r=>[r.id,r]));
  const l=byId(left),r=byId(right);
  let changes=0;
  for(const id of new Set([...l.keys(),...r.keys()])){
   const x=l.get(id),y=r.get(id);
   if(sameData(x,y))continue;
   changes++;
   const row=x||y;
   const name=title==='Measurement or activity'?
    [row.at?.slice(0,16)?.replace('T',' '),row.m?.name||row.k,row.v].join(' · '):
    x?.name||y?.name||x?.mealName||y?.mealName||id;
   const detail=!x?'cloud only':!y?'device only':fields(x,y).map(k=>{
    if(['qty','unit','g','meal','name','at'].includes(k))return k+' '+x[k]+' → '+y[k];
    if(k==='items')return 'ingredients ('+x.items.length+' / '+y.items.length+')';
    return k;
   }).join(', ');
   lines.push(title+' · '+name+' — '+detail);
  }
  if(!changes)lines.push(title+' — order differs');
 }
 compareRecords('Saved meal',a.savedMeals,b.savedMeals);
 compareRecords('Measurement or activity',a.samples,b.samples);
 for(const day of days){
  const x=a.days?.[day],y=b.days?.[day];
  if(!x||!y){lines.push(day+(x?' — device only':' — cloud only'));continue;}
  compareRecords(day+' food',x.entries,y.entries);
  compareRecords(day+' message',x.messages,y.messages);
 }
 return lines.join('\n');
}
let refreshRetry;
async function sync(manual=false){
 if(!user||busy||collision)return;
 clearTimeout(refreshRetry);
 busy=true;
 notifySync();
 try{
  const current=await versions();
  for(const [name,key] of Object.entries(keys)){
   const meta=key+'.sync';
   const base=syncBase(meta);
   let local=get(key);
   const version=current[name]||'';
   if(version===(base.version||'')&&local===base.raw)continue;
   const remote=version===(base.version||'')&&local!==null?{version,value:null}:name==='journal'&&local!==null?await pullJournal(base,version):await database(name);
   local=get(key);
   const raw=remote.value?JSON.stringify(remote.value):null;
   let changed=local!==null && local!==base.raw;
   if(changed && raw && local!==raw && remote.version!==(base.version||'')){
    const value=JSON.parse(local);
    if(sameData(value,remote.value)){
     localStorage.setItem(meta,JSON.stringify({version:remote.version,raw:local}));
     continue;
    }
    if(base.raw && sameData(value,JSON.parse(base.raw)))changed=false;
   }
   if(changed&&local!==raw){
    if(remote.version!==(base.version||'')){
     collision={key,meta,raw,version:remote.version,base};
     show('conflict');return;
    }
    show('saving');
    const version=name==='journal'?await pushJournal(base,local):await database(name,local,remote.version);
    localStorage.setItem(meta,JSON.stringify({version,raw:local}));
   }else if(raw){
    // Never replace the live journal underneath an edit. Retry from fresh
    // versions, so writes made in the meantime still go through conflict checks.
    const inUse=ready||window.calgrowJournalOpened;
    if(raw!==local && inUse && (dirty || document.hidden ||
       (manual!==true && (!window.calgrowSafeToUpdate?.() || window.calgrowInteractionBusy?.())))){
     syncStatus='pending';
     refreshRetry=setTimeout(sync,10000);
     return;
    }
    localStorage.setItem(meta,JSON.stringify({version:remote.version,raw}));
    if(raw!==local){
     original.call(localStorage,key,raw);
     
     if(inUse){location.reload();return}
    }
   }
  }
  if(!dirty)localStorage.setItem(syncKey(),new Date().toISOString());
  if(!dirty)window.afterJournalSync?.();
  show(dirty?'saving':'synced');
 }catch{show('offline')}
 finally{
  busy=false;
  notifySync();
  ready=true;
  if(dirty){dirty=false;queueMicrotask(sync)}
 }
}
function reviewConflict(summary,merge){
 return new Promise(resolve=>{
  const dialog=document.createElement('dialog');
  dialog.className='sync-review';
  dialog.setAttribute('aria-label','Review sync conflict');
  function add(tag,text){
   const element=document.createElement(tag);
   element.textContent=text;
   dialog.append(element);
   return element;
  }
  add('h2','Review sync conflict');
  add('p','Values are shown from this device → cloud. Sync is paused.');
  add('section',summary);
  if(merge)add('p','Merge will use:\n'+merge.sources.join('\n'));
  else add('p','No safe merge found. Choosing a copy replaces the other version.');
  const cancel=add('button','Cancel · keep both');
  cancel.autofocus=true;
  cancel.onclick=()=>dialog.close();
  if(merge)add('button','Merge changes').onclick=()=>dialog.close('MERGE');
  for(const [value,label,warning] of [
   ['CLOUD','Use cloud copy','Replace the data on this device with the cloud copy?'],
   ['LOCAL','Use this device','Replace the cloud copy with the data on this device?']
  ])add('button',label).onclick=()=>{if(confirm(warning))dialog.close(value)};
  dialog.onclose=()=>{dialog.remove();resolve(dialog.returnValue)};
  document.body.append(dialog);
  dialog.showModal();
 });
}
badge.onclick=async()=>{
 if(collision){
  const current=collision;
  const {key,meta,raw,version}=current;
  const local=get(key);
  if(!raw||!local)return alert('A copy is missing. Neither copy has been replaced.');
  const summary=describeDifference(key,local,raw);
  const merge=key===keys.journal?mergeJournal(current.base,local,raw):null;
  const choice=await reviewConflict(summary,merge);
  if(!choice||current!==collision)return;
  try{
   const latest=await versions();
   if(current!==collision)return;
   if(get(key)!==local||latest[key===keys.notes?'notes':'journal']!==version){
    alert('The data changed. Review the latest copies before deciding.');
    collision=null;
    return sync();
   }
   if(choice==='MERGE'&&merge){
    localStorage.setItem(key+'.conflict.'+version,JSON.stringify({local,cloud:raw}));
    original.call(localStorage,key,merge.raw);
    localStorage.setItem(meta,JSON.stringify({version,raw}));
    location.reload();return;
   }
   localStorage.setItem(key+'.conflict',choice==='CLOUD'?local:raw);
   if(choice==='CLOUD'){
    original.call(localStorage,key,raw);
    localStorage.setItem(meta,JSON.stringify({version,raw}));
    location.reload();return;
   }
   localStorage.setItem(meta,JSON.stringify({version,raw}));
   collision=null;
  }catch{alert('Could not verify or back up both copies. Sync is paused.');return}
 }
 sync()
};
let timer;
const original=Storage.prototype.setItem;
Storage.prototype.setItem=function(k,v){
 original.call(this,k,v);
 if(user&&Object.values(keys).includes(k)&&!collision){
  show('saving');clearTimeout(timer);
  if(busy){dirty=true;return}
  timer=setTimeout(()=>busy?dirty=true:sync(),350);
 }
};
login().catch(()=>showLogin('Couldn’t open your session. Please try signing in again.'));
setInterval(()=>{if(!document.hidden&&navigator.onLine)sync()},60000);
window.addEventListener('online',sync);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});



