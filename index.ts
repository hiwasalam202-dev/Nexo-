import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const cors = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json'}});
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 if(req.method!=='POST')return json({error:'POST required'},405);
 try{
  const url=Deno.env.get('SUPABASE_URL')!, anon=Deno.env.get('SUPABASE_ANON_KEY')!, service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const auth=req.headers.get('Authorization')||'';const token=auth.replace(/^Bearer\s+/i,'');
  const userClient=createClient(url,anon,{global:{headers:{Authorization:`Bearer ${token}`}}});
  const {data:{user},error:userError}=await userClient.auth.getUser();
  if(userError||!user)return json({error:'Please sign in to use VYRO AI.'},401);
  const body=await req.json();const admin=createClient(url,service);
  if(body.action==='chat'){
   const key=Deno.env.get('GEMINI_API_KEY');if(!key)return json({error:'Chat is not configured. Add GEMINI_API_KEY to Supabase function secrets.'},503);
   const history=Array.isArray(body.messages)?body.messages.slice(-20):[];
   while(history.length && history[0]?.role==='assistant') history.shift();
   const contents=history.map((m:any)=>({role:m.role==='assistant'?'model':'user',parts:[{text:String(m.content||'').slice(0,6000)}]}));
   const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({systemInstruction:{parts:[{text:'You are VYRO, a helpful, friendly, age-appropriate creative AI assistant. Help users brainstorm stories, prompts, art and video ideas. Be honest about limitations.'}]},contents,generationConfig:{temperature:0.8,maxOutputTokens:1200}})});
   const d=await r.json();if(!r.ok)return json({error:d?.error?.message||'Gemini request failed.'},r.status);
   const text=d?.candidates?.[0]?.content?.parts?.map((p:any)=>p.text||'').join('')||'I could not form a response.';
   return json({text});
  }
  if(body.action==='generate'){
   const falKey=Deno.env.get('FAL_KEY');if(!falKey)return json({error:'Media generation is not configured. Add FAL_KEY to Supabase function secrets.'},503);
   const mediaType=body.mediaType==='image'?'image':'video';
   const style=String(body.style||'Cinematic').slice(0,60);const prompt=String(body.prompt||'').trim().slice(0,1800);
   if(!prompt)return json({error:'A prompt is required.'},400);
   let imageUrl:string|undefined;
   if(mediaType==='video'&&typeof body.imageBase64==='string'&&body.imageBase64.length>100){
    const bytes=Uint8Array.from(atob(body.imageBase64),c=>c.charCodeAt(0));
    const path=`${user.id}/${crypto.randomUUID()}.jpg`;
    const {error:uploadError}=await admin.storage.from('vyro-media').upload(path,bytes,{contentType:'image/jpeg',upsert:false});
    if(uploadError)return json({error:`Reference image upload failed: ${uploadError.message}. Create the vyro-media bucket in Supabase.`},400);
    const {data:signed,error:signedError}=await admin.storage.from('vyro-media').createSignedUrl(path,3600);
    if(signedError||!signed?.signedUrl)return json({error:'Could not create a temporary reference-image URL.'},500);
    imageUrl=signed.signedUrl;
   }
   const model=mediaType==='image'?(Deno.env.get('FAL_IMAGE_MODEL')||'fal-ai/flux/dev'):(imageUrl?(Deno.env.get('FAL_IMAGE_TO_VIDEO_MODEL')||'fal-ai/wan/v2.2-a14b/image-to-video'):(Deno.env.get('FAL_VIDEO_MODEL')||'fal-ai/wan/v2.2-a14b/text-to-video'));
   const input:any={prompt:`${prompt}. Visual style: ${style}.`};if(imageUrl)input.image_url=imageUrl;
   const r=await fetch(`https://queue.fal.run/${model}`,{method:'POST',headers:{Authorization:`Key ${falKey}`,'Content-Type':'application/json'},body:JSON.stringify(input)});
   const d=await r.json();if(!r.ok)return json({error:d?.detail||d?.message||'Media provider rejected the request.'},r.status);
   return json({request_id:d.request_id,status:'IN_QUEUE',status_url:d.status_url,response_url:d.response_url,model});
  }
  if(body.action==='status'){
   const falKey=Deno.env.get('FAL_KEY');if(!falKey)return json({error:'FAL_KEY is missing.'},503);
   const id=String(body.requestId||'');if(!/^[\w-]+$/.test(id))return json({error:'Invalid request ID.'},400);
   const model=String(body.model||'');
   // Resolve only against configured model IDs; the client cannot supply arbitrary URLs.
   const models=[Deno.env.get('FAL_VIDEO_MODEL')||'fal-ai/wan/v2.2-a14b/text-to-video',Deno.env.get('FAL_IMAGE_TO_VIDEO_MODEL')||'fal-ai/wan/v2.2-a14b/image-to-video',Deno.env.get('FAL_IMAGE_MODEL')||'fal-ai/flux/dev'];
   const chosen=models.includes(model)?model:models[0];
   const base=`https://queue.fal.run/${chosen}/requests/${id}`;
   const sr=await fetch(`${base}/status`,{headers:{Authorization:`Key ${falKey}`}});const sd=await sr.json();if(!sr.ok)return json({error:sd?.detail||'Could not check generation status.'},sr.status);
   if(sd.status==='COMPLETED'){
    const rr=await fetch(base,{headers:{Authorization:`Key ${falKey}`}});const rd=await rr.json();if(!rr.ok)return json({error:'Generation completed but result retrieval failed.'},rr.status);
    const output=rd.video?.url||rd.images?.[0]?.url||rd.image?.url||null;
    return json({status:'COMPLETED',url:output,video:rd.video,images:rd.images,raw:rd});
   }
   return json({status:sd.status||'IN_PROGRESS'});
  }
  return json({error:'Unknown action.'},400);
 }catch(e){return json({error:e instanceof Error?e.message:'Unexpected server error.'},500)}
});
