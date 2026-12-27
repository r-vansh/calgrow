function exportData(db,cats,type){
 const journal=JSON.parse(localStorage.getItem('morsel_journal.json')||'null');
 const guide={dates:'Local YYYY-MM-DD or YYYY-MM. Journal timestamps as recorded.',money:'INR. eN = spending, bN = budget, N indexes categories from zero.',categories:cats,habits:['Breakfast before scrolling','Packed snack','Social contact','Evening hygiene'],nutrition:'kcal = energy, p/c/f = protein/carbs/fat in grams. Daily totals can include journal foods. Do not add both.',csv:'Blank means missing. Spreadsheet formula text is escaped. JSON retains original values.'};
 const mealNames=new Map((journal?.mealTypes||[]).map(m=>[m.id,m.label]));
 const tables={};
 function add(k,row){(tables[k]??=[]).push(row)}
 const merged=structuredClone(db);
 for(const [date,day] of Object.entries(journal?.days||{})){
  if(!day.entries?.length)continue;
  const row=merged[date]??={};
  row.kcal=day.entries.reduce((a,e)=>a+e.n.kcal,0);
  row.protein=day.entries.reduce((a,e)=>a+e.n.p,0);
  row.meals=new Set(day.entries.map(e=>e.meal)).size;
 }
 const totals={};
 for(const s of journal?.samples||[]){
  const date=s.at.slice(0,10);
  if(s.k==='supplement')add('supplements',{id:s.id,timestamp:s.at,name:s.m?.name,amount:s.v,unit:s.m?.unit});
  if(s.k==='workout')add('training',{date,session:s.m?.name||s.m?.type,session_id:s.m?.sessionId,workout:s.m?.sessionName,set_details:JSON.stringify(s.m?.setRows),duration_minutes:s.m?.min,active_kcal:s.v,rest_minutes:s.m?.restMin,session_effort:s.m?.sessionEffort,distance_km:s.m?.km,effort:s.m?.effort,sets:JSON.stringify(s.m?.sets),practice:JSON.stringify(s.m)});
  if(s.k==='waist')(merged[date.slice(0,7)]??={}).Waist=s.v;
  if(!['water','weight','sleep','mood'].includes(s.k))continue;
  const row=merged[date]??={};
  const k={water:'water',weight:'kg',sleep:'sleep',mood:'mood'}[s.k];
  row[k]=['sleep','water'].includes(k)?(totals[date+k]=(totals[date+k]||0)+s.v):s.v;
 }
 for(const [date,r] of Object.entries(merged).sort()){
  if(date.length===10&&Object.keys(r).length){
   add('daily',{date,weight_kg:r.kg,sleep_hours:r.sleep,mood:r.mood,meal_count:r.meals,energy_kcal:r.kcal,protein_g:r.protein,water_ml:r.water,screen_minutes:r.screen,breakfast_before_scrolling:r.h0,packed_snack:r.h1,social_contact:r.h2,evening_hygiene:r.h3,notes:r.note,food_and_digestion:r.food});
   if([r.work,r.min,r.km,r.effort,r.sets,r.skills].some(Boolean))add('training',{date,session:r.work,duration_minutes:r.min,active_kcal:null,rest_minutes:null,session_effort:null,distance_km:r.km,effort:r.effort,sets:r.sets,practice:r.skills});
   cats.forEach((category,i)=>{let amount=r['e'+i];if(amount!=null&&amount!=='')add('expenses',{date,category,amount_inr:amount,day_notes:r.receipt})});
  }else if(date.length===7){
   add('monthly',{month:date,income_inr:r.income,savings_goal_inr:r.goal,chest_cm:r.Chest,waist_cm:r.Waist,arm_cm:r.Arm,thigh_cm:r.Thigh,calf_cm:r.Calf,photo_reference:r.photo,goals:r.goaltext,hobbies:r.hobby});
   cats.forEach((category,i)=>add('budget',{month:date,category,budget_inr:r['b'+i]}));
  }
 }
 for(const [date,r] of Object.entries(journal?.days||{}).sort()){
  for(const e of r.entries||[])add('foods',{date,id:e.id,timestamp:e.at,meal:mealNames.get(e.meal)??e.meal,name:e.name,food_id:e.foodId,quantity:e.qty,unit:e.unit,grams:e.g,energy_kcal:e.n?.kcal,protein_g:e.missing?.includes('P')?null:e.n?.p,carbs_g:e.missing?.includes('C')?null:e.n?.c,fat_g:e.missing?.includes('F')?null:e.n?.f,source:e.source,recipe:e.recipe,barcode:e.barcode,nutrients:JSON.stringify(e.n?.extra)});
  for(const m of r.messages||[])add('messages',{date,id:m.id,timestamp:m.at,role:m.role,text:m.text,entry_ids:m.entries?.join('|')});
 }
 for(const s of journal?.samples||[])add('metrics',{id:s.id,timestamp:s.at,metric:s.k,value:s.v,metadata:JSON.stringify(s.m)});
 for(const [food_id,units] of Object.entries(journal?.portions||{}))for(const [unit,grams] of Object.entries(units))add('portions',{food_id,unit,grams});
 const json=type==='json',rows=tables[type];
 if(!json&&!rows)return alert('No entries in this category yet.');
 function cell(v){
  let t=String(v??'');
  if(/^\s*[=+@-]/.test(t)&&!Number.isFinite(Number(t)))t="'"+t;
  return '"'+t.replaceAll('"','""')+'"';
 }
 const data=json?JSON.stringify({version:1,exportedAt:new Date().toISOString(),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,guide,db,journal,tables},null,2):
  '\uFEFF'+[Object.keys(rows[0]),...rows.map(Object.values)].map(row=>row.map(cell).join(',')).join('\r\n');
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([data],{type:json?'application/json':'text/csv;charset=utf-8'}));
 a.download='CalGrow-'+type+'-'+new Date().toISOString().slice(0,10)+(json?'.json':'.csv');
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}

