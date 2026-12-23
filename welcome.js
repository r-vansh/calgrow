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
 if(params.has('error')||params.has('code')||location.hash.includes('error='))message='Sign-in wasn’t completed. Try again or continue on this device.';
 errorBox.textContent=message;
 if(get('calgrow-owner')==='guest')main.querySelector('.hint').textContent='Your local entries stay separate. To move them, export a backup in Planner → Data, then restore it after signing in.';
 guest.onclick=()=>{localStorage.setItem('calgrow-guest','yes');location.replace('./')};
 google.onclick=async()=>{
  google.disabled=guest.disabled=true;
  const label=google.querySelector('span');
  label.textContent='Opening Google…';
  errorBox.textContent='';
  try{
   const response=await fetch(config.url+'/auth/v1/settings',{headers:{apikey:config.key},signal:AbortSignal.timeout(10000)});
   if(!response.ok||!(await response.json()).external?.google)throw Error();
   const result=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:new URL('./',location.href).href}});
   if(result.error)throw result.error;
  }catch{
   errorBox.textContent='Couldn’t connect to Google. Check your connection and try again.';
   google.disabled=guest.disabled=false;
   label.textContent='Continue with Google';
  }
 };
}
