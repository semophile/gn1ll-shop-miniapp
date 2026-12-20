// Operator-only CLI module: npx tgcloud run lib/migrate '<JSON>'.
// Never import this module into an endpoint or handler.
import{db}from'sdk';import{sql}from'sdk/db';
import{DEFAULT_SETTINGS,UUID}from'./core.js';
export default async function(input={}){
 const report={products:0,orders:0,files:0,settings:0};
 // Import files first, rewrite product/reference URLs in the export before passing it here.
 for(const f of input.files||[]){if(!UUID.test(f.id)||!Number.isSafeInteger(f.ownerId)||typeof f.data!=='string'||!['image/jpeg','image/png','image/webp'].includes(f.type))throw new Error('Invalid imported file');
 await db.run(sql`insert into gnil_files(id,owner_id,private,type,name,data,size,created_at) values(${f.id},${f.ownerId},${f.private?1:0},${f.type},${f.name||'image'},${f.data},${f.size||0},${f.created_at||new Date().toISOString()}) on conflict(id) do nothing`);report.files++;}
 for(const p of input.products||[]){if(!UUID.test(p.id))throw new Error('Invalid imported product ID');const data={...p,salePrice:p.salePrice??p.sale_price??null};await db.run(sql`insert into gnil_products(id,data,created_at) values(${p.id},${JSON.stringify(data)},${p.created_at||new Date().toISOString()}) on conflict(id) do update set data=excluded.data`);report.products++;}
 for(const o of input.orders||[]){if(!UUID.test(o.id)||!UUID.test(o.request_id)||!Number.isSafeInteger(o.telegram_user_id))throw new Error('Invalid imported order');await db.run(sql`insert into gnil_orders(id,user_id,request_id,data,created_at) values(${o.id},${o.telegram_user_id},${o.request_id},${JSON.stringify({...o,reference_paths:o.reference_paths||[]})},${o.created_at}) on conflict(id) do nothing`);report.orders++;}
 const existing=await db.get(sql`select id from gnil_settings where id='store'`);
 const importedSettings=Array.isArray(input.settings)?input.settings[0]?.data:input.settings?.data||input.settings;
 if(importedSettings||!existing){const value=importedSettings||DEFAULT_SETTINGS;await db.run(sql`insert into gnil_settings(id,data) values('store',${JSON.stringify(value)}) on conflict(id) do update set data=excluded.data`);report.settings=1;}
 return report;
}

