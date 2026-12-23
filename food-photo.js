window.chooseFoodPhoto=()=>new Promise((resolve,reject)=>{
 const input=document.createElement('input');
 input.type='file';input.accept='image/jpeg,image/png,image/webp';
 input.oncancel=()=>resolve('');
 input.onchange=async()=>{
  const file=input.files[0];
  if(!file)return resolve('');
  const url=URL.createObjectURL(file);
  try{
   const img=new Image();
   img.src=url;
   await img.decode();
   const canvas=document.createElement('canvas');
   const size=Math.min(img.naturalWidth,img.naturalHeight);
   canvas.width=canvas.height=Math.min(size,320);
   const ctx=canvas.getContext('2d');
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.drawImage(img,(img.naturalWidth-size)/2,(img.naturalHeight-size)/2,size,size,0,0,canvas.width,canvas.height);
   resolve(canvas.toDataURL('image/jpeg',0.75).split(',')[1]);
  }catch(e){reject(e)}finally{URL.revokeObjectURL(url)}
 };
 input.click();
});
