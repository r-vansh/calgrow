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
 sync();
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
async function sync(){
 if(!user||busy||collision)return;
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
   const changed=local!==null && local!==base.raw;
   if(changed&&local!==raw){
    if(remote.version!==(base.version||'')){
     collision={key,meta,raw,version:remote.version};
     show('conflict');return;
    }
    show('saving');
    const version=name==='journal'?await pushJournal(base,local):await database(name,local,remote.version);
    localStorage.setItem(meta,JSON.stringify({version,raw:local}));
   }else if(raw){
    localStorage.setItem(meta,JSON.stringify({version:remote.version,raw}));
    if(raw!==local){
     localStorage.setItem(key,raw);
     
     if(ready)location.reload();
    }
   }
  }
  if(!dirty)localStorage.setItem(syncKey(),new Date().toISOString());
  show(dirty?'saving':'synced');
 }catch{show('offline')}
 finally{
  busy=false;
  notifySync();
  if(!ready){ready=true;window.startApp()}
  if(dirty){dirty=false;queueMicrotask(sync)}
 }
}
badge.onclick=()=>{
 if(collision){
  const {key,meta,raw,version}=collision;
  const choice=prompt('Both devices edited '+key+'. Type CLOUD to load the other device or LOCAL to replace its copy. Cancel to leave both unchanged.');
  if(!['CLOUD','LOCAL'].includes(choice))return;
  localStorage.setItem(key+'.conflict',choice==='CLOUD'?get(key):raw);
  localStorage.setItem(meta,JSON.stringify({version,raw}));
  if(choice==='CLOUD'){localStorage.setItem(key,raw);location.reload();return}
  collision=null;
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



