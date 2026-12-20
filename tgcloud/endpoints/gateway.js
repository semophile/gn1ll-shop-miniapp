import{db}from'sdk';import{sql}from'sdk/db';
import{caller,admin,fail}from'../lib/core.js';import{catalog,settings,saveProduct,saveSettings}from'../lib/products.js';
import{upload,getFile,deleteReference}from'../lib/files.js';import{createOrder,listOrders,updateOrder}from'../lib/orders.js';
import{beginUpload,putChunk,finishUpload}from'../lib/uploads.js';
export default async function(input,ctx){
 const user=caller(ctx);if(!input||typeof input.path!=='string'||input.path.length>300)fail('Некорректный запрос');
 const [path,query='']=input.path.split('?'),method=String(input.method||'GET').toUpperCase(),body=input.body||{};
 if(!body||typeof body!=='object'||Array.isArray(body))fail('Некорректный запрос');
 if((path==='/catalog'||path==='/')&&method==='GET')return {products:await catalog(),settings:await settings()};
 if(path.startsWith('/files/')&&method==='GET'){const parts=path.slice(7).split('/');if(parts.length===1)return getFile(parts[0],user);if(parts.length===3&&parts[1]==='chunks'&&/^\d+$/.test(parts[2]))return getFile(parts[0],user,Number(parts[2]));fail('Некорректный путь файла');}
 if(path==='/uploads/begin'&&method==='POST')return beginUpload(body,user);
 if(path.startsWith('/uploads/')&&method==='POST'){const parts=path.slice(9).split('/');if(parts.length===2&&parts[1]==='chunks')return putChunk(parts[0],body,user);if(parts.length===2&&parts[1]==='finish')return finishUpload(parts[0],user);}
 if(path==='/orders/upload'&&method==='POST')return upload(body,user,true);
 if(path==='/orders/upload'&&method==='DELETE')return deleteReference(body,user);
 if(path==='/orders'&&method==='POST')return createOrder(body,user);
 admin(user);
 if(path==='/admin/session'&&method==='POST')return {admin:true,user:{id:user.id,first_name:user.first_name}};
 if(path==='/admin/products'&&method==='GET')return {products:await catalog(true)};
 if(path==='/admin/products'&&method==='POST')return saveProduct(body);
 if(path.startsWith('/admin/products/')){const pid=path.slice(16);if(!pid||pid.includes('/'))fail('Некорректный товар');if(method==='PUT')return saveProduct(body,pid);if(method==='DELETE'){await db.run(sql`delete from gnil_products where id=${pid}`);return {ok:true};}}
 if(path==='/admin/settings'&&method==='PUT')return saveSettings(body);
 if(path==='/admin/upload'&&method==='POST')return upload(body,user,false);
 if(path==='/admin/orders'&&method==='GET'){const match=query.match(/(?:^|&)offset=(\d+)/);return listOrders(match?Number(match[1]):0);}
 if(path.startsWith('/admin/orders/')&&method==='PATCH')return updateOrder(path.slice(14),body);
 fail('Не найдено','NOT_FOUND',404);
}

