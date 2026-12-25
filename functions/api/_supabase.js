export function json(body,status=200){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}})}
export function config(env){
  const url=env.VITE_SUPABASE_URL, publishable=env.VITE_SUPABASE_PUBLISHABLE_KEY, service=env.SUPABASE_SERVICE_ROLE_KEY;
  return url&&publishable&&service?{url,publishable,service}:null;
}
export async function getUser(cfg,request){
  const token=request.headers.get("authorization")?.replace(/^Bearer\s+/i,"");
  if(!token) return null;
  const res=await fetch(`${cfg.url}/auth/v1/user`,{headers:{apikey:cfg.publishable,Authorization:`Bearer ${token}`}});
  if(!res.ok) return null;
  return res.json();
}
export async function rest(cfg,path,options={}){
  const res=await fetch(`${cfg.url}/rest/v1/${path}`,{...options,headers:{apikey:cfg.service,Authorization:`Bearer ${cfg.service}`,"Content-Type":"application/json",...(options.headers||{})}});
  const text=await res.text();
  let data=null; try{data=text?JSON.parse(text):null}catch{data=text}
  return {ok:res.ok,status:res.status,data};
}
export async function profile(cfg,id){
  const r=await rest(cfg,`profiles?select=role,full_name&id=eq.${id}`);
  return r.ok&&Array.isArray(r.data)?r.data[0]||null:null;
}
