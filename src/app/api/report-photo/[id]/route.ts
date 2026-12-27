import sharp from 'sharp';
import {createClient} from '@supabase/supabase-js';
import {getServerClient} from '@/lib/supabase/server';
import {supabaseUrl} from '@/lib/config';

export const dynamic='force-dynamic';
export async function GET(req:Request,{params:{id}}:{params:{id:string}}){
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'};
 const unavailable=()=>new Response(null,{status:404,headers});
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const client=getServerClient();
 if(!key||!client||!/^[a-f0-9-]{36}$/i.test(id))return unavailable();
 try{
 if(!(await client.auth.getUser()).data.user)return unavailable();
 const sighting=new URL(req.url).searchParams.has('sighting');
 // Authorize through the caller's RLS or the exact member projection before using storage credentials.
 if(sighting){
 if(!(await client.from('sightings').select('id').eq('id',id).maybeSingle()).data)return unavailable();
 }else if(!(await client.rpc('community_reports',{target:id})).data?.[0]?.has_photo)return unavailable();
 const admin=createClient(supabaseUrl,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(url,init)=>fetch(url,{...init,cache:'no-store'})}});
 const {data}=await admin.from(sighting?'sightings':'pet_reports').select('reporter_id,photo_url').eq('id',id).maybeSingle();
 if(!data?.reporter_id||!data.photo_url)return unavailable();
 const prefix=supabaseUrl+'/storage/v1/object/public/pet-photos/'+data.reporter_id+'/';
 const file=data.photo_url.slice(prefix.length);
 if(!data.photo_url.startsWith(prefix)||!/^[a-f0-9-]{36}[.](jpg|jpeg|webp|png)$/i.test(file))return unavailable();
 const {data:blob}=await admin.storage.from('pet-photos').download(data.reporter_id+'/'+file);
 if(!blob||blob.size>8388608)return unavailable();
 const bytes=new Uint8Array(await blob.arrayBuffer());
 if(![255,137,82].includes(bytes[0]))return unavailable();
 const image=sharp(bytes,{limitInputPixels:40000000});
 if(!['jpeg','png','webp'].includes((await image.metadata()).format||''))return unavailable();
 const jpeg=await image.rotate().resize({width:1200,height:1200,fit:'inside',withoutEnlargement:true}).jpeg().toBuffer();
 return new Response(new Uint8Array(jpeg),{headers:{...headers,'Content-Type':'image/jpeg'}});
 }catch{return unavailable()}
}
