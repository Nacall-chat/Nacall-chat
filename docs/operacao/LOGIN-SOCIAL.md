# Entrar com Google e Facebook

O login e o cadastro mostram os botões **"Entrar com Google"** e **"Entrar com Facebook"** acima do formulário de usuário e senha.

- **Código:** `src/components/auth/social-login.tsx`, `src/components/auth/nick-setup.tsx` e `src/lib/oauth.ts`.
- **Banco:** a migration `202611290002_login_social.sql`.
- **Testes:** `tests/login-social.test.ts`.

## Como funciona

1. A pessoa clica no botão. O Supabase Auth leva para o Google ou para o Facebook:
   - **Google:** abre a tela "Escolha uma conta" com os Gmails do navegador.
   - **Facebook:** se a pessoa já está logada no navegador, só pergunta "Continuar como …?". Se não está, pede email/telefone e senha do Facebook.
2. Ela volta para o NACALL já logada. Um `?invite=` que estivesse na URL continua lá.
3. **Na primeira vez**, o perfil nasce com um nick provisório (`u_…`) e o nome que veio do provedor. Antes de entrar no app, a tela **"Agora escolhe seu nick"** pede o nick. Depois de salvar, o app marca `user_metadata.nick_chosen` e não pergunta de novo.
4. Se o email do Google ou do Facebook já tiver uma conta no NACALL, o Supabase liga a identidade nova à conta existente. A pessoa entra na mesma conta, e quem já tem nick não vê a tela do nick.

Os botões **só aparecem** para os provedores listados em `NEXT_PUBLIC_OAUTH_PROVIDERS`. Sem essa variável, nada muda na tela, o que mantém o deploy seguro antes de os provedores estarem ligados.

## Configuração (uma vez por ambiente: HML e PRD)

Estes passos são feitos pela pessoa dona das contas. Nunca coloque segredos no repositório nem no chat.

1. **Google Cloud Console → APIs e serviços → Credenciais → Criar ID do cliente OAuth** (tipo "Aplicativo da Web").
   - URI de redirecionamento autorizado: `https://<ref-do-projeto>.supabase.co/auth/v1/callback`.
     - HML: `vpqutlhziliiilrrkqll`.
     - PRD: `cjtcumnymflxfdhdqtdn`.
   - Na tela de consentimento OAuth, use o nome "NACALL" e os escopos `email`, `profile` e `openid`.
2. **Meta for Developers → Criar app → Login do Facebook**.
   - URI de redirecionamento OAuth válido: o mesmo `…/auth/v1/callback`.
   - Permissões: `email` e `public_profile`.
   - Deixe o app em modo **Ativo** (em "Desenvolvimento" só entram as contas de teste do app).
3. **Supabase → Authentication → Sign In / Providers**: ligue **Google** e **Facebook** e cole o Client ID e o Client Secret de cada um.
4. **Supabase → Authentication → URL Configuration**:
   - Site URL do ambiente.
   - Em Redirect URLs, as URLs do site:
     - HML: `https://nacall-hml.vercel.app/**`;
     - PRD: `https://www.nacall.site/**` e `https://nacall.vercel.app/**`.
5. **Vercel**, no projeto do ambiente: `NEXT_PUBLIC_OAUTH_PROVIDERS=google,facebook`. Como é `NEXT_PUBLIC_`, entra no build, então refaça o deploy depois de mudar.
6. **Ordem para PRD:**
   1. aplique a migration `202611290002_login_social.sql` antes do deploy;
   2. ligue os provedores;
   3. só então coloque a variável na Vercel.

## Como testar no HML

- Login → "Entrar com Google" → escolher a conta → voltar logado → tela do nick → escolher → app.
- Cancelar na tela do Google: volta para o login com "Login cancelado".
- Entrar com o Google de um email que já tem conta: entra na mesma conta, sem a tela do nick.
- Facebook com e sem sessão do Facebook no navegador.
