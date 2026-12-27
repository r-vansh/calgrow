const cats=['Rent with meals','Extra food & lunch','Travel','Phone & utilities','Health & therapy','Gym or sport','Care & clothes','Social','Subscriptions','Parents','Contingency','Loan payment'];
window.calgrowAccount='Device only';
window.calgrowAction=command=>{
 if(['history','archive','importSnaps'].includes(command))return openRecovery(command);
 if(command==='account'){
  if(user)return window.signOutCalGrow();
  localStorage.removeItem('calgrow-guest');location.replace('./');return;
 }
 if(command!=='restore')return exportData(JSON.parse(get(keys.notes)||'{}'),cats,command);
 const input=document.createElement('input');
 input.type='file';input.accept='.json';
 input.onchange=async()=>{
  if(!input.files.length)return;
  try{
   const obj=JSON.parse(await input.files[0].text());
   if(obj.version!==1||!obj.db||Array.isArray(obj.db)||typeof obj.db!=='object'||
     !Object.keys(obj.db).every(k=>/^(move|\d{4}-\d\d(-\d\d)?)$/.test(k)&&obj.db[k]&&typeof obj.db[k]==='object'&&!Array.isArray(obj.db[k])))throw Error();
   if(obj.journal&&(obj.journal.v!==2||!obj.journal.days||!Array.isArray(obj.journal.samples)))throw Error();
   if(user&&!cleanAccount())return alert('Finish syncing before restoring a backup.');
   if(!confirm('Replace planner entries'+(obj.journal?' and the journal':'')+' with this backup? Signed-in changes will sync to other devices.'))return;
   const previous=[get(keys.notes),get(keys.journal)];
   try{
    if(obj.journal)localStorage.setItem(keys.journal,JSON.stringify(obj.journal));
    localStorage.setItem(keys.notes,JSON.stringify(obj.db));
   }catch(error){
    [keys.notes,keys.journal].forEach((k,i)=>previous[i]===null?localStorage.removeItem(k):localStorage.setItem(k,previous[i]));throw error;
   }
   location.reload();
  }catch{alert('Could not restore. Check the backup and available storage.')}
 };
 input.click();
};
