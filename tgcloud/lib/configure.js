// Operator-only CLI module. Not imported by endpoints or handlers.
import {api} from 'sdk';
export default async function(){
 const url='https://app8855400728.tgcloud.ai/';
 await api.setChatMenuButton({menu_button:{type:'web_app',text:'ГНИЛЬ SHOP',web_app:{url}}});
 await api.setMyCommands({commands:[{command:'start',description:'Открыть магазин'},{command:'shop',description:'Каталог ГНИЛЬ'},{command:'admin',description:'Панель управления'}]});
 const me=await api.getMe(),menu=await api.getChatMenuButton();
 return {configured:true,url,bot:{id:me.id,username:me.username,first_name:me.first_name},menu:{type:menu.type,text:menu.text,url:menu.web_app?.url}};
}
