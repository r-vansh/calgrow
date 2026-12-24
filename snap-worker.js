// A short-lived worker keeps codec memory out of the Flutter page.
async function encode(pixels) {
  const [{default:factory},{defaultOptions}] = await Promise.all([
    import('./snap-codecs/webp_enc.js'), import('./snap-codecs/meta.js')
  ]);
  const module = await factory();
  let bytes;
  for (const quality of [90,84,79]) {
    bytes = module.encode(pixels.data,pixels.width,pixels.height,{...defaultOptions,quality,method:3});
    if (!bytes) throw Error('WebP conversion failed');
    if (bytes.byteLength <= 250000) break;
  }
  return new Blob([bytes],{type:'image/webp'});
}

self.onmessage = async ({data}) => {
  try {
    if (data.pixels) return postMessage(await encode(data.pixels));
    let bitmap;
    try {
      bitmap = await createImageBitmap(data.file);
    } catch {
      if (!data.heic) throw Error('Native decoder unavailable');
      const {heicTo} = await import('./snap-codecs/heic.js');
      bitmap = await heicTo({blob:data.file,type:'bitmap'});
    }
    if (typeof OffscreenCanvas === 'undefined') return postMessage(bitmap,[bitmap]);
    const ratio = Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
    const canvas = new OffscreenCanvas(Math.max(1,Math.round(bitmap.width*ratio)),Math.max(1,Math.round(bitmap.height*ratio)));
    const ctx = canvas.getContext('2d',{alpha:false});
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = 'white';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    bitmap.close();
    for (const quality of [.90,.84,.79]) {
      const blob = await canvas.convertToBlob({type:'image/webp',quality});
      if (blob.type !== 'image/webp') break;
      if (blob.size <= 250000 || quality === .79) return postMessage(blob);
    }
    postMessage(await encode(ctx.getImageData(0,0,canvas.width,canvas.height)));
  } catch { postMessage(null); }
};
