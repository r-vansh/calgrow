// Small changes travel as changed day records, food photos, settings or list slices.
// Full v2 journals remain the fallback for restore, first login and older app versions.
function journalDiff(before,after) {
 const changes=[];
 const same=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b);
 function compare(a,b,path) {
   if (Array.isArray(a)&&Array.isArray(b)) {
     let start=0,tail=0;
     while(start<Math.min(a.length,b.length)&&same(a[start],b[start]))start++;
     if(start===a.length&&start===b.length)return;
     while(tail<Math.min(a.length,b.length)-start&&same(a[a.length-1-tail],b[b.length-1-tail]))tail++;
     changes.push([path,'splice',start,a.length-tail,b.slice(start,b.length-tail)]);
   } else if(path.length<3&&a&&b&&typeof a==='object'&&typeof b==='object'&&!Array.isArray(a)&&!Array.isArray(b)) {
     for(const k of Object.keys(a))if(!Object.hasOwn(b,k))changes.push([[...path,k],'remove']);
     for(const k of Object.keys(b)){
       if(!Object.hasOwn(a,k))changes.push([[...path,k],'set',b[k]]);
       else compare(a[k],b[k],[...path,k]);
     }
   } else if(!same(a,b))changes.push([path,'set',b]);
 }
 compare(before,after,[]);
 return changes;
}
async function pullJournal(base,current) {
 if(base.raw&&base.version&&current){
   const {data}=await client.from('journal_delta').select('changes').eq('owner_id',user)
     .eq('version',current).eq('previous',base.version).maybeSingle();
   if(Array.isArray(data?.changes)){
     const value=JSON.parse(base.raw);
     for(const [path,op,a,b,list] of data.changes){
       if(!path.length||path.some(k=>typeof k!=='string'||['__proto__','prototype','constructor'].includes(k)))return database('journal');
       let parent=value;
       for(const key of path.slice(0,-1)){
         if(!Object.hasOwn(parent,key))return database('journal');
         parent=parent[key];
       }
       const key=path[path.length-1];
       if(op==='set')parent[key]=a;
       else if(op==='remove')delete parent[key];
       else if(op==='splice'&&Object.hasOwn(parent,key)&&Array.isArray(parent[key])){
         parent[key]=parent[key].slice(0,a).concat(list,parent[key].slice(b));
       }else return database('journal');
     }
     return {version:current,value};
   }
 }
 return database('journal');
}
// Use this same versioned script in a short-lived worker. No credentials,
// network calls or storage access are needed to compare the two snapshots.
function compareSnapshots(before, after) {
 const changes=journalDiff(JSON.parse(before),JSON.parse(after));
 if(!changes.length)return [];
 return JSON.stringify(changes).length<Math.min(100000,after.length*.7)?changes:null;
}
const deltaScript=typeof document==='undefined'?null:document.currentScript?.src;
if(typeof document==='undefined'){
 self.onmessage=({data})=>self.postMessage(compareSnapshots(data.before,data.after));
}
async function journalChanges(before,after){
 if(!deltaScript||after.length+before.length<196608||typeof Worker==='undefined'){
  return compareSnapshots(before,after);
 }
 let worker,timeout;
 try{
  worker=new Worker(deltaScript);
  return await new Promise((resolve,reject)=>{
   timeout=setTimeout(reject,8000);
   worker.onmessage=event=>resolve(event.data);
   worker.onerror=worker.onmessageerror=reject;
   worker.postMessage({before,after});
  });
 }catch{
  return compareSnapshots(before,after);
 }finally{
  clearTimeout(timeout);
  worker?.terminate();
 }
}
async function pushJournal(base,raw) {
 const next=crypto.randomUUID();
 let snapshot=raw,changes=[];
 if(base.version&&base.raw){
   const diff=await journalChanges(base.raw,raw);
   if(diff!==null){
     if(!diff.length)return base.version;
     snapshot=null;
     changes=diff;
   }
 }
 const {data,error}=await client.rpc('store_journal',{expected:base.version||null,next_version:next,changes,snapshot});
 if(!error&&data===next)return next;
 // An older backend may lack this RPC. Keep the same optimistic version check.
 if(error?.code==='PGRST202')return database('journal',raw,base.version);
 throw error||Error('Unexpected journal version');
}
