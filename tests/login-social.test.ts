import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { enabledProviders, needsNick, oauthError, oauthRedirect, provisionalUsername } from '../src/lib/oauth';

const src = (path: string) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('login social: só aparecem os provedores ligados no ambiente', () => {
  assert.deepEqual(enabledProviders(undefined), []);
  assert.deepEqual(enabledProviders(''), []);
  assert.deepEqual(enabledProviders('google'), ['google']);
  assert.deepEqual(enabledProviders(' Facebook , Google ,github'), ['google'], 'só o Google existe');
});

test('login social: volta para a mesma página, mantém o convite e nunca para /login', () => {
  assert.equal(oauthRedirect({ origin: 'https://nacall-hml.vercel.app', pathname: '/', search: '' }), 'https://nacall-hml.vercel.app/');
  assert.equal(oauthRedirect({ origin: 'https://www.nacall.site', pathname: '/login', search: '' }), 'https://www.nacall.site/');
  assert.equal(oauthRedirect({ origin: 'https://x.app', pathname: '/', search: '?invite=c542ebce-a57d&utm=1' }), 'https://x.app/?invite=c542ebce-a57d');
});

test('login social: erro do provedor vira mensagem simples; sem erro, nada', () => {
  assert.equal(oauthError({ search: '', hash: '' }), null);
  assert.match(oauthError({ search: '?error=access_denied', hash: '' }) ?? '', /cancelado/);
  assert.match(oauthError({ search: '', hash: '#error=server_error&error_description=x' }) ?? '', /Não deu para entrar/);
});

test('login social: só quem entrou pelo Google e ainda não escolheu o nick vê a tela do nick', () => {
  assert.equal(needsNick({ app_metadata: { provider: 'google' }, user_metadata: {} }), true);
  assert.equal(needsNick({ app_metadata: { provider: 'google' }, user_metadata: { nick_chosen: false } }), true);
  assert.equal(needsNick({ app_metadata: { provider: 'facebook' }, user_metadata: {} }), false, 'Facebook saiu');
  assert.equal(needsNick({ app_metadata: { provider: 'google' }, user_metadata: { nick_chosen: true } }), false);
  assert.equal(needsNick({ app_metadata: { provider: 'email' }, user_metadata: {} }), false);
  assert.equal(needsNick({}), false);
  assert.ok(provisionalUsername.test('u_0123456789abcdef0123'));
  assert.ok(!provisionalUsername.test('cupinchabr'));
});

test('login social: telas ligadas no app (botões no login/cadastro, nick depois do email pendente)', async () => {
  const auth = await src('src/components/auth/auth.tsx');
  assert.match(auth, /\(mode==='login'\|\|mode==='signup'\)&&<SocialLogin db=\{db\} mode=\{mode\}\/>/);
  const app = await src('src/components/shell/app.tsx');
  assert.ok(app.indexOf('needsEmailUpdate(session.user)') < app.indexOf('needsNick(session.user)'), 'o email pendente vem antes do nick');
  assert.ok(app.indexOf('needsNick(session.user)') < app.indexOf('<Workspace'), 'o nick vem antes do app');
  const social = await src('src/components/auth/social-login.tsx');
  assert.match(social, /signInWithOAuth\(\{provider,options:\{redirectTo:oauthRedirect\(window\.location\)/);
  assert.doesNotMatch(social, /facebook/i, 'sem Facebook');
  const layout = await src('src/app/layout.tsx');
  assert.ok(layout.indexOf("import '@/styles/social-login.css'") < layout.indexOf("import '@/styles/theme-fixes.css'"), 'theme-fixes continua por último');
});

test('login social: a conta do Google nasce com nick provisório e o nome do provedor', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key, raw_user_meta_data jsonb default '{}');
      create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;
      create table public.profiles(id uuid primary key, username text not null, display_name text not null);`);
    await db.exec(await src('supabase/migrations/202611290002_login_social.sql'));
    await db.exec('create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user()');
    const google = '11111111-1111-4111-8111-111111111111', facebook = '22222222-2222-4222-8222-222222222222', email = '33333333-3333-4333-8333-333333333333', vazio = '44444444-4444-4444-8444-444444444444';
    await db.query(`insert into auth.users(id,raw_user_meta_data) values
      ($1,'{"full_name":"Gustavo Martins","name":"Gustavo Martins","email":"g@gmail.com","avatar_url":"https://lh3.googleusercontent.com/a"}'),
      ($2,'{"name":"Gu Face"}'),
      ($3,'{"username":"cupinchabr","display_name":"Cupincha"}'),
      ($4,'{}')`, [google, facebook, email, vazio]);
    const rows = (await db.query<{ id: string; username: string; display_name: string }>('select id,username,display_name from public.profiles')).rows;
    const by = (id: string) => rows.find(r => r.id === id)!;
    assert.equal(by(google).display_name, 'Gustavo Martins');
    assert.ok(provisionalUsername.test(by(google).username), 'nick provisório até a pessoa escolher');
    assert.equal(by(facebook).display_name, 'Gu Face');
    assert.deepEqual([by(email).username, by(email).display_name], ['cupinchabr', 'Cupincha'], 'cadastro por email não muda');
    assert.equal(by(vazio).display_name, 'Jogador novo');
  } finally {
    await db.close();
  }
});
