// Read isolated printed digits as an editable suggestion, never an automatic lookup.
function printedDigits(strip){
 const w=strip.width,h=strip.height;
 const pixels=strip.getContext('2d').getImageData(0,0,w,h).data;
 const mask=new Uint8Array(w*h);
 for(let i=0;i<mask.length;i++)mask[i]=pixels[i*4+1]<118?1:0;
 const stack=new Int32Array(mask.length);
 const boxes=[];
 for(let i=0;i<mask.length;i++){
   if(!mask[i])continue;
   let n=1,l=w,r=0,t=h,b=0;
   mask[i]=0;stack[0]=i;
   while(n){
     const j=stack[--n],x=j%w,y=Math.floor(j/w);
     l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
     for(const p of [j-1,j+1,j-w,j+w]){
       if(mask[p]&&Math.abs(p%w-x)<=1){mask[p]=0;stack[n++]=p}
     }
   }
   const height=b-t+1,width=r-l+1;
   if(height>h*.28&&height<h*.9&&width>height*.14&&width<height*.94&&t>0)
     boxes.push({l,t,width,height});
 }
 boxes.sort((a,b)=>a.l-b.l);
 if(boxes.length<6||boxes.length>15)return '';
 const sample=canvas(18,28),ctx=sample.getContext('2d',{willReadFrequently:true});
 function vector(src,x,y,width,height){
   ctx.drawImage(src,x,y,width,height,0,0,18,28);
   const data=ctx.getImageData(0,0,18,28).data,vec=new Uint8Array(18*28);
   for(let i=0;i<vec.length;i++)vec[i]=data[i*4+1]<128?1:0;
   return vec;
 }
 const templates=[],sheet=canvas(100,112),g=sheet.getContext('2d');
 for(const font of ['Arial','monospace','sans-serif','serif']){
   g.font='90px '+font;
   for(let d=0;d<=9;d++){
     const m=g.measureText(String(d));
     g.fillStyle='white';g.fillRect(0,0,100,112);
     g.fillStyle='black';g.fillText(String(d),10,93);
     templates.push({d,v:vector(sheet,10-m.actualBoundingBoxLeft,93-m.actualBoundingBoxAscent,
       m.actualBoundingBoxLeft+m.actualBoundingBoxRight,m.actualBoundingBoxAscent+m.actualBoundingBoxDescent)});
   }
 }
 return boxes.map(({l,t,width,height})=>{
   const a=vector(strip,l,t,width,height);
   let score=Infinity,best='';
   for(const {d,v} of templates){
     let diff=0;
     for(let j=0;j<a.length;j++)diff+=a[j]^v[j];
     if(diff<score){score=diff;best=String(d)}
   }
   return score<170?best:'?';
 }).join('');
}
