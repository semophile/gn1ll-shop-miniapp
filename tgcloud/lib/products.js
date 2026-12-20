import {db} from 'sdk';import{sql}from'sdk/db';
import{fail,id,text,DEFAULT_SETTINGS,decodeRow}from'./core.js';
const statuses=['IN STOCK','SOLD OUT','ONE OF ONE','LOW STOCK','ARCHIVED','COMING SOON','MADE TO ORDER'];
export function productView(p){return {...p,salePrice:p.salePrice??p.sale_price??null};}
export async function catalog(all=false){const rows=await db.all(sql`select * from gnil_products order by created_at desc`);return rows.map(decodeRow).map(productView).filter(p=>all||p.status!=='ARCHIVED');}
export async function settings(){const r=await db.get(sql`select data from gnil_settings where id='store'`);return r?JSON.parse(r.data):DEFAULT_SETTINGS;}
export async function saveSettings(b){const data={};for(const f of ['brand','subtitle','marquee','channel_url','reviews_url','manager_url']){data[f]=text(b[f],1000);if(f.endsWith('_url')&&!/^https:\/\/t\.me\/[A-Za-z0-9_/?=&-]+$/.test(data[f]))fail('Некорректная Telegram ссылка');}
 if(!Array.isArray(b.categories)||b.categories.length>30||b.categories.some(x=>typeof x!=='string'||!x.trim()||x.length>80))fail('Некорректные категории');data.categories=b.categories;await db.run(sql`insert into gnil_settings(id,data) values('store',${JSON.stringify(data)}) on conflict(id) do update set data=excluded.data`);return {settings:data};}
export async function saveProduct(b,pid=null){
 const title=text(b.title,180,true),price=Number(b.price);if(!Number.isFinite(price)||price<0||price>10000000||!statuses.includes(b.status))fail('Некорректный товар');
 const raw=b.salePrice===undefined?b.sale_price:b.salePrice,sale=raw==null||(typeof raw==='string'&&!raw.trim())?null:Number(raw);
 if(sale!==null&&(!['number','string'].includes(typeof raw)||!Number.isFinite(sale)||sale<0||sale>=price))fail('Цена со скидкой должна быть меньше обычной');
 if(!Array.isArray(b.images)||b.images.length>12||b.images.some(x=>typeof x!=='string'||!(/^(https:\/\/|\/assets\/|tgfile:)/.test(x))))fail('Некорректные фотографии');
 for(const image of b.images){if(image.startsWith('tgfile:')){const f=await db.get(sql`select private from gnil_files where id=${image.slice(7)}`);if(!f||f.private)fail('Фотография недоступна');}}
 const old=pid?await db.get(sql`select * from gnil_products where id=${pid}`):null;if(pid&&!old)fail('Товар не найден','NOT_FOUND',404);
 const key=pid||await id(),created=old?.created_at||new Date().toISOString();
 const data={id:key,title,price,salePrice:sale,sale_price:sale,category:text(b.category||'Джинсы',80,true),status:b.status,size:text(b.size,160),details:text(b.details,5000),measurements:text(b.measurements,2000),images:b.images,is_demo:!!b.is_demo,created_at:created};
 await db.run(sql`insert into gnil_products(id,data,created_at) values(${key},${JSON.stringify(data)},${created}) on conflict(id) do update set data=excluded.data`);return {product:data};
}

