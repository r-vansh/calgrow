// Cache public reference data only. Never include the journal or account ID.
window.searchCalGrowFoods=async term=>{
  if(!user)return 'guest';
  const key='calgrow-food-v1:'+user+':'+term.trim().toLowerCase();
  try{const hit=localStorage.getItem(key);if(hit)return hit;}catch{}
  const {data,error}=await client.rpc('search_food_reference',{term});
  if(error)throw error;
  const result=JSON.stringify(data);
  try{
    const prev=JSON.parse(localStorage.getItem('calgrow-food-index')||'[]');
    while(prev.length>=12)localStorage.removeItem(prev.shift());
    localStorage.setItem('calgrow-food-index',JSON.stringify([...prev,key]));
    localStorage.setItem(key,result);
  }catch{}
  return result;
};
