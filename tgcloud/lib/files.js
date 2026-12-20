import {db,InputFile} from 'sdk';
import {sql} from 'sdk/db';
import {fail,id,limit,ADMINS} from './core.js';
import {imageFormat} from './validation.js';
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function bytesFromBase64(s,max=8388608){
 if(typeof s!=='string'||s.length>Math.ceil(max/3)*4||!s.length||s.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(s))fail('Некорректный файл');
 const size=s.length/4*3-(s.endsWith('==')?2:s.endsWith('=')?1:0);if(size>max||size<=0)fail('Слишком большой файл');
 const bytes=new Uint8Array(size);let pos=0;
 for(let i=0;i<s.length;i+=4){const n=(alphabet.indexOf(s[i])<<18)|(alphabet.indexOf(s[i+1])<<12)|((s[i+2]==='='?0:alphabet.indexOf(s[i+2]))<<6)|(s[i+3]==='='?0:alphabet.indexOf(s[i+3]));if(pos<size)bytes[pos++]=(n>>16)&255;if(pos<size)bytes[pos++]=(n>>8)&255;if(pos<size)bytes[pos++]=n&255;}
 return bytes;
}
export async function upload(body,user,privateFile=false){
 await limit(user.id,privateFile?'ref-upload':'product-upload',privateFile?24:100);
 const b=body.image||body,bytes=bytesFromBase64(b.data,privateFile?5242880:8388608);imageFormat(bytes,b.type);
 const fid=await id(),name=(typeof b.name==='string'?b.name:'image').replace(/[^A-Za-z0-9._-]/g,'_').slice(0,120);
 await db.run(sql`insert into gnil_files(id,owner_id,private,type,name,data,size,created_at) values(${fid},${user.id},${privateFile?1:0},${b.type},${name},${b.data},${bytes.length},${new Date().toISOString()})`);
 return privateFile?{path:fid,previewUrl:'tgfile:'+fid}:{url:'tgfile:'+fid};
}
export async function fileRecord(fid,user,privateOnly=false){
 const f=await db.get(sql`select id,owner_id,private,type,name,size,created_at,length(data) as data_length from gnil_files where id=${fid}`);
 if(!f)fail('Файл не найден','NOT_FOUND',404);
 if(f.private&&f.owner_id!==user.id&&!ADMINS.includes(user.id))fail('Нет доступа','FORBIDDEN',403);
 if(privateOnly&&(!f.private||f.owner_id!==user.id))fail('Референс недоступен');
 return f;
}
export async function getFile(fid,user,index=null){const f=await fileRecord(fid,user),chunk=256*1024;
 if(index!==null){if(!Number.isInteger(index)||index<0||index>=Math.ceil(f.data_length/chunk))fail('Некорректная часть файла');const r=await db.get(sql`select substr(data,${index*chunk+1},${chunk}) as data from gnil_files where id=${fid}`);return {data:r.data};}
 if(f.data_length>chunk)return {type:f.type,chunked:true,chunks:Math.ceil(f.data_length/chunk)};
 const r=await db.get(sql`select data from gnil_files where id=${fid}`);return {data:r.data,type:f.type};}
export async function deleteReference(body,user){
 const f=await fileRecord(body.path,user,true);
 const used=await db.get(sql`select id from gnil_orders where user_id=${user.id} and exists(select 1 from json_each(gnil_orders.data,'$.reference_paths') where value=${f.id}) limit 1`);
 if(used)fail('Референс уже прикреплён к заявке','CONFLICT',409);
 await db.run(sql`delete from gnil_files where id=${f.id} and owner_id=${user.id}`);return {ok:true};
}
export async function inputFile(fid){
 const f=await db.get(sql`select name,type,size,length(data) as length from gnil_files where id=${fid}`);if(!f||f.size>8388608||f.size<=0)throw new Error('Missing reference');
 const bytes=new Uint8Array(f.size);let offset=0;const chunk=256*1024;
 for(let i=0;i<f.length;i+=chunk){const part=await db.get(sql`select substr(data,${i+1},${chunk}) as data from gnil_files where id=${fid}`),decoded=bytesFromBase64(part.data,chunk);if(offset+decoded.length>f.size)throw new Error('Invalid reference size');bytes.set(decoded,offset);offset+=decoded.length;}
 if(offset!==f.size)throw new Error('Invalid reference size');return new InputFile(bytes,f.name,{type:f.type});}

