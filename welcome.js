function showLogin(message=''){
 badge.remove();
 document.body.style.margin='0';
 const main=document.createElement('main');
 main.className='gate';
 main.innerHTML=`<section aria-labelledby="name">
 <div class="art" aria-hidden="true">
 <span><svg viewBox="0 0 48 48"><path fill="white" d="M24 42C20 39 3 28 3 16C3 4 17 1 24 11C31 1 45 4 45 16C45 28 28 39 24 42Z"/><path d="M8 23h9l4-9 6 16 4-7h9" fill="none" stroke="#ff9177" stroke-width="3" stroke-linejoin="round"/></svg></span>
 <span><img src="assets/assets/food/avocado.webp" alt=""></span>
 <span><svg viewBox="0 0 48 48" fill="none" stroke="white" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="30" cy="7" r="4" fill="white" stroke="none"/><path d="m11 19 8-6 9 3 5 7 8-2M27 16l-7 12 11 4-1 11M19 30l-5 7-10-2"/></svg></span>
 </div>
 <h1 id="name">CalGrow</h1>
 <p class="intro">Your food, mood and movement,<br>all in one place.</p>
 <div class="choices">
 <button id="google"><svg aria-hidden="true" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.92 3.27-4.75 3.27-8.09Z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.23 1.05-3.71 1.05a6.6 6.6 0 0 1-6.19-4.57H2.12v2.84A11 11 0 0 0 12 23Z"/><path fill="#FBBC05" d="M5.81 14.06a6.6 6.6 0 0 1 0-4.12V7.1H2.12a11 11 0 0 0 0 9.8Z"/><path fill="#EA4335" d="M12 5.37c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.57 10.57 0 0 0 12 1a11 11 0 0 0-9.88 6.1l3.69 2.84A6.6 6.6 0 0 1 12 5.37Z"/></svg><span aria-live="polite">Continue with Google</span></button>
 <button id="guest">Use this device only</button></div>
 <p class="hint">Sign in to sync across devices. Otherwise, your entries stay in this browser.</p>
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
