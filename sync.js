const badge=document.createElement('button');
badge.style.cssText='position:fixed;bottom:max(5px,env(safe-area-inset-bottom));right:8px;z-index:999999;border:none;border-radius:14px;background:#163e36;color:white;padding:5px 10px;font:12px system-ui';
document.body.append(badge);
const show=t=>badge.textContent=t;
const keys={notes:'vr-fieldnotes-1',journal:'morsel_journal.json'};
let busy=false,ready=false,dirty=false,collision=null;
const get=k=>localStorage.getItem(k);
async function sync(){
 if(!user||busy||collision)return;
 busy=true;
 try{
  for(const [name,key] of Object.entries(keys)){
   const meta=key+'.sync',remote=await database(name);
   const base=JSON.parse(get(meta)||'{}');
   const local=get(key),raw=remote.value?JSON.stringify(remote.value):null;
   const changed=local!==null && local!==base.raw;
   if(changed&&local!==raw){
    if(remote.version!==(base.version||'')){
     collision={key,meta,raw,version:remote.version};
     show('Sync conflict · tap to review');return;
    }
    show('Saving…');
    const version=await database(name,local,remote.version);
    localStorage.setItem(meta,JSON.stringify({version,raw:local}));
   }else if(raw){
    localStorage.setItem(meta,JSON.stringify({version:remote.version,raw}));
    if(raw!==local){
     localStorage.setItem(key,raw);
     if(ready&&name==='notes'&&window.refreshNotes)window.refreshNotes();
     if(ready&&name==='journal'&&!window.refreshNotes)location.reload();
    }
   }
  }
  show('Synced ✓');
 }catch{show('Sync unavailable · retry')}
 finally{
  busy=false;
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
  show('Saving…');clearTimeout(timer);
  timer=setTimeout(()=>busy?dirty=true:sync(),350);
 }
};
login().catch(()=>show('Sign-in failed · reload'));
setInterval(()=>{if(!document.hidden)sync()},12000);
document.addEventListener('visibilitychange',sync);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});

