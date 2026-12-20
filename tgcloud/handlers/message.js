import{api}from'sdk';import{ADMINS}from'../lib/core.js';
const URL='https://app8855400728.tgcloud.ai/';
export default async function(message){
 const command=(message.text||'').trim().split(/\s/)[0].split('@')[0].toLowerCase();
 if(!['/start','/shop','/admin'].includes(command))return;
 if(message.chat?.type!=='private')return;
 const isAdmin=ADMINS.includes(message.from?.id);
 if(command==='/admin'&&!isAdmin){await api.sendMessage({chat_id:message.chat.id,text:'Доступ к админ-панели ограничен.'});return;}
 await api.sendMessage({chat_id:message.chat.id,text:command==='/admin'?'Управление магазином ГНИЛЬ':'ГНИЛЬ™ · DENIM & OTHER STUFF\nОткрой каталог, чтобы посмотреть наличие или оставить заявку на пошив.',reply_markup:{inline_keyboard:[[{text:command==='/admin'?'Открыть админ-панель':'Открыть магазин',web_app:{url:URL+(command==='/admin'?'admin':'')}}]]}});
}

