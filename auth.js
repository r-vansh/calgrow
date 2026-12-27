const client=window.config?createClient(config.url,config.key,{auth:{flowType:'pkce',storageKey:'calgrow-auth'}}):null;
let user;
async function versions(){
 const {data,error}=await client.from('calgrow_logs').select('kind,version').eq('owner_id',user);
 if(error)throw error;
 return Object.fromEntries(data.map(row=>[row.kind,row.version]));
}
async function database(name,value,version){
 const table=client.from('calgrow_logs');
 const filter=q=>q.eq('owner_id',user).eq('kind',name);
 if(value===undefined){
  const {data,error}=await filter(table.select('version,payload')).maybeSingle();
  if(error)throw error;
  return {version:data?.version||'',value:data?JSON.parse(data.payload):null};
 }
 const next=crypto.randomUUID();
 const fields={version:next,payload:value};
 const query=version?filter(table.update(fields)).eq('version',version):table.insert({...fields,owner_id:user,kind:name});
 const {error}=await query.select('version').single();
 if(error)throw error;
 return next;
}
async function login(){
 const session=client?(await client.auth.getSession()).data.session:null;
 function switchCache(owner){
  const previous=get('calgrow-owner');
  if(previous===owner)return;
  for(const k of Object.values(keys))for(const suffix of ['','.sync','.conflict']){
   const field=k+suffix;
   if(previous==='guest'&&get(field)!==null)localStorage.setItem('guest:'+field,get(field));
   localStorage.removeItem(field);
   if(owner==='guest'&&get('guest:'+field)!==null)localStorage.setItem(field,get('guest:'+field));
  }
  localStorage.setItem('calgrow-owner',owner);
 }
 if(!session){
  if(!client){window.startApp();return}
  if(localStorage.getItem('calgrow-guest')==='yes'){
   switchCache('guest');
   window.startApp();return;
  }
  showLogin();
  return;
 }
 user=session.user.id;
 localStorage.removeItem('calgrow-sign-in-start');
 switchCache(user);
 client.auth.onAuthStateChange((event,s)=>{if(!s||s.user.id!==user)location.reload()});
 if(location.search.includes('code='))history.replaceState(null,'',location.pathname);
 window.calgrowAccount=session.user.email;
 window.signOutCalGrow=async()=>{   if(busy||collision||syncStatus!=='synced')return alert('Wait for sync or resolve your conflict first.');
   for(const k of Object.values(keys))for(const suffix of ['','.sync','.conflict'])localStorage.removeItem(k+suffix);
   await client.auth.signOut({scope:'local'});
  };
 // A returning account can read its local copy while versions are checked.
 // switchCache has already removed any other user's data. First login and
 // unsynced imports still wait for the initial download/conflict check.
 const cached=get(keys.journal)!==null && get(keys.journal+'.sync')!==null && get(syncKey());
 const initial=sync();
 if(!cached)window.calgrowInitialSync=initial;
 window.startApp();
}



