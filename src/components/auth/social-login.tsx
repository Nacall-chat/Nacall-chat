'use client';
import {useEffect,useState} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';

import {enabledProviders,oauthError,oauthRedirect,type SocialProvider} from '@/lib/oauth';

// Entrar/criar conta com Google ou Facebook (OAuth do Supabase Auth). As regras ficam em src/lib/oauth.ts.
const LABEL:Record<SocialProvider,string>={google:'Google',facebook:'Facebook'};
function GoogleMark(){return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>;}
function FacebookMark(){return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path fill="currentColor" d="M13.5 22v-8h2.7l.4-3.2h-3.1V8.8c0-.9.3-1.6 1.6-1.6h1.7V4.3c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.3H7.4V14h2.7v8h3.4z"/></svg>;}

export function SocialLogin({db,mode}:{db:SupabaseClient;mode:'login'|'signup'}){
 const[providers,setProviders]=useState<SocialProvider[]>([]);
 const[busy,setBusy]=useState<SocialProvider|null>(null);
 const[error,setError]=useState('');
 useEffect(()=>{setProviders(enabledProviders(process.env.NEXT_PUBLIC_OAUTH_PROVIDERS));setError(oauthError(window.location)??'');},[]);
 if(!providers.length)return null;
 async function go(provider:SocialProvider){
  setBusy(provider);setError('');
  const{error:failure}=await db.auth.signInWithOAuth({provider,options:{redirectTo:oauthRedirect(window.location),...(provider==='facebook'?{scopes:'email'}:{})}});
  if(failure){setBusy(null);setError('Não deu para abrir o login agora. Tente de novo em instantes.');}
  // Sem erro, o navegador sai para a tela do Google/Facebook e volta já logado.
 }
 const verb=mode==='signup'?'Criar conta':'Entrar';
 return <div className="social-login">
  {providers.map(p=><button key={p} type="button" className={`social-button ${p}`} disabled={!!busy} onClick={()=>void go(p)}>{p==='google'?<GoogleMark/>:<FacebookMark/>}<span>{busy===p?'Abrindo…':`${verb} com ${LABEL[p]}`}</span></button>)}
  {error&&<p className="form-feedback bad" role="alert">{error}</p>}
  <div className="social-divider" role="separator"><span>{mode==='signup'?'ou crie com email':'ou entre com usuário ou email'}</span></div>
 </div>;
}
