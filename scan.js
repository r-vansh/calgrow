window.calScan=async label=>{
 const file=await new Promise(resolve=>{
   const el=document.createElement('input');el.type='file';el.accept='image/*';
   el.onchange=()=>resolve(el.files[0]);el.oncancel=()=>resolve(null);el.click();
 });
 if(!file)return '';
 const bitmap=await createImageBitmap(file);
 const scale=Math.min(1,(label?1800:1280)/Math.max(bitmap.width,bitmap.height));
 const canvas=document.createElement('canvas');
 canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
 canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
 if(!label&&window.BarcodeDetector){
   try{
     const hits=await new BarcodeDetector().detect(canvas);
     const hit=hits.find(x=>/^(ean_8|ean_13|upc_a|itf)$/.test(x.format));
     if(hit)return hit.rawValue;
   }catch{}
 }
 const image=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.94));
 canvas.width=canvas.height=0;
 return new Promise((resolve,reject)=>{
   const frame=document.createElement('iframe');
   frame.hidden=true;frame.setAttribute('sandbox','allow-scripts');
   let preview='',guess='';
   const finish=(text,error)=>{
     clearTimeout(timer);removeEventListener('message',receive);frame.remove();
     if(!label&&!text&&guess)text='digits:'+guess;
     if(!label&&(!text||text.startsWith('digits:'))){
       resolve(JSON.stringify({digits:text?.slice(7)||'',preview,error}));return;
     }
     if(text)resolve(text);else reject(Error('No match'));
   };
   const receive=e=>{
     if(e.source!==frame.contentWindow)return;
     if(e.data?.preview){preview=e.data.preview.split(',')[1];guess=e.data.guess;return}
     finish(e.data?.text,e.data?.error);
   };
   const timer=setTimeout(()=>finish(null,'timeout'),label?60000:25000);
   addEventListener('message',receive);
   frame.onload=()=>frame.contentWindow.postMessage({image,label},'*');
   frame.src='scan.html?v=3';document.body.append(frame);
 });
};
window.calProduct=async code=>{
 const key='calgrow:off:'+code;
 try{const hit=JSON.parse(localStorage.getItem(key));if(hit&&Date.now()-hit.at<604800000)return hit.data}catch{}
 const url='https://world.openfoodfacts.org/api/v2/product/'+code+'.json?fields=product_name,brands,nutriments,nutrition_data_per';
 const res=await fetch(url+'&app_name=CalGrow',{signal:AbortSignal.timeout(12000)});
 if(res.status===404)return '{}';
 if(!res.ok)throw Error('Offline');
 const p=(await res.json()).product;
 if(!p)return '{}';
 const n=p.nutriments||{}, out={name:[p.brands,p.product_name].filter(Boolean).join(' '),source:'Open Food Facts',grams:'100'};
 for(const [field,k] of Object.entries({kcal:'energy-kcal',protein:'proteins',carbs:'carbohydrates',fat:'fat',Fibre:'fiber',Sugar:'sugars','Added sugar':'added-sugars','Saturated fat':'saturated-fat',Sodium:'sodium',Cholesterol:'cholesterol',Calcium:'calcium',Iron:'iron',Magnesium:'magnesium',Potassium:'potassium',Zinc:'zinc','Vitamin B12':'vitamin-b12','Vitamin D':'vitamin-d','Vitamin C':'vitamin-c',Folate:'folates'})){
   const x=n[k+'_100g'];
   if(typeof x!=='number'||x<0)continue;
   const factor=['Vitamin B12','Vitamin D','Folate'].includes(field)?1e6:['Sodium','Cholesterol','Calcium','Iron','Magnesium','Potassium','Zinc','Vitamin C'].includes(field)?1000:1;
   out[field]=String(+((x*factor).toFixed(5)));
 }
 const data=JSON.stringify(out);
 try{
   const idx='calgrow:off:index',keys=JSON.parse(localStorage.getItem(idx)||'[]').filter(x=>x!==key&&/^calgrow:off:\d+$/.test(x));
   while(keys.length>=30)localStorage.removeItem(keys.shift());
   localStorage.setItem(key,JSON.stringify({at:Date.now(),data}));
   localStorage.setItem(idx,JSON.stringify([...keys,key]));
 }catch{}
 return data;
};
