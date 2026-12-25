import {json,config,getUser,rest,profile} from "./_supabase.js";
export async function onRequestPost({request,env}){
  const cfg=config(env);
  if(!cfg) return json({error:"Account creation environment variables are incomplete."},500);
  const user=await getUser(cfg,request);
  if(!user) return json({error:"Authentication required."},401);
  const admin=await profile(cfg,user.id);
  if(admin?.role!=="admin") return json({error:"Administrator access required."},403);
  let body; try{body=await request.json()}catch{return json({error:"Invalid request body."},400)}
  const fullName=body.full_name?.trim(), email=body.email?.trim().toLowerCase(), role=body.role, temp=body.temp_password||"", bookId=body.book_id?.trim()||null;
  if(!fullName||!email||!role) return json({error:"Name, email, and role are required."},400);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({error:"Enter a valid email address."},400);
  if(!["author","reader"].includes(role)) return json({error:"Role must be author or reader."},400);
  if(temp.length<10||!/[A-Z]/.test(temp)||!/[a-z]/.test(temp)||!/\d/.test(temp)||!/[^A-Za-z0-9]/.test(temp)) return json({error:"The temporary password does not meet the security requirements."},400);
  if(role==="author"&&bookId) return json({error:"Only readers can be assigned to a book."},400);
  if(bookId){
    const r=await rest(cfg,`books?select=id&id=eq.${bookId}`);
    if(!r.ok||!r.data?.length) return json({error:"The selected book was not found."},404);
  }
  const createdRes=await fetch(`${cfg.url}/auth/v1/admin/users`,{method:"POST",headers:{apikey:cfg.service,Authorization:`Bearer ${cfg.service}`,"Content-Type":"application/json"},body:JSON.stringify({email,password:temp,email_confirm:true,user_metadata:{full_name:fullName}})});
  const created=await createdRes.json().catch(()=>null);
  if(!createdRes.ok||!created?.id){
    const msg=created?.msg||created?.message||"The account could not be created.";
    return json({error:/already/i.test(msg)?"An account already exists for this email address.":msg},400);
  }
  const upsert=async(table,row,conflict)=>{
    const r=await rest(cfg,`${table}${conflict?`?on_conflict=${conflict}`:""}`,{method:"POST",headers:{Prefer:"resolution=merge-duplicates"},body:JSON.stringify(row)});
    if(!r.ok) throw new Error(r.data?.message||"Database update failed.");
  };
  try{
    await upsert("profiles",{id:created.id,email,full_name:fullName,role,password_set:false});
    if(role==="reader"&&bookId) await upsert("reader_invitations",{book_id:bookId,email,reader_id:created.id,status:"accepted",accepted_at:new Date().toISOString(),revoked_at:null},"book_id,email");
  }catch(e){
    await fetch(`${cfg.url}/auth/v1/admin/users/${created.id}`,{method:"DELETE",headers:{apikey:cfg.service,Authorization:`Bearer ${cfg.service}`}});
    return json({error:e.message||"The account could not be completed."},500);
  }
  return json({created:true,user_id:created.id,role,book_assigned:Boolean(bookId)},201);
}
