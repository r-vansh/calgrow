const badge=document.createElement('button');
badge.style.cssText='position:fixed;top:max(2px,env(safe-area-inset-top));right:8px;z-index:999999;border:none;border-radius:14px;background:#ecf6e5;color:#204b25;padding:5px 10px;font:540 11px Geist,system-ui;box-shadow:0 1px 4px #193c1514';
document.body.append(badge);
const show=t=>{if(badge.textContent!==t)badge.textContent=t};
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
 try{
  const current=await versions();
  for(const [name,key] of Object.entries(keys)){
   const meta=key+'.sync';
   const base=syncBase(meta);
   let local=get(key);
   const version=current[name]||'';
   if(version===(base.version||'')&&local===base.raw)continue;
   const remote=version===(base.version||'')&&local!==null?{version,value:null}:await database(name);
   local=get(key);
   const raw=remote.value?JSON.stringify(remote.value):null;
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
     
     if(ready)location.reload();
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
login().catch(()=>showLogin('Couldn’t open your session. Please try signing in again.'));
setInterval(()=>{if(!document.hidden)sync()},12000);
document.addEventListener('visibilitychange',sync);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});



