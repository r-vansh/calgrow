function snapWorker(data, transfers = []) {
  return new Promise((resolve,reject) => {
    const worker = new Worker('snap-worker.js?v=cda3f969ef761d22',{type:'module'});
    const stop = () => {clearTimeout(timeout);worker.terminate();};
    const fail = () => {stop();reject(Error('Photo conversion failed'));};
    const timeout = setTimeout(fail,90000);
    worker.onerror = fail;
    worker.onmessage = ({data}) => {
      if (!data) return fail();
      stop();
      resolve(data);
    };
    worker.postMessage(data,transfers);
  });
}

function snapBase64(blob) {
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.readAsDataURL(blob);
  });
}

// Older WebKit may only decode the original on the main thread.
async function snapPreview(file) {
  const heic = /\.(heic|heif)$/i.test(file.name) || /heic|heif/i.test(file.type);
  let image;
  try {
    image = await snapWorker({file,heic});
    if (image instanceof Blob) return image;
  } catch {
    const url = URL.createObjectURL(file);
    try {
      image = new Image();
      image.src = url;
      await image.decode();
    } finally { URL.revokeObjectURL(url); }
  }
  const canvas = document.createElement('canvas');
  const scale = Math.min(1,1600/Math.max(image.width,image.height));
  canvas.width = Math.max(1,Math.round(image.width*scale));
  canvas.height = Math.max(1,Math.round(image.height*scale));
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#fff';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  image.close?.();
  const pixels = ctx.getImageData(0,0,canvas.width,canvas.height);
  return snapWorker({pixels},[pixels.data.buffer]);
}

function pickSnap(camera) {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = camera ? 'image/*' : 'image/*,.heic,.heif';
    if (camera) input.capture = 'user';
    input.oncancel = () => resolve('');
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return resolve('');
      try {resolve(await snapBase64(await snapPreview(file)));}
      catch (err) {reject(err);}
    };
    input.click();
  });
}

const snapRevisions = new Map();
async function removeSnapFiles(revisions) {
  const queueKey = 'calgrow-snap-cleanup-' + user;
  const pending = new Set(revisions);
  try {
    for (const id of JSON.parse(localStorage.getItem(queueKey) || '[]')) pending.add(id);
    if (pending.size) localStorage.setItem(queueKey,JSON.stringify([...pending]));
  } catch {}
  if (!pending.size) return;
  const paths = [...pending].map(id => user + '/' + id + '.webp');
  const {error} = await client.storage.from('calgrow-snaps').remove(paths);
  if (error) throw error;
  try {localStorage.removeItem(queueKey);} catch {}
}

async function syncedSnap(op, key, encoded) {
  if (op === 'mode') return 'Private · Synced with your CalGrow account';
  const table = () => client.from('calgrow_snaps');
  if (op === 'list') {
    await removeSnapFiles([]).catch(() => {});
    const days = [];
    for (;;) {
      const {data, error} = await table().select('day,slot').eq('owner_id', user)
        .order('day').order('slot').range(days.length, days.length + 499);
      if (error) throw error;
      days.push(...data.map(row => row.slot === 1 ? row.day : row.day + '-' + row.slot));
      if (data.length < 500) return JSON.stringify(days);
    }
  }
  const day = key.slice(0,10), slot = Number(key.slice(11) || 1);
  const target = q => q.eq('owner_id', user).eq('day', day).eq('slot',slot);
  const bucket = client.storage.from('calgrow-snaps');
  const path = revision => user + '/' + revision + '.webp';
  if (op === 'get' || op === 'export') {
    const {data,error} = await target(table().select('jpeg,revision')).single();
    if (error) throw error;
    let result = data.jpeg;
    if (!result) {
      const file = await bucket.download(path(data.revision));
      if (file.error) throw file.error;
      result = await snapBase64(file.data);
    }
    if (op === 'get') snapRevisions.set(key, {revision:data.revision,legacy:!!data.jpeg});
    return result;
  }
  const old = snapRevisions.get(key);
  if (op !== 'add' && !old) throw Error('Refresh photo');
  const revision = crypto.randomUUID();
  if (op !== 'delete') {
    const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
    const {error} = await bucket.upload(path(revision),new Blob([bytes],{type:'image/webp'}),
      {contentType:'image/webp',cacheControl:'0',upsert:false});
    if (error) throw error;
  }
  const query = op === 'add' ? table().insert({owner_id:user,day,slot,revision}) :
    target(op === 'delete' ? table().delete() :
      table().update({jpeg:null,revision})).eq('revision',old.revision);
  const {error,status} = await query.select('revision').single();
  if (error) {
    // A lost response may mean the write committed. Never delete an uncertain upload.
    if (op !== 'delete' && status >= 400 && status < 500) await removeSnapFiles([revision]);
    throw error;
  }
  if (op === 'delete') snapRevisions.delete(key);
  else snapRevisions.set(key,{revision,legacy:false});
  // Replaced and deleted revisions remain private until the recovery bin expires.
  return '';
}

window.snapAction = async (op, day, data) => {
  if (op === 'camera' || op === 'gallery') return pickSnap(op === 'camera');
  if (op === 'usage') {
    if (!user) return 'guest';
    const {data,error} = await client.rpc('snap_storage_usage');
    if (error) throw error;
    return JSON.stringify(data);
  }
  if (op === 'download') {
    const webp = data.startsWith('UklGR');
    const link = document.createElement('a');
    link.download = 'CalGrow-Snap-' + day + (webp ? '.webp' : '.jpg');
    link.href = (webp ? 'data:image/webp;base64,' : 'data:image/jpeg;base64,') + data;
    link.click();
    return '';
  }
  if (user) return syncedSnap(op, day, data);
  if (op === 'mode') return 'Guest · This browser only. Download photos before clearing site data.';
  const owner = user || 'guest';
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('calgrow-snap-' + owner, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('photos');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('photos', ['get','list'].includes(op) ? 'readonly' : 'readwrite');
      db.close();
      const photos = tx.objectStore('photos');
      tx.onabort = () => reject(tx.error);
      const query = ({
        list: () => photos.getAllKeys(),
        get: () => photos.get(day),
        add: () => photos.add(data, day),
        replace: () => photos.put(data, day),
        delete: () => photos.delete(day)
      })[op]();
      tx.oncomplete = () => {
        if (op === 'get' && !query.result) return reject(Error('Photo no longer available'));
        resolve(op === 'list' ? JSON.stringify(query.result) : query.result || '');
      };
    };
  });
};
