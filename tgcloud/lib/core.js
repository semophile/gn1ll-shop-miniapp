import {db,EndpointError} from 'sdk';
import {sql} from 'sdk/db';
export const ADMINS=[839767456,1422101144];
export const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export function fail(message,code='INVALID_INPUT',status=400){throw new EndpointError(message,{code,status});}
export function caller(ctx){const u=ctx?.initData?.user;if(!u||!Number.isSafeInteger(u.id)||u.id<=0)fail('Откройте приложение в Telegram','UNAUTHORIZED',401);return u;}
export function admin(u){if(!ADMINS.includes(u.id))fail('Нет доступа','FORBIDDEN',403);}
export const decodeRow=r=>r?({...JSON.parse(r.data),id:r.id}):null;
export async function id(){const r=await db.get(sql`select lower(hex(randomblob(16))) as id`);const h=r.id;return h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-8'+h.slice(17,20)+'-'+h.slice(20);}
export async function limit(user,action,max){const window=Math.floor(Date.now()/3600000),key=user+':'+action+':'+window;const r=await db.run(sql`insert into gnil_rate_limits(id,hits,window) values(${key},1,${window}) on conflict(id) do update set hits=hits+1 returning hits`);if(r.rows[0].hits>max)fail('Слишком много запросов. Попробуйте через час.','RATE_LIMIT',429);}
export function text(v,max,required=false){if(v==null&&!required)return '';if(typeof v!=='string'||v.length>max)fail('Некорректное текстовое поле');const s=v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').trim();if(required&&!s)fail('Заполните обязательные поля');return s;}
export const DEFAULT_SETTINGS={brand:'ГНИЛЬ™',subtitle:'DENIM & OTHER STUFF',marquee:'HANDMADE DENIM · LIMITED PIECES · ST. PETERSBURG · RU / CIS SHIPPING · NEW ITEMS',channel_url:'https://t.me/gn1ilb',reviews_url:'https://t.me/gn1ilb/799',manager_url:'https://t.me/EGOPH5',categories:['Джинсы','Верх','Аксессуары','Брюки']};

