type ServerlessError = {message?:string;type?:string;parameters?:unknown};
export type Serverless = {call:(name:string,input:Record<string,unknown>,callback:(error:ServerlessError|null,result:any)=>void)=>void};

export function hasGateway(){return Boolean(window.Telegram?.WebApp.initData&&window.Telegram.WebApp.Serverless?.call);}

function callGateway(path:string,method:string,body:unknown,signal?:AbortSignal|null):Promise<any>{
 return new Promise((resolve,reject)=>{
  const serverless=window.Telegram?.WebApp.Serverless;
  if(!serverless||!window.Telegram?.WebApp.initData){reject(new Error('Открой магазин в Telegram, чтобы выполнить это действие.'));return;}
  let done=false;
  const finish=(error?:Error,result?:unknown)=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);if(error)reject(error);else resolve(result);};
  const abort=()=>finish(new Error('Запрос отменён'));
  const timer=setTimeout(()=>finish(new Error('Сервер не ответил вовремя. Попробуй ещё раз.')),30000);
  if(signal?.aborted){abort();return;}
  signal?.addEventListener('abort',abort,{once:true});
  try{serverless.call('gateway',{path,method,body},(error,result)=>{if(error){finish(new Error(error.message||'Не удалось выполнить запрос'));return;}finish(undefined,result);});}catch(error){finish(error instanceof Error?error:new Error('Не удалось связаться с Telegram'));}
 });
}

const CHUNK_LENGTH=256*1024;
const MAX_CHUNKS=44;
async function uploadImage(path:string,form:FormData,signal?:AbortSignal|null){
 const image=form.get('image');
 if(!(image instanceof File))throw new Error('Выберите изображение');
 if(!['/admin/upload','/orders/upload'].includes(path))throw new Error('Неизвестный тип загрузки');
 const privateFile=path==='/orders/upload';
 if(!['image/jpeg','image/png','image/webp'].includes(image.type))throw new Error('Выберите JPG, PNG или WebP');
 if(!image.size||image.size>(privateFile?5:8)*1024*1024)throw new Error(`Максимальный размер изображения — ${privateFile?5:8} МБ`);
 const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('Не удалось прочитать изображение'));reader.readAsDataURL(image);});
 const count=Math.ceil(data.length/CHUNK_LENGTH);
 if(count>MAX_CHUNKS)throw new Error('Изображение слишком большое');
 const upload=await callGateway('/uploads/begin','POST',{name:image.name,type:image.type,size:image.size,private:privateFile},signal);
 if(typeof upload.id!=='string'||!upload.id)throw new Error('Не удалось начать загрузку');
 const endpoint='/uploads/'+encodeURIComponent(upload.id);
 for(let index=0;index<count;index++)await callGateway(endpoint+'/chunks','POST',{index,data:data.slice(index*CHUNK_LENGTH,(index+1)*CHUNK_LENGTH)},signal);
 return callGateway(endpoint+'/finish','POST',null,signal);
}

export async function api(path:string,options:RequestInit={}){
 const method=(options.method||'GET').toUpperCase();
 if(!hasGateway()){
  if(path==='/catalog'&&method==='GET'&&!window.Telegram?.WebApp.initData){const response=await fetch('/catalog-preview.json',{signal:options.signal??AbortSignal.timeout(15000)});if(!response.ok)throw new Error('Предпросмотр каталога пока недоступен');return response.json();}
  throw new Error(window.Telegram?.WebApp.initData?'Обнови Telegram, чтобы открыть магазин.':'Открой магазин в Telegram, чтобы выполнить это действие.');
 }
 if(options.body instanceof FormData)return uploadImage(path,options.body,options.signal);
 const body=typeof options.body==='string'?JSON.parse(options.body):options.body??null;
 return callGateway(path,method,body,options.signal);
}

const fileCache=new Map<string,Promise<string>>();
const fileUrls=new Set<string>();
window.addEventListener('pagehide',event=>{
 if(event.persisted)return;
 for(const url of fileUrls)URL.revokeObjectURL(url);
 fileUrls.clear();fileCache.clear();
});
export function resolveFile(source:string):Promise<string>{
 if(!source.startsWith('tgfile:'))return Promise.resolve(source);
 const cached=fileCache.get(source);if(cached)return cached;
 const filePath='/files/'+encodeURIComponent(source.slice(7));
 const pending=api(filePath).then(async result=>{
  if(!/^image\/(jpeg|png|webp|gif|avif)$/.test(result.type))throw new Error('Изображение недоступно');
  let data:string;
  if(result.chunked===true){
   if(!Number.isInteger(result.chunks)||result.chunks<1||result.chunks>MAX_CHUNKS)throw new Error('Изображение слишком большое');
   const chunks:string[]=[];
   for(let index=0;index<result.chunks;index++){
    const chunk=await api(filePath+'/chunks/'+index);
    if(typeof chunk.data!=='string'||!chunk.data.length||chunk.data.length>CHUNK_LENGTH)throw new Error('Не удалось прочитать изображение');
    chunks.push(chunk.data);
   }
   data=chunks.join('');
  }else{if(typeof result.data!=='string'||!result.data.length||result.data.length>CHUNK_LENGTH*MAX_CHUNKS)throw new Error('Изображение недоступно');data=result.data;}
  const decoded=atob(data);
  const bytes=new Uint8Array(decoded.length);
  for(let i=0;i<decoded.length;i++)bytes[i]=decoded.charCodeAt(i);
  const url=URL.createObjectURL(new Blob([bytes],{type:result.type}));
  fileUrls.add(url);return url;
 }).catch(error=>{fileCache.delete(source);throw error;});
 fileCache.set(source,pending);return pending;
}
