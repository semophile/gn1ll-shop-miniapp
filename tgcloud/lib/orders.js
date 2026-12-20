import{db,api}from'sdk';import{sql}from'sdk/db';
import{ADMINS,id,fail,limit,decodeRow}from'./core.js';import{validateOrder}from'./validation.js';import{fileRecord,inputFile}from'./files.js';
const statuses=['NEW','IN PROGRESS','ACCEPTED','DECLINED','COMPLETED'];
function summary(o,duplicate){return {order:{id:o.id,status:o.status,created_at:o.created_at},duplicate,notificationStatus:o.notification_status};}
export function orderView(o){return {...o,requestId:o.request_id,modelId:o.model_id,modelText:o.model_text,modelTitle:o.model_title,telegramUserId:o.telegram_user_id,telegramUsername:o.telegram_username,references:o.reference_paths.map(path=>({path,url:'tgfile:'+path}))};}
async function notify(o){
 const lines=['НОВАЯ ЗАЯВКА НА ПОШИВ','Тип: '+(o.type==='brand'?'Дизайн ГНИЛЬ':'Индивидуальный дизайн'),'Telegram: '+o.contact,'Telegram User ID: '+o.telegram_user_id,'Полуобхват талии: '+o.waist+' см','Длина: '+o.length+' см'];
 if(o.height)lines.push('Рост: '+o.height+' см');if(o.hips)lines.push('Бёдра: '+o.hips+' см');
 if(o.model_title)lines.push('Модель: '+o.model_title);if(o.model_id)lines.push('Model ID: '+o.model_id);if(o.model_text)lines.push('Название / ссылка модели: '+o.model_text);
 lines.push('Описание: '+o.description,'Референсы: '+o.reference_paths.length,'Дата: '+new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Moscow'}).format(new Date(o.created_at))+' (Москва)','ID заявки: '+o.id,'Request ID: '+o.request_id);
 const results=await Promise.all(ADMINS.map(async chat_id=>{let message=true,images=!o.reference_paths.length;const chars=Array.from(lines.join('\n'));
  try{for(let p=0;p<chars.length;p+=3900)await api.sendMessage({chat_id,text:(p?'Продолжение · '+o.id+'\n':'')+chars.slice(p,p+3900).join('')});}catch{message=false;}
  if(o.reference_paths.length)try{const media=await Promise.all(o.reference_paths.map(async path=>({type:'photo',media:await inputFile(path)})));media[0].caption='Референсы · заявка '+o.id;if(media.length===1)await api.sendPhoto({chat_id,photo:media[0].media,caption:media[0].caption});else await api.sendMediaGroup({chat_id,media});images=true;}catch{images=false;}
  return {chat_id,message,images};}));
 const complete=results.filter(r=>r.message&&r.images).length;o.notification_status=complete===ADMINS.length?'sent':results.some(r=>r.message||r.images)?'partial':'failed';o.notification_details=results;
 await db.run(sql`update gnil_orders set data=json_set(data,'$.notification_status',${o.notification_status},'$.notification_details',json(${JSON.stringify(results)})) where id=${o.id}`);
}
export async function createOrder(b,user){
 const clean=validateOrder(b);const old=await db.get(sql`select * from gnil_orders where user_id=${user.id} and request_id=${clean.request_id}`);if(old)return summary(decodeRow(old),true);
 await limit(user.id,'submit',5);
 for(const path of clean.reference_paths)await fileRecord(path,user,true);
 let modelTitle='';if(clean.model_id){const row=await db.get(sql`select * from gnil_products where id=${clean.model_id}`);if(!row)fail('Модель больше недоступна. Укажите название вручную.');modelTitle=decodeRow(row).title;}
 const created=new Date().toISOString(),key=await id();const data={...clean,id:key,telegram_user_id:user.id,telegram_username:user.username||null,model_title:modelTitle,status:'NEW',created_at:created,updated_at:created,notification_status:'pending',notification_details:[]};
 const inserted=await db.run(sql`insert into gnil_orders(id,user_id,request_id,data,created_at) values(${key},${user.id},${clean.request_id},${JSON.stringify(data)},${created}) on conflict(user_id,request_id) do nothing returning id`);
 if(!inserted.rows.length){const prior=await db.get(sql`select * from gnil_orders where user_id=${user.id} and request_id=${clean.request_id}`);return summary(decodeRow(prior),true);}
 try{await notify(data);}catch{data.notification_status='failed';try{await db.run(sql`update gnil_orders set data=json_set(data,'$.notification_status','failed') where id=${key}`);}catch{}}
 return summary(data,false);
}
export async function listOrders(offset=0){offset=Math.max(0,Math.floor(Math.min(100000,Number(offset)||0)));const rows=await db.all(sql`select * from gnil_orders order by created_at desc limit 100 offset ${offset}`);const count=await db.get(sql`select count(*) as total from gnil_orders`);return {orders:rows.map(decodeRow).map(orderView),total:count.total,offset};}
export async function updateOrder(key,b){if(!statuses.includes(b.status))fail('Некорректный статус');const row=await db.get(sql`select * from gnil_orders where id=${key}`);if(!row)fail('Заявка не найдена','NOT_FOUND',404);await db.run(sql`update gnil_orders set data=json_set(data,'$.status',${b.status},'$.updated_at',${new Date().toISOString()}) where id=${key}`);return {order:orderView(decodeRow(await db.get(sql`select * from gnil_orders where id=${key}`)))};}

