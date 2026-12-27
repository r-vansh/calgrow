function showLogin(message=''){
 badge.remove();
 document.body.style.margin='0';
 const main=document.createElement('main');
 main.className='gate';
 main.innerHTML=`<section aria-labelledby="name">
 <h1 id="name"><img src="assets/assets/brand/wordmark.svg" alt="CalGrow"></h1>
 <p class="intro">Your daily journal</p>
 <div class="topics" aria-hidden="true">
 <span><svg viewBox="0 0 24 24"><path d="M5 3v5q0 4 3 4t3-4V3M8 3v18M19 21V3q-5 2-5 10h5"/></svg>Food</span>
 <span><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8 14q4 5 8 0M9 9v1m6-1v1"/></svg>Mood</span>
 <span><svg viewBox="0 0 24 24"><path d="M2 12h5l3-8 4 16 3-8h5"/></svg>Move</span>
 </div>
 <div class="choices">
 <button id="google"><svg aria-hidden="true" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.92 3.27-4.75 3.27-8.09Z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.23 1.05-3.71 1.05a6.6 6.6 0 0 1-6.19-4.57H2.12v2.84A11 11 0 0 0 12 23Z"/><path fill="#FBBC05" d="M5.81 14.06a6.6 6.6 0 0 1 0-4.12V7.1H2.12a11 11 0 0 0 0 9.8Z"/><path fill="#EA4335" d="M12 5.37c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.57 10.57 0 0 0 12 1a11 11 0 0 0-9.88 6.1l3.69 2.84A6.6 6.6 0 0 1 12 5.37Z"/></svg><span aria-live="polite">Continue with Google</span></button>
 <button id="guest">Use this device only</button></div>
 <p class="hint">Sign in to sync your journal. Device-only entries stay in this browser.</p>
 <p class="notice"></p><p role="alert"></p></section>`;
 document.body.replaceChildren(main);
 const google=main.querySelector('#google'),guest=main.querySelector('#guest'),errorBox=main.querySelector('[role=alert]');
 const params=new URLSearchParams(location.search);
 const root=new URL('./',location.href).href;
 const pending='calgrow-sign-in-start';
 const returned=params.has('error')||params.has('code')||location.hash.includes('error=');
 if(returned){
   message='Sign-in didn’t finish. Open CalGrow in Chrome and sign in there, then return to the app.';
   history.replaceState(null,'',root);
 }
 // Android may finish OAuth in a Chrome tab while the installed window sleeps.
 // Only a persisted Supabase session can restart the normal account checks.
 let restarting=false;
 function resume(){
   if(restarting||document.hidden||!main.isConnected||!client||user)return;
   client.auth.getSession().then(({data})=>{
     if(!data.session||restarting||!main.isConnected||user)return;
     restarting=true;
     location.replace(root);
   }).catch(()=>{errorBox.textContent='Couldn’t read the saved session. Allow site storage in Chrome and retry.'});
 }
 if(client&&(!message||returned)){
   client.auth.onAuthStateChange((event,s)=>{
     if(s&&event==='SIGNED_IN')setTimeout(resume,0);
   });
   document.addEventListener('visibilitychange',resume);
   window.addEventListener('focus',resume);
   window.addEventListener('storage',e=>{if(e.key==='calgrow-auth'&&e.newValue)resume()});
   resume();
 }
 if(!message && Date.now()-Number(get(pending))<600000)
   message='Waiting for Google. If you’re back here, finish sign-in in Chrome.';
 const browser=document.createElement('a');
 browser.href=root;
 browser.target='_blank';
 browser.rel='noopener';
 browser.textContent='Open CalGrow in browser';
 browser.style.cssText='display:block;padding:12px;color:inherit;text-align:center';
 if(matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches)
   main.querySelector('.choices').after(browser);
 if(!user)window.calgrowSafeToUpdate=()=>!google.disabled&&!returned;
 errorBox.textContent=message;
 if(get('calgrow-owner')==='guest')main.querySelector('.hint').textContent='Your local entries stay separate. To move them, export a backup in Planner → Data, then restore it after signing in.';
 guest.onclick=()=>{localStorage.setItem('calgrow-guest','yes');location.replace('./')};
 google.onclick=async()=>{
  google.disabled=guest.disabled=true;
  const label=google.querySelector('span');
  label.textContent='Opening Google…';
  errorBox.textContent='';
  try{
   localStorage.setItem(pending,String(Date.now()));
   const result=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:root}});
   if(result.error)throw result.error;
   setTimeout(()=>{
     if(!main.isConnected)return;
     resume();
     google.disabled=guest.disabled=false;
     label.textContent='Continue with Google';
     errorBox.textContent='If Google didn’t open, sign in from Chrome and return here.';
   },8000);
  }catch(error){
   errorBox.textContent=['SecurityError','QuotaExceededError'].includes(error?.name)
     ? 'Chrome couldn’t save the sign-in request. Check site storage permissions and available space.'
     : 'Couldn’t start Google sign-in. Try opening CalGrow in Chrome.';
   google.disabled=guest.disabled=false;
   label.textContent='Continue with Google';
  }
 };
}
