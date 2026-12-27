// A short foreground cue. Audio is only initialized from a user gesture.
let gymAudio;
window.calgrowGymAlert = prepare => {
  try {
    if (prepare) {
      gymAudio ??= new AudioContext();
      if (gymAudio.state === 'suspended') gymAudio.resume().catch(()=>{});
      return;
    }
    navigator.vibrate?.(150);
    if (gymAudio?.state !== 'running') return;
    const signal = gymAudio.createOscillator(), gain = gymAudio.createGain();
    const now = gymAudio.currentTime;
    signal.frequency.value = 840;
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    signal.connect(gain).connect(gymAudio.destination);
    signal.start(); signal.stop(now + 0.24);
  } catch (_) { /* Browser audio and vibration are optional. */ }
};
// Check the small launch document, never the full bundle, until it changes.
(() => {
  const current = document.documentElement.dataset.release;
  let checking = false, lastCheck = 0, lastInput = 0, pending, retry, navigating = false;
  let photos = 0;
  const snap = window.snapAction;
  window.snapAction = async (...args) => {
    photos++;
    try { return await snap(...args); } finally { photos--; }
  };
  for (const event of ['pointerdown', 'keydown', 'input', 'wheel']) {
    window.addEventListener(event, () => { lastInput = Date.now(); }, {passive:true,capture:true});
  }
  window.calgrowInteractionBusy = () => photos > 0 || Date.now() - lastInput < 4000 ||
    !!document.activeElement?.matches('input,textarea,[contenteditable=true]');
  if (!current || current === 'local') return;
  function apply() {
    clearTimeout(retry);
    if (!pending || navigating || document.hidden || !navigator.onLine) return;
    if (Date.now() - lastInput < 8000 || photos || window.recoveryBusy || busy || dirty || collision ||
        (user && syncStatus !== 'synced') || !window.calgrowSafeToUpdate?.() ||
        document.activeElement?.matches('input,textarea,[contenteditable=true]')) {
      retry = setTimeout(apply, 5000);
      return;
    }
    const url = new URL('./', document.baseURI);
    url.searchParams.set('v', pending);
    navigating = true;
    location.replace(url.href);
  }
  async function check() {
    if (checking || navigating || document.hidden || !navigator.onLine) return;
    if (Date.now() - lastCheck < 30000) return apply();
    checking = true;
    lastCheck = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch('./?check=' + lastCheck, {
        cache:'no-store', signal:controller.signal, credentials:'omit'
      });
      if (!response.ok) return;
      const next = (await response.text()).match(/data-release="([a-f0-9]{16})"/)?.[1];
      if (!next || next === current) { pending = null; return; }
      pending = next;
      apply();
    } catch {
      // Keep the existing app running if the network drops.
    } finally {
      checking = false;
      clearTimeout(timeout);
    }
  }
  document.addEventListener('visibilitychange', check);
  window.addEventListener('online', check);
  window.addEventListener('pageshow', check);
  setInterval(check, 600000);
  check();
})();
