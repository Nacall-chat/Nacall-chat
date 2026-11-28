'use client';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import type {SupabaseClient} from '@supabase/supabase-js';
import {ArrowLeft,ArrowRight,Sparkles,X} from 'lucide-react';
import {avisoDate,avisosKey,fetchAvisos,parseAvisosRead,withRead,type Aviso} from '@/lib/avisos';
import {OPEN_EVENT,READ_EVENT,clampSlide,nextLabel,pendingNovidades} from '@/lib/novidades';

// Janela "Novidades": abre sozinha quando há novidade no ar (tabela product_updates) que a pessoa ainda não viu.
// O conteúdo vem do banco, então cada feature nova aparece aqui sem mudar o código. Fechar marca como vistas
// (a mesma lista do sino). O sino reabre a janela numa novidade pelo evento OPEN_EVENT.
function readList(userId:string){try{return parseAvisosRead(localStorage.getItem(avisosKey(userId)));}catch{return [];}}
function saveRead(userId:string,ids:string[]){try{localStorage.setItem(avisosKey(userId),JSON.stringify(withRead(readList(userId),ids)));}catch{/* sem armazenamento */}window.dispatchEvent(new Event(READ_EVENT));}

export function WhatsNew({db,userId,accountCreatedAt}:{db:SupabaseClient;userId:string;accountCreatedAt?:string}){
 const[slides,setSlides]=useState<Aviso[]>([]);
 const[index,setIndex]=useState(0);
 const live=useRef<Aviso[]>([]);
 const dialog=useRef<HTMLDivElement>(null);
 const open=slides.length>0;
 const total=slides.length;
 const last=index===total-1;
 // Ao entrar e quando a aba volta ao foco: busca as novidades e abre se houver alguma não vista.
 useEffect(()=>{
  let alive=true;
  const load=()=>void fetchAvisos(db).then(list=>{
   if(!alive)return;live.current=list;
   setSlides(current=>{if(current.length)return current;const pending=pendingNovidades(list,readList(userId),accountCreatedAt);if(pending.length)setIndex(0);return pending;});
  });
  const visible=()=>{if(document.visibilityState==='visible')load();};
  load();document.addEventListener('visibilitychange',visible);
  return()=>{alive=false;document.removeEventListener('visibilitychange',visible);};
 },[db,userId,accountCreatedAt]);
 // Sino: "Ver em destaque" abre a janela com as novidades no ar, começando pela escolhida.
 useEffect(()=>{
  const reopen=(e:Event)=>{const id=(e as CustomEvent<{id?:string}>).detail?.id;const list=[...live.current].sort((a,b)=>a.date.localeCompare(b.date));if(!list.length)return;setSlides(list);setIndex(Math.max(0,list.findIndex(a=>a.id===id)));};
  window.addEventListener(OPEN_EVENT,reopen);return()=>window.removeEventListener(OPEN_EVENT,reopen);
 },[]);
 const close=()=>{saveRead(userId,slides.map(s=>s.id));setSlides([]);setIndex(0);};
 const go=(to:number)=>setIndex(clampSlide(to,total));
 useEffect(()=>{
  if(!open)return;
  const previous=document.activeElement as HTMLElement|null;
  dialog.current?.querySelector<HTMLElement>('[data-next]')?.focus();
  const onKey=(e:KeyboardEvent)=>{
   if(e.key==='Escape'){e.preventDefault();close();}
   else if(e.key==='ArrowRight'){e.preventDefault();setIndex(i=>clampSlide(i+1,total));}
   else if(e.key==='ArrowLeft'){e.preventDefault();setIndex(i=>clampSlide(i-1,total));}
   else if(e.key==='Tab'){ // mantém o foco dentro da janela
    const items=[...(dialog.current?.querySelectorAll<HTMLElement>('button:not([disabled])')??[])];
    if(!items.length)return;
    const first=items[0],end=items[items.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();end.focus();}
    else if(!e.shiftKey&&document.activeElement===end){e.preventDefault();first.focus();}
   }
  };
  document.addEventListener('keydown',onKey);
  return()=>{document.removeEventListener('keydown',onKey);previous?.focus?.();};
 },[open,total]); // eslint-disable-line react-hooks/exhaustive-deps
 if(!open)return null;
 const slide=slides[clampSlide(index,total)];
 return createPortal(<div className="whatsnew-overlay" role="presentation" onPointerDown={e=>{if(e.target===e.currentTarget)close();}}>
  <div className="whatsnew" role="dialog" aria-modal="true" aria-labelledby="whatsnew-title" ref={dialog}>
   <header className="whatsnew-head"><span className="eyebrow">NOVIDADE{total>1?` · ${index+1} DE ${total}`:''}</span>
    <button type="button" className="icon-button whatsnew-x" aria-label="Fechar novidades" onClick={close}><X size={19}/></button></header>
   <div className="whatsnew-slide" key={slide.id} aria-live="polite">
    <div className="whatsnew-badge" aria-hidden="true"><Sparkles size={28}/></div>
    <h2 id="whatsnew-title">{slide.title}</h2>
    <p className="muted">{slide.text}</p>
    <small className="whatsnew-date">{avisoDate(slide.date)}</small>
   </div>
   <footer className="whatsnew-foot">
    {total>1?<button type="button" disabled={index===0} onClick={()=>go(index-1)}><ArrowLeft size={16}/>Voltar</button>:<span/>}
    {total>1&&<div className="whatsnew-dots" role="group" aria-label="Ir para uma novidade">{slides.map((s,i)=><button type="button" key={s.id} className={i===index?'on':''} aria-label={`Novidade ${i+1}: ${s.title}`} aria-current={i===index} onClick={()=>go(i)}/>)}</div>}
    <button type="button" className="primary" data-next onClick={()=>last?close():go(index+1)}>{last?'Bora':nextLabel(index,total)}{!last&&<ArrowRight size={16}/>}</button>
   </footer>
  </div>
 </div>,document.body);
}
