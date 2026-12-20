import{db}from'sdk';import{sql}from'sdk/db';import{fail,id,limit,admin}from'./core.js';import{bytesFromBase64}from'./files.js';import{imageFormat}from'./validation.js';
export const CHUNK=256*1024;
const output=(u)=>u.private?{path:u.id,previewUrl:'tgfile:'+u.id}:{url:'tgfile:'+u.id};
async function owned(key,user){const u=await db.get(sql`select * from gnil_uploads where id=${key}`);if(!u||u.owner_id!==user.id)fail('Загрузка недоступна','FORBIDDEN',403);if(new Date(u.created_at).getTime()<Date.now()-3600000)fail('Загрузка истекла. Начните заново.','UPLOAD_EXPIRED',409);return u;}
export async function beginUpload(b,user){
 if(typeof b.private!=='boolean'||!['image/jpeg','image/png','image/webp'].includes(b.type)||!Number.isSafeInteger(b.size)||b.size<=0||b.size>(b.private?5242880:8388608))fail('Некорректный файл');
 if(!b.private)admin(user);await limit(user.id,b.private?'ref-upload':'product-upload',b.private?24:100);
 const before=new Date(Date.now()-3600000).toISOString();
 await db.run(sql`delete from gnil_upload_chunks where upload_id in(select id from gnil_uploads where created_at<${before})`);
 await db.run(sql`delete from gnil_uploads where created_at<${before}`);
 const key=await id(),name=(typeof b.name==='string'?b.name:'image').replace(/[^A-Za-z0-9._-]/g,'_').slice(0,120);
 await db.run(sql`insert into gnil_uploads(id,owner_id,private,name,type,size,created_at) values(${key},${user.id},${b.private?1:0},${name},${b.type},${b.size},${new Date().toISOString()})`);return {id:key};
}
export async function putChunk(key,b,user){
 const u=await owned(key,user);if(await db.get(sql`select id from gnil_files where id=${key}`))fail('Загрузка уже завершена','UPLOAD_FINISHED',409);
 const count=Math.ceil(Math.ceil(u.size/3)*4/CHUNK);
 if(!Number.isInteger(b.index)||b.index<0||b.index>=count||b.index>=44||typeof b.data!=='string'||b.data.length>CHUNK||!b.data.length||b.data.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(b.data))fail('Некорректная часть файла');
 const expected=b.index===count-1?Math.ceil(u.size/3)*4-CHUNK*(count-1):CHUNK;
 if(b.data.length!==expected||(b.index<count-1&&b.data.includes('=')))fail('Некорректный размер части');
 await db.run(sql`insert into gnil_upload_chunks(upload_id,idx,data) values(${key},${b.index},${b.data}) on conflict(upload_id,idx) do nothing`);
 const old=await db.get(sql`select data from gnil_upload_chunks where upload_id=${key} and idx=${b.index}`);if(old.data!==b.data)fail('Часть уже загружена с другими данными','CHUNK_CONFLICT',409);return {ok:true,index:b.index};
}
export async function finishUpload(key,user){
 const u=await owned(key,user),existing=await db.get(sql`select id from gnil_files where id=${key}`);if(existing)return output(u);
 const rows=await db.all(sql`select idx,length(data) as length from gnil_upload_chunks where upload_id=${key} order by idx`),expected=Math.ceil(Math.ceil(u.size/3)*4/CHUNK);
 if(rows.length!==expected||rows.some((p,i)=>p.idx!==i||p.length!==(i===expected-1?Math.ceil(u.size/3)*4-CHUNK*(expected-1):CHUNK)))fail('Не все части файла загружены');
 // Transfer only one <=256KiB base64 part per SDK call, decode into a bounded
 // binary buffer. No whole-file base64 value crosses the SDK bridge.
 const bytes=new Uint8Array(u.size);let offset=0;
 for(let i=0;i<expected;i++){const part=await db.get(sql`select data from gnil_upload_chunks where upload_id=${key} and idx=${i}`),decoded=bytesFromBase64(part.data,CHUNK);if(offset+decoded.length>u.size)fail('Размер файла не совпадает');bytes.set(decoded,offset);offset+=decoded.length;}
 if(offset!==u.size)fail('Размер файла не совпадает');imageFormat(bytes,u.type);
 // Deterministic file ID + immutable chunks make concurrent/retried finish idempotent.
 // Assemble inside SQLite to avoid an 11MiB write parameter over the SDK bridge.
 await db.run(sql`insert into gnil_files(id,owner_id,private,type,name,data,size,created_at) select ${key},${u.owner_id},${u.private},${u.type},${u.name},(select group_concat(data,'') from(select data from gnil_upload_chunks where upload_id=${key} order by idx)),${u.size},${u.created_at} on conflict(id) do nothing`);
 return output(u);
}

