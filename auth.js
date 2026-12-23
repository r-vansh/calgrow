const client=window.config?createClient(config.url,config.key,{auth:{flowType:'pkce',storageKey:'calgrow-auth'}}):null;
let user;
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
 const bar=document.createElement('div');
 bar.style.cssText='padding:8px;display:flex;align-items:center;gap:10px;justify-content:space-between;background:#e7efdf;color:#143d32;border-radius:12px;font:14px system-ui';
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
  if(!client){show('On this device only');window.startApp();return}
  if(localStorage.getItem('calgrow-guest')==='yes'){
   switchCache('guest');show('Local only · Sign in');
   badge.onclick=()=>{localStorage.removeItem('calgrow-guest');location.assign('./')};
   window.startApp();return;
  }
  badge.remove();
  document.body.replaceChildren(bar);
  bar.style.cssText+=';margin:20vh auto;max-width:360px;display:block;padding:24px;font:16px system-ui;';
  bar.innerHTML='<h1>CalGrow</h1><p>Sign in to open your private daily log.</p><button style="padding:12px">Continue with Google</button><button id="guest" style="padding:12px;margin-top:12px">Use this device only</button><p role="alert"></p>';
  document.getElementById('guest').onclick=()=>{localStorage.setItem('calgrow-guest','yes');location.reload()};
  if(get('calgrow-owner')==='guest')bar.lastElementChild.textContent='Local entries stay separate. Export a JSON backup in device mode to restore after sign-in.';
  bar.querySelector('button').onclick=async()=>{
   const settings=await fetch(config.url+'/auth/v1/settings',{headers:{apikey:config.key}}).then(r=>r.json()).catch(()=>null);
   if(!settings?.external?.google){bar.lastElementChild.textContent='Google sign-in is not enabled yet. Use device mode to log and export entries.';return}
   const {error}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:new URL('./',location.href).href}});
   if(error)bar.lastElementChild.textContent=error.message;
  };
  return;
 }
 user=session.user.id;
 switchCache(user);
 client.auth.onAuthStateChange((event,s)=>{if(!s||s.user.id!==user)location.reload()});
 if(location.search.includes('code='))history.replaceState(null,'',location.pathname);
 if(document.querySelector('header')){
  document.body.prepend(bar);
  bar.textContent=session.user.email;
  const out=document.createElement('button');out.textContent='Sign out';bar.append(out);
  out.onclick=async()=>{
   if(busy||collision||!badge.textContent.startsWith('Synced'))return alert('Wait for sync or resolve your conflict first.');
   for(const k of Object.values(keys))for(const suffix of ['','.sync','.conflict'])localStorage.removeItem(k+suffix);
   await client.auth.signOut({scope:'local'});
  };
 }
 show('Connecting…');sync();
}

