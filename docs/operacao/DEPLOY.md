# Deploy: Homologação e Produção

```
feat/* → PR para release → workflow Site: Verificar + Preview (Vercel, backend de HML)
merge em release → Site: Verificar → HML (nacall-hml.vercel.app) → novidade no sino de HML
PR release → main (merge commit) → Site: Verificar (nada é publicado ainda)
merge em main → Site: Verificar → PRD (nacall.vercel.app) → novidades no sino de PRD
```

## Aprovação

Há dois momentos separados:

A aprovação da produção é o **merge do PR `release` → `main`**: só mescle depois de testado em homologação e com o "ok" de quem revisa. Use **"Create a merge commit"** (nunca squash), para `release` e `main` não divergirem e gerarem conflitos. **Mesclar publica em produção** (o workflow Site verifica e, passando, sobe o PRD).

Migrations de banco e variáveis novas precisam estar aplicadas em produção **antes** de mesclar.

## Ambientes

| Ambiente | Branch | Quem publica | Projeto Vercel | Supabase | LiveKit |
| --- | --- | --- | --- | --- | --- |
| Feature (preview) | `feat/*` | Vercel (integração Git) | `nacall-hml`, deploy Preview | HML | HML |
| Homologação | `release` | Workflow Site (GitHub Actions) | `nacall-hml` | `nacall-hml` | `nacall-hml` |
| Produção | `main` | Workflow Site (GitHub Actions), no merge na `main` | `nacall-prd` | `nacall-prd` | `nacall-prd` |

As regras de "Ignored Build Step" de cada projeto decidem quem constrói o quê:
- `nacall-prd` ignora todos os builds do Git: só o workflow Site publica nele.
- `nacall-hml` ignora `release` e `main` (o workflow Site publica a `release`) e constrói as demais branches como Preview.

As variáveis de ambiente de produção existem **somente** no ambiente Production do `nacall-prd`. Nunca cadastre credenciais de produção em Preview nem em `nacall-hml`.

## Workflows do repositório

São três, um por produto. Cada um verifica primeiro e, passando, publica: `release` vai para HML e `main` para PRD.

| Nome na aba Actions | Arquivo | Quando roda | O que faz |
| --- | --- | --- | --- |
| **Site** | `site.yml` | Todo PR (menos os que só mexem em `apps/mobile` ou `apps/desktop`), push em `release` ou `main`, e o botão **Run workflow** | Verificar (typecheck, testes e build) → HML (`release`) ou PRD (`main`) → novidade no sino daquele ambiente |
| **Desktop** | `desktop.yml` | PR e push que mexem em `apps/desktop/**`, ou manualmente | Verificar (sintaxe e testes) e compilar o `.exe`; na `main`, publica o instalador |
| **Mobile** | `mobile.yml` | PR e push que mexem em `apps/mobile/**` (ou nos arquivos do site que o app usa), ou manualmente | Verificar (tipos, lint, testes e bundle); na `release`, compila e publica o APK de teste |

Os comandos usam o nome do arquivo (por exemplo `gh run list --workflow site.yml`).

## Site (`.github/workflows/site.yml`)

| Etapa | Quando | O que faz |
| --- | --- | --- |
| Verificar | todo PR, push em `release` ou `main`, Run workflow | typecheck, testes e build |
| HML | push na `release` **ou** Run workflow com a branch `release`, depois de Verificar | publica o commit no projeto `nacall-hml` |
| PRD | push na `main` (merge do PR `release` → `main`) **ou** Run workflow com a branch `main`, depois de Verificar | envia a `main` para o `nacall-prd`, que constrói na Vercel com as variáveis de produção |
| Novidade no sino | depois do HML ou do PRD | publica a novidade dos PRs que entraram (`docs/funcionalidades/NOVIDADES.md`); nunca deixa o run vermelho |

**Produção:** sobe sozinha quando o PR `release` → `main` é mesclado e o Verificar passa. O job PRD só começa na branch `main` (em qualquer outra ele é pulado, e a conferência dentro dele é uma segunda trava). Para publicar de novo sem mudar nada (por exemplo depois de cadastrar uma variável `NEXT_PUBLIC_*`): GitHub → **Actions** → **Site** → **Run workflow** → em "Use workflow from" escolha **`main`**. Depois, confira o deploy em https://nacall.vercel.app.

**Como subir o HML à mão** (por exemplo depois de uma falha por limite da Vercel): na mesma tela, em "Use workflow from" escolha **`release`** → **Run workflow**. Só o job HML roda. Outra opção é reexecutar o run do último push (`gh run rerun <id> --failed`).

Se faltarem as credenciais de uma etapa, ela falha com uma mensagem clara e nada é publicado.

## Fluxo

1. Crie uma branch `feat/...` ou `hotfix/...` a partir de `release` e abra PR para `release`. A CI verifica e a Vercel publica um Preview.
2. Após o merge em `release`, o workflow Site verifica e publica em https://nacall-hml.vercel.app. Testem lá, o quanto precisarem.
3. Quando quiserem publicar, abram PR `release` → `main` e mesclem com merge commit.
4. O workflow Site verifica e publica a produção sozinho; confirmem o site.
5. Hotfix urgente: mesmo caminho, com branch `hotfix/...` direto para `release`, sem pular a homologação.

## Migrations de banco

A migration precisa estar aplicada no Supabase do ambiente **antes** de o código que a usa ser publicado nele. Migrations devem ser aditivas. Ordem: aplicar em HML → mesclar na `release` → testar → aplicar em PRD → mesclar na `main` → Run workflow.

Cuidado com migrations que apagam dados: `202611030002_auth_seguranca.sql` apaga contas com email `@accounts.nacall.invalid`. Em produção, onde essas contas são de pessoas reais, **aplique antes `202611170001_preservar_contas_antigas.sql`**, que as converte para o email real em vez de apagá-las (detalhes em `docs/funcionalidades/AUTH.md`). Em produção: **antes do deploy**, `202611180001` (nick livre; o código consulta `username_key`) e `202611180003` (`email_status`, usada pelo cadastro e pelo "esqueci a senha"); ambas aditivas. **Depois do deploy**, para as contas antigas: `202611170001` (converte para o email real) → `202611180002` (marca `email_pending`, enquanto `account_emails` ainda existe) → restante de `202611030002` (remove as tabelas antigas). Antes de aplicar qualquer migration em PRD, olhe o que ela apaga ou altera no banco de produção e confirme com quem decide.

## Configuração

Secrets do GitHub (Settings → Secrets and variables → Actions), usados pelas etapas HML e PRD:

| Nome | Valor |
| --- | --- |
| `HML_VERCEL_TOKEN` | Token da conta da empresa (vercel.com/account/tokens), escopo do time |
| `HML_VERCEL_ORG_ID` | `orgId` do time da Vercel |
| `HML_VERCEL_PROJECT_ID` | `projectId` do projeto `nacall-hml` |
| `PRD_VERCEL_ORG_ID` | `orgId` do time da Vercel (o mesmo do HML) |
| `PRD_VERCEL_PROJECT_ID` | `projectId` do projeto `nacall-prd` |
| `PRD_VERCEL_TOKEN` (opcional) | Token só da produção; se ausente, a etapa PRD usa `HML_VERCEL_TOKEN` (o escopo é o time inteiro) |

Variáveis de cada projeto na Vercel: as seis de `.env.example`. No Supabase de produção, em Authentication, mantenha Email ligado, "Confirm email" desligado e o Site URL em `https://nacall.vercel.app`.

## Rollback

Na Vercel, abra o projeto `nacall-prd` → Deployments e use **Instant Rollback** no deploy anterior (é imediato). Para voltar o código, reverta o merge na `main` por PR e aperte **Run workflow** de novo.

## Limites

O repositório é privado no plano Free do GitHub, que não oferece proteção de branch nem aprovação obrigatória de ambientes. Como o merge na `main` publica em produção, quem tem acesso de escrita na `main` publica; quem é administrador também consegue alterar os workflows ou publicar pela Vercel CLI. Combinem que mudanças em `.github/workflows` e o PR `release` → `main` passam pela revisão do outro. O GitHub Team (US$ 4 por usuário por mês) permitiria exigir revisão aprovada no PR e aprovação obrigatória antes do PRD.

## APK do app Android na landing

O botão "Download Android" da landing baixa `/downloads/nacall-android.apk`. O arquivo **não fica no Git**: antes do deploy (HML e PRD), o workflow Site baixa o APK da **pré-release mais recente gerada de um commit que já está na branch publicada** (`release` no HML, `main` no PRD) cujo nome de tag começa com `mobile-teste-`. APK gerado em branch que ainda não entrou é ignorado (achado da auditoria Cloudflare: antes ia o mais novo de qualquer branch) (gerada pelo workflow "Mobile") e o copia para `public/downloads/`. Se não houver pré-release, o passo só avisa e o deploy segue normalmente (o botão fica sem arquivo).

- O APK é gerado sozinho quando uma mudança do app mobile entra na `release` (ou pelo Run workflow do "Mobile"). Para o site passar a oferecê-lo, publique de novo o Site (HML pelo próximo merge na `release` ou Run workflow na `release`; PRD pelo merge na `main`).
- É um APK de **teste**: aponta para a homologação e é assinado com a chave de depuração. Uma versão assinada para as lojas substitui este fluxo depois.

## Segurança da esteira (ações no GitHub, fora do código)

Achados da auditoria Cloudflare que dependem de configuração, não de código:

1. **Secrets de produção presos à `main`.** O job PRD usa `environment: production`. Para valer de verdade:
   - GitHub → Settings → Environments → `production`: **Required reviewers** (quem aprova a produção) e **Deployment branches** = só `main`.
   - Mova `PRD_VERCEL_TOKEN`, `PRD_VERCEL_ORG_ID` e `PRD_VERCEL_PROJECT_ID` de *Repository secrets* para os secrets **do ambiente** `production` e apague os do repositório.
   - Sem isso, qualquer workflow de qualquer branch do repositório consegue ler o token de produção (a checagem `refs/heads/main` dentro do próprio workflow pode ser apagada numa branch).
2. **APK assinado com chave própria.** O `mobile.yml` assina o APK com a chave de depuração do template (pública). Antes de distribuir para usuários reais, gere uma keystore de release, guarde-a como secret e configure a assinatura no build. Nunca coloque a keystore no Git.
3. **Supabase Auth:** confira em Authentication → Providers → Email se **Secure email change** está como a equipe decidiu (hoje `docs/funcionalidades/AUTH.md` pede desligado) e se o projeto usa **Confirm email** ligado no HML; esses dois pontos ficaram como "precisa validação" na auditoria.
4. **Login direto no Supabase Auth (CAPTCHA).** A chave pública do site permite chamar `…supabase.co/auth/v1/token` direto, sem passar pelos limites de `/api/auth` (confirmado no teste ao vivo do HML em 22/11/2026). O app já manda o token do Cloudflare Turnstile em login, cadastro, reenvio, recuperação, troca de senha, desativar 2FA e troca de email (`src/hooks/use-captcha.tsx`); o servidor só repassa ao Supabase, que confere. Para ligar, **nesta ordem**:
   1. Cloudflare → Turnstile → *Add site* com os domínios `nacall.site`, `nacall.vercel.app` e `nacall-hml.vercel.app` (modo **Managed**). Guarde a *Site key* (pública) e a *Secret key*.
   2. Vercel: cadastre `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (a Site key) em HML e em PRD e publique de novo. Sem o passo 3 nada muda para o usuário; com a chave, o widget aparece só quando o Cloudflare desconfia.
   3. Supabase → Authentication → **Attack Protection** → *Enable Captcha protection* → Turnstile + a *Secret key*. **Só depois do passo 2 estar no ar**: a partir daqui login sem token é recusado (`captcha_failed`).
   - **Atenção, app mobile:** ele ainda não mostra CAPTCHA e aponta para o HML. Ligue o passo 3 **só no `nacall-prd`** até o mobile ganhar suporte (precisa de `react-native-webview` e de um APK novo); no Supabase de HML o login pelo celular pararia.
   - Também em Authentication → **Rate Limits**: reduzir "Sign-ups and sign-ins" por IP. **Leaked password protection** (planos pagos) recusa senhas vazadas.
5. **Content-Security-Policy.** `next.config.ts` aplica só as regras que não quebram nada (`object-src`, `base-uri`, `form-action`, `frame-ancestors`) e manda a política completa em `Content-Security-Policy-Report-Only`. Abra o console do navegador no `.app` usando call, música, figurinhas e pagamento: se não aparecer nenhum aviso "Content Security Policy" por alguns dias, troque o report-only pela política aplicada.

## App do Windows na landing

O instalador (~110 MB) fica no repositório **público** `Nacall-chat/nacall-downloads`, só de downloads: o repositório do código é privado e servir o `.exe` pela Vercel gastaria a cota de banda. O workflow "Desktop" compila e, **a partir da `main`**, publica uma release lá com `NACALL-Setup-x64.exe` (nome fixo) e o `.sha256`. O botão "Download Windows" usa o link `https://github.com/Nacall-chat/nacall-downloads/releases/latest/download/NACALL-Setup-x64.exe`, que sempre pega a versão mais nova.

Para ligar (uma vez só, nesta ordem):
1. GitHub → **New repository** em `Nacall-chat`: nome `nacall-downloads`, **Public**, marcando *Add a README* (a release precisa de pelo menos um commit).
2. GitHub → Settings (da sua conta) → Developer settings → **Fine-grained tokens** → *Generate new token*: Resource owner `Nacall-chat`, *Only select repositories* → `nacall-downloads`, Permissions → **Contents: Read and write**. Copie o token.
3. Repositório do código → Settings → Environments → `production` → *Add secret*: nome **`DOWNLOADS_TOKEN`**, valor = o token. (Nunca cole o token em chat, issue ou commit.)
4. Actions → **Desktop** → *Run workflow* na branch **`main`**. Ao terminar, confira a release em `https://github.com/Nacall-chat/nacall-downloads/releases`.
5. Vercel → projeto de produção (e de HML, se quiser testar lá) → Environment Variables: **`NEXT_PUBLIC_WINDOWS_DOWNLOAD_URL`** = `https://github.com/Nacall-chat/nacall-downloads/releases/latest/download/NACALL-Setup-x64.exe`. Publique de novo (Run workflow do Site): o botão sai de "Em breve" e passa a baixar.

Depois disso, cada mudança em `apps/desktop/` que chega na `main` publica uma versão nova sozinha. O instalador ainda **não tem assinatura digital**: o Windows mostra "O Windows protegeu o computador" (a landing explica como continuar). Para tirar o aviso é preciso um certificado de assinatura de código (EV ou OV), cadastrado como secret.
