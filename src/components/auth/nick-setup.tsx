'use client';
import {useEffect,useState,type FormEvent} from 'react';
import type {SupabaseClient,User} from '@supabase/supabase-js';
import {ArrowRight,ShieldCheck} from 'lucide-react';
import {Brand} from '@/components/shell/brand';
import {needsNick,provisionalUsername} from '@/lib/oauth';
import {errorText,nameSchema,usernameHint,usernamePattern,usernameSchema} from '@/lib/validation';

// Primeiro acesso de quem entrou pelo Google ou Facebook: o email já veio confirmado pelo provedor,
// mas o NACALL precisa de um nick (o perfil nasce com um provisório "u_..."). Depois de salvar, marca
// user_metadata.nick_chosen e o app segue. Quem cria conta com email/senha nunca passa por aqui.
const PROVIDER_NAME:Record<string,string>={google:'Google',facebook:'Facebook'};

export function NickSetup({db,user,signOut}:{db:SupabaseClient;user:User;signOut:()=>void}){
 const meta=user.user_metadata??{};
 const provider=PROVIDER_NAME[String(user.app_metadata?.provider)]??'provedor';
 const[username,setUsername]=useState('');
 const[name,setName]=useState(String(meta.full_name??meta.name??'').slice(0,60));
 const[busy,setBusy]=useState(false);const[error,setError]=useState('');
 // Se o perfil já tem um nick de verdade (ex.: conta antiga que ligou o Google depois), só marca e segue.
 useEffect(()=>{let live=true;void db.from('profiles').select('username,display_name').eq('id',user.id).maybeSingle().then(({data})=>{
  if(!live||!data)return;
  if(!provisionalUsername.test(data.username)){void db.auth.updateUser({data:{nick_chosen:true}});return;}
  if(!name&&data.display_name&&data.display_name!=='Jogador novo')setName(data.display_name);
 });return()=>{live=false;};},[db,user.id]); // eslint-disable-line react-hooks/exhaustive-deps
 async function save(e:FormEvent){
  e.preventDefault();setBusy(true);setError('');
  try{
   const update={username:usernameSchema.parse(username),display_name:nameSchema.parse(name)};
   const{error:failure}=await db.from('profiles').update(update).eq('id',user.id);
   if(failure){if(failure.code==='23505')throw new Error('Esse usuário já está na party. Escolha outro nome.');throw failure;}
   const{error:metaError}=await db.auth.updateUser({data:{nick_chosen:true}});if(metaError)throw metaError;
  }catch(failure){setError(errorText(failure));setBusy(false);}
 }
 return <main className="auth-page jacall-auth"><header className="landing-nav"><Brand/></header>
  <div className="nick-setup"><section className="auth-card">
   <div className="nick-who">{typeof meta.avatar_url==='string'&&meta.avatar_url.startsWith('https://')?<img src={meta.avatar_url} alt="" width={48} height={48} referrerPolicy="no-referrer"/>:<span className="nick-initial" aria-hidden="true">{(name||user.email||'?').slice(0,1).toUpperCase()}</span>}
    <div><strong>{name||'Bem-vindo'}</strong><small><ShieldCheck size={13}/> {user.email} · confirmado pelo {provider}</small></div></div>
   <span className="eyebrow">ÚLTIMO PASSO</span><h2>Agora escolhe<br/>seu nick.</h2>
   <p className="muted">É assim que a galera te encontra. O nome que aparece na call veio do {provider}; dá para trocar depois nos ajustes.</p>
   <form onSubmit={save} aria-busy={busy}>
    <label>Usuário<input autoFocus autoComplete="username" required minLength={3} maxLength={24} pattern={usernamePattern.source.slice(1,-1)} title={usernameHint} placeholder="seu_nick" value={username} onChange={e=>setUsername(e.target.value.replace(/\s/g,''))}/><small className="field-hint">{usernameHint}</small></label>
    <label>Como a galera te chama?<input autoComplete="nickname" required minLength={2} maxLength={60} value={name} onChange={e=>setName(e.target.value)} placeholder="Nome que aparece na call"/></label>
    <button className="primary" disabled={busy}>{busy?'Conectando o lobby…':'Bora NACALL'}<ArrowRight size={17}/></button>
   </form>
   {error&&<p className="form-feedback bad" role="alert">{error}</p>}
   <div className="auth-links"><button type="button" className="link" onClick={signOut}>Sair e usar outra conta</button></div>
  </section></div></main>;
}
export {needsNick};
