import {json,config,getUser,rest,profile} from "./_supabase.js";
const esc=v=>String(v).replace(/[&<>'"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c]));
export async function onRequestPost({request,env}){
  const cfg=config(env);
  if(!cfg||!env.RESEND_API_KEY||!env.EMAIL_FROM) return json({error:"Invitation email environment variables are incomplete."},500);
  const user=await getUser(cfg,request);
  if(!user) return json({error:"Authentication required."},401);
  const sender=await profile(cfg,user.id);
  if(!sender) return json({error:"Sender profile not found."},403);
  let body; try{body=await request.json()}catch{return json({error:"Invalid request body."},400)}
  const email=body.email?.trim().toLowerCase();
  if(!email||!body.type) return json({error:"Invitation details are incomplete."},400);
  const siteUrl=(env.SITE_URL||"https://thereaderroom.pages.dev").replace(/\/$/,"");
  let portalUrl=`${siteUrl}/reader-login`,subject="You are invited to The Reader Room",heading="You have a new beta-reading invitation.",detail="A manuscript is waiting for you in The Reader Room.";
  if(body.type==="author"){
    if(sender.role!=="admin") return json({error:"Administrator access required."},403);
    const r=await rest(cfg,`author_invitations?select=id&email=eq.${encodeURIComponent(email)}&revoked_at=is.null`);
    if(!r.ok||!r.data?.length) return json({error:"Active author access was not found."},404);
    portalUrl=`${siteUrl}/author-login`;subject="You are invited to join The Reader Room as an author";heading="You have been invited as an author.";detail="You can upload manuscripts, invite beta readers, and review private feedback.";
  }else{
    if(!body.book_id) return json({error:"A manuscript is required."},400);
    const r=await rest(cfg,`reader_invitations?select=id,books(title,author_id,author_name)&book_id=eq.${body.book_id}&email=eq.${encodeURIComponent(email)}&revoked_at=is.null`);
    const invitation=r.ok?r.data?.[0]:null;
    if(!invitation?.books) return json({error:"Active reader access was not found."},404);
    const book=Array.isArray(invitation.books)?invitation.books[0]:invitation.books;
    if(sender.role!=="admin"&&book.author_id!==user.id) return json({error:"You cannot invite readers to this manuscript."},403);
    subject=`You are invited to beta read ${book.title}`;heading=`You have been invited to beta read ${book.title}.`;detail=`${book.author_name} has invited you to read securely and leave private feedback.`;
  }
  const text=`${heading}\n\n${detail}\n\nOpen your portal: ${portalUrl}\n\nFor your first visit, choose "First sign-in or forgot your password?" to verify your email and create a secure password.`;
  const html=`<div style="font-family:Arial,sans-serif;color:#2a2030;line-height:1.6;max-width:620px;margin:auto"><h1 style="font-family:Georgia,serif;color:#542b66">${esc(heading)}</h1><p>${esc(detail)}</p><p><a href="${portalUrl}" style="display:inline-block;background:#704086;color:#fff;text-decoration:none;padding:12px 20px;border-radius:7px;font-weight:bold">Open The Reader Room</a></p><p style="font-size:13px;color:#6f6874">For your first visit, choose <strong>First sign-in or forgot your password?</strong> to verify your email and create a secure password.</p></div>`;
  const res=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:`Bearer ${env.RESEND_API_KEY}`,"Content-Type":"application/json"},body:JSON.stringify({from:`The Reader Room <${env.EMAIL_FROM}>`,to:[email],subject,text,html})});
  if(!res.ok) return json({error:"Invitation email could not be sent."},502);
  return json({sent:true});
}
