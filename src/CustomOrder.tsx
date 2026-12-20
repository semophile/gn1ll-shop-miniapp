import StoreImage from './StoreImage';
import { useEffect, useRef, useState } from 'react';
import './custom-order.css';

type Props = { api: (path: string, options?: RequestInit) => Promise<any>; products: Array<{id:string;title:string;images:string[];is_demo?:boolean}>; onBackToCatalog:()=>void; initialModelId?:string };
type Reference = {id:string;path?:string;url:string;loading:boolean;error?:string};
const kindLabel = { brand:'Дизайн ГНИЛЬ', custom:'Индивидуальный дизайн' };
function feedback(success=false) { try {const tg=window.Telegram?.WebApp;if(tg?.initData&&tg.isVersionAtLeast?.('6.1')) {if(success)tg.HapticFeedback?.notificationOccurred('success');else tg.HapticFeedback?.selectionChanged();}}catch{/* optional platform API */} }

export default function CustomOrder({api,products,onBackToCatalog,initialModelId=''}:Props) {
  const [type,setType]=useState<'brand'|'custom'>('brand');
  const [fields,setFields]=useState({waist:'',length:'',height:'',hips:'',modelId:initialModelId,modelText:'',description:'',contact:(()=>{const user=window.Telegram?.WebApp.initDataUnsafe?.user as {username?:string}|undefined;return user?.username?'@'+user.username:'';})()});
  const [references,setReferences]=useState<Reference[]>([]);
  const [errors,setErrors]=useState<Record<string,string>>({});
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [success,setSuccess]=useState<{id:string}|null>(null);
  const requestId=useRef(crypto.randomUUID());
  const lock=useRef(false);
  const summary=useRef<HTMLDivElement>(null);
  const fileInput=useRef<HTMLInputElement>(null);
  const liveRefs=useRef<Reference[]>([]);
  useEffect(()=>()=>{liveRefs.current.forEach(r=>URL.revokeObjectURL(r.url));},[]);
  const isTelegram=Boolean(window.Telegram?.WebApp.initData);
  const images=['/assets/custom-workshop.webp',...Array.from(new Set(products.filter(p=>!p.is_demo).flatMap(p=>p.images))).slice(0,3)];
  const collage=images.length===4;
  const editing=()=>{requestId.current=crypto.randomUUID();setError('');};
  const change=(key:keyof typeof fields,value:string)=>{editing();setFields(f=>({...f,[key]:value}));setErrors(e=>({...e,[key]:''}));};
  const updateRefs=(next:Reference[])=>{liveRefs.current=next;setReferences(next);};
  async function upload(files:FileList|null) {
    if(!files)return;
    const selected=Array.from(files);
    if(selected.length+liveRefs.current.length>4){setError('Можно добавить до 4 референсов.');return;}
    if(selected.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>5*1024*1024)){setError('Референсы: JPG, PNG или WebP, не больше 5 МБ каждый.');return;}
    editing();
    const pending=selected.map(f=>({id:crypto.randomUUID(),url:URL.createObjectURL(f),loading:true}));
    updateRefs([...liveRefs.current,...pending]);
    await Promise.all(selected.map(async(file,index)=>{const id=pending[index].id;try{const data=new FormData();data.append('image',file);const result=await api('/orders/upload',{method:'POST',body:data});if(!liveRefs.current.some(r=>r.id===id)){void api('/orders/upload',{method:'DELETE',body:JSON.stringify({path:result.path})}).catch(()=>{});return;}updateRefs(liveRefs.current.map(r=>r.id===id?{...r,path:result.path,loading:false}:r));}catch(e){updateRefs(liveRefs.current.map(r=>r.id===id?{...r,loading:false,error:e instanceof Error?e.message:'Не удалось загрузить'}:r));}}));
  }
  function removeReference(id:string){editing();const ref=liveRefs.current.find(r=>r.id===id);if(ref)URL.revokeObjectURL(ref.url);updateRefs(liveRefs.current.filter(r=>r.id!==id));if(ref?.path)void api('/orders/upload',{method:'DELETE',body:JSON.stringify({path:ref.path})}).catch(()=>{});}
  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();if(lock.current)return;
    const next:Record<string,string>={};
    for(const [key,label,min,max,required] of [['waist','Укажи полуобхват талии',20,100,true],['length','Укажи длину',50,150,true],['height','Рост',100,230,false],['hips','Обхват бёдер',50,200,false]] as const){const raw=fields[key].trim();const number=Number(raw.replace(',','.'));if((required&&!raw)||(raw&&(!Number.isFinite(number)||number<min||number>max)))next[key]=`${label}: от ${min} до ${max} см.`;}
    if(type==='brand'&&!fields.modelId&&!fields.modelText.trim())next.modelText='Выбери модель или укажи её название / ссылку.';
    if(type==='custom'&&!fields.description.trim())next.description='Расскажи, что хочешь сшить.';
    if(!/^(?:@?|https:\/\/t\.me\/)[A-Za-z][A-Za-z0-9_]{4,31}\/?$/.test(fields.contact.trim()))next.contact='Укажи Telegram username, например @username.';
    if(type==='custom'&&references.some(r=>r.error||r.loading))next.references='Дождись загрузки или удали референсы с ошибкой.';
    setErrors(next);setError('');
    if(Object.keys(next).length){requestAnimationFrame(()=>summary.current?.focus());return;}
    if(!isTelegram){setError('Открой магазин через Telegram-бота, чтобы отправить заявку.');return;}
    lock.current=true;setBusy(true);
    const num=(s:string)=>s.trim()?Number(s.replace(',','.')):null;
    try {const result=await api('/orders',{method:'POST',body:JSON.stringify({requestId:requestId.current,type,waist:num(fields.waist),length:num(fields.length),height:num(fields.height),hips:num(fields.hips),modelId:type==='brand'?(fields.modelId||null):null,modelText:type==='brand'?fields.modelText.trim():'',description:type==='custom'?fields.description.trim():'',contact:/^(?:@|https:\/\/)/.test(fields.contact.trim())?fields.contact.trim():'@'+fields.contact.trim(),referencePaths:type==='custom'?references.map(r=>r.path):[]})});setSuccess(result.order);feedback(true);window.scrollTo({top:0,behavior:'smooth'});}catch(e){setError(e instanceof Error?e.message:'Не удалось отправить заявку. Попробуй ещё раз.');}finally{lock.current=false;setBusy(false);}
  }
  if(success)return <section className="custom-order co-success"><span className="co-kicker">CUSTOM ORDER / RECEIVED</span><span className="co-success-check" aria-hidden="true">✓</span><h1>ЗАЯВКА<br/>ОТПРАВЛЕНА</h1><p>Мы свяжемся с тобой в Telegram для уточнения деталей, стоимости и сроков.</p><small>ID заявки: {success.id}</small><button type="button" className="co-submit" onClick={onBackToCatalog}>Вернуться в каталог ↗</button></section>;
  const field=(key:'waist'|'length'|'height'|'hips',label:string,placeholder:string,required=false)=><label className="co-field" htmlFor={'co-'+key}><span>{label}{required?' *':''}</span><input id={'co-'+key} inputMode="decimal" value={fields[key]} placeholder={placeholder} maxLength={6} required={required} aria-invalid={!!errors[key]} aria-describedby={errors[key]?'co-error-'+key:undefined} onChange={e=>change(key,e.target.value)}/>{errors[key]&&<small className="co-field-error" id={'co-error-'+key}>{errors[key]}</small>}</label>;
  return <section className="custom-order">
    <div className="co-masthead"><strong>ГНИЛЬ™</strong><span>CUSTOM ORDER</span></div>
    <div className={'co-editorial '+(collage?'co-collage':'')}>{(collage?images:images.slice(0,1)).map((src,i)=><StoreImage key={src} src={src} alt={i===0?'Пошив изделия ГНИЛЬ в мастерской':'Работа из коллекции ГНИЛЬ'} loading={i?'lazy':'eager'}/>)}</div>
    <div className="co-intro"><span className="co-kicker">MADE FOR YOU / 01</span><h1>ПОШИВ НА ЗАКАЗ</h1><p>Выбери один из дизайнов ГНИЛЬ или предложи собственный. Изделие создаётся по индивидуальным параметрам.</p><small>Стоимость рассчитывается индивидуально</small></div>
    <form onSubmit={submit} noValidate>
      <fieldset disabled={busy} className="co-form-body">
        <section className="co-section"><h2><span>01</span>ТИП ЗАКАЗА</h2><div className="co-types">{(['brand','custom'] as const).map(value=><button type="button" key={value} className={'co-type '+(type===value?'selected':'')} aria-pressed={type===value} onClick={()=>{editing();setType(value);setErrors({});feedback();}}><span className="co-type-marker" aria-hidden="true">{type===value?'✓':'+'}</span><strong>{kindLabel[value]}</strong><small>{value==='brand'?'Повтор одной из моделей бренда':'Новая модель по твоим референсам'}</small></button>)}</div></section>
        <section className="co-section"><h2><span>02</span>ТВОИ ПАРАМЕТРЫ</h2><div className="co-fields">{field('waist','Полуобхват талии, см','38',true)}{field('length','Желаемая длина, см','108',true)}{field('height','Рост, см','180')}{field('hips','Обхват бёдер, см','96')}</div><p className="co-help">Измеряй талию по поясу изделия, лежащего ровно. Рост и бёдра — по желанию.</p></section>
        <section className="co-section"><h2><span>03</span>{type==='brand'?'МОДЕЛЬ ИЗ КОЛЛЕКЦИИ':'ТВОЙ ДИЗАЙН'}</h2>{type==='brand'?<>
          <label className="co-field" htmlFor="co-model"><span>Выбрать модель из каталога</span><select id="co-model" value={fields.modelId} onChange={e=>change('modelId',e.target.value)}><option value="">Выбери модель</option>{products.filter(p=>!p.is_demo).map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
          <label className="co-field co-spaced" htmlFor="co-model-text"><span>Или ссылка / название модели</span><input id="co-model-text" value={fields.modelText} maxLength={500} placeholder="Название или ссылка на пост" onChange={e=>change('modelText',e.target.value)} aria-invalid={!!errors.modelText} aria-describedby={errors.modelText?"co-error-model":undefined}/>{errors.modelText&&<small id="co-error-model" className="co-field-error">{errors.modelText}</small>}</label>
        </>:<>
          <label className="co-field" htmlFor="co-description"><span>Описание / пожелания *</span><textarea id="co-description" value={fields.description} maxLength={4000} placeholder="Силуэт, ткань, детали — расскажи о своей идее" rows={4} onChange={e=>change('description',e.target.value)} aria-invalid={!!errors.description} aria-describedby={errors.description?"co-error-description":undefined}/>{errors.description&&<small id="co-error-description" className="co-field-error">{errors.description}</small>}</label>
          <div className="co-reference-list">{references.map(r=><div className="co-reference" key={r.id}><StoreImage src={r.url} alt="Загруженный референс"/><button type="button" aria-label="Удалить референс" onClick={()=>removeReference(r.id)}>×</button>{r.loading&&<span role="status">Загрузка…</span>}{r.error&&<span className="co-reference-error" title={r.error}>Ошибка загрузки</span>}</div>)}</div>
          <input className="co-file" ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e=>{void upload(e.target.files);e.target.value='';}}/>
          <button type="button" className="co-upload" disabled={references.length>=4||!isTelegram} onClick={()=>fileInput.current?.click()}>+ Добавить референсы <span>{references.length}/4</span></button><p className="co-help">JPG, PNG, WebP · до 5 МБ каждый{!isTelegram?' · Загрузка доступна в Telegram':''}</p>{errors.references&&<p className="co-field-error">{errors.references}</p>}
        </>}</section>
        <section className="co-section"><h2><span>04</span>НА СВЯЗИ</h2><label className="co-field" htmlFor="co-contact"><span>Telegram для связи *</span><input id="co-contact" autoComplete="username" value={fields.contact} placeholder="@username" maxLength={33} onChange={e=>change('contact',e.target.value)} aria-invalid={!!errors.contact} aria-describedby={errors.contact?"co-error-contact":undefined}/>{errors.contact&&<small id="co-error-contact" className="co-field-error">{errors.contact}</small>}</label></section>
        <section className="co-summary"><h2>ИТОГО <span>MADE TO ORDER</span></h2><strong>{kindLabel[type]}</strong><p>{fields.waist||'—'} см по поясу / {fields.length||'—'} см длина</p><small>Стоимость рассчитывается после согласования дизайна</small></section>
        {Object.values(errors).some(Boolean)&&<div className="co-error" tabIndex={-1} ref={summary} role="alert">Проверь отмеченные поля — заявка ещё не отправлена.</div>}
        {error&&<p className="co-error" role="alert">{error}</p>}
        {!isTelegram&&<p className="co-browser-hint">Заполнить форму можно здесь. Для отправки открой магазин в <a href="https://t.me/GN1LLBOT">Telegram ↗</a></p>}
        <button className="co-submit" type="submit" disabled={busy||references.some(r=>r.loading)||!isTelegram}>{busy?'ОТПРАВЛЯЕМ…':'ОТПРАВИТЬ ЗАЯВКУ ↗'}</button>
      </fieldset>
    </form>
  </section>;
}
