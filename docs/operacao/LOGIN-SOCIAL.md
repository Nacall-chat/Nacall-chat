# Entrar com Google

O login e o cadastro mostram o botão **"Entrar com Google"** (ou "Criar conta com Google") acima do formulário de usuário e senha. O login pelo Facebook chegou a ser feito no PR #153 e foi retirado: não está mais no app.

- **Código:** `src/components/auth/social-login.tsx`, `src/components/auth/nick-setup.tsx` e `src/lib/oauth.ts`.
- **Banco:** migration `202611290002_login_social.sql`.
- **Testes:** `tests/login-social.test.ts`.

## Como funciona

1. A pessoa clica no botão. O Supabase Auth abre a tela "Escolha uma conta" do Google, com os Gmails do navegador.
2. Ela volta para o NACALL já logada. Um `?invite=` que estivesse na URL é mantido.
3. **Na primeira vez**, o perfil nasce com um nick provisório (`u_…`) e o nome que veio do Google. Antes de entrar no app, a tela **"Agora escolhe seu nick"** pede o nick. Depois de salvar, o app marca `user_metadata.nick_chosen` e não pergunta mais.
4. Se o Gmail já tiver conta no NACALL, o Supabase liga o Google à conta existente: a pessoa entra na mesma conta, sem a tela do nick.

O botão **só aparece** se `NEXT_PUBLIC_OAUTH_PROVIDERS` contiver `google`. Sem essa variável, nada muda na tela.

## Configuração (uma vez por ambiente: HML e PRD)

Os segredos são cadastrados pela pessoa dona das contas. Nunca coloque segredos no repositório nem no chat.

1. **Google Cloud Console → APIs e serviços → Credenciais → Criar ID do cliente OAuth**, do tipo "Aplicativo da Web".
   - **URIs de redirecionamento autorizados:**
     - `https://vpqutlhziliiilrrkqll.supabase.co/auth/v1/callback` (HML)
     - `https://cjtcumnymflxfdhdqtdn.supabase.co/auth/v1/callback` (PRD)
   - **Tela de permissão OAuth:**
     - tipo Externo, nome "NACALL";
     - escopos `email`, `profile` e `openid`;
     - app **publicado**: em "Teste", só os testadores entram.
2. **Supabase → Authentication → Sign In / Providers → Google**: ligue e cole o Client ID e o Client Secret.
3. **Supabase → Authentication → URL Configuration:**
   - **Site URL:** o endereço do site, sem `/**`.
   - **Redirect URLs:**
     - HML: `https://nacall-hml.vercel.app/**`
     - PRD: `https://www.nacall.site/**`
4. **Vercel**, no projeto do ambiente: `NEXT_PUBLIC_OAUTH_PROVIDERS=google`. A variável entra no build, então publique de novo depois de mudar.
5. **Ordem para PRD:**
   1. aplique a migration `202611290002_login_social.sql` antes do deploy;
   2. ligue o Google no Supabase;
   3. só então coloque a variável na Vercel.

## Como testar no HML

- **Fluxo completo:** Login → "Entrar com Google" → escolher a conta → voltar logado → tela do nick → escolher o nick → app.
- **Cancelar** na tela do Google: volta para o login com a mensagem "Login cancelado".
- **Gmail que já tem conta:** entra na mesma conta, sem a tela do nick.
