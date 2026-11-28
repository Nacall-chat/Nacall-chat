# Documentação do NACALL

O `README.md` da raiz explica como rodar o projeto; o `CONTRIBUTING.md`, como contribuir. Aqui fica o resto, separado por assunto.

## Operação (deploy e infraestrutura)
- [operacao/DEPLOY.md](operacao/DEPLOY.md): esteira de homologação (`release`) e produção (`main`).
- [operacao/MIGRACAO.md](operacao/MIGRACAO.md): migração da infraestrutura para a conta da empresa.
- [operacao/CONFIGURATION-STATUS.md](operacao/CONFIGURATION-STATUS.md): estado da configuração dos serviços (sem segredos).

## Funcionalidades
- [funcionalidades/AUTH.md](funcionalidades/AUTH.md): autenticação e segurança da conta.
- [funcionalidades/CHAT-MIDIA.md](funcionalidades/CHAT-MIDIA.md): áudio, emojis e figurinhas no chat.
- [funcionalidades/NOTIFICACOES.md](funcionalidades/NOTIFICACOES.md): balões, mensagens não lidas e sino.
- [funcionalidades/NOVIDADES.md](funcionalidades/NOVIDADES.md): novidades publicadas no sino a partir do PR.
- [funcionalidades/PRESENCA.md](funcionalidades/PRESENCA.md): status de presença e "visto pela última vez".
- [funcionalidades/GLOBAL.md](funcionalidades/GLOBAL.md): identidade e comunidade oficial.
- [funcionalidades/JACALL.md](funcionalidades/JACALL.md): identidade visual JACALL.
- [funcionalidades/ASAAS.md](funcionalidades/ASAAS.md): checkout Asaas.

## Plataformas
- [plataformas/MOBILE.md](plataformas/MOBILE.md): plano do app Android e iOS (`apps/mobile`).
- [plataformas/WINDOWS.md](plataformas/WINDOWS.md): app desktop para Windows (`apps/desktop/`).

## Qualidade
- [qualidade/VERIFICATION.md](qualidade/VERIFICATION.md): evidências de verificação.
- [qualidade/ACCEPTANCE.md](qualidade/ACCEPTANCE.md): aceite manual.

## Onde fica o código
- `src/app`: rotas do Next.js (páginas e `api/`).
- `src/components`: componentes React.
- `src/hooks`: hooks `use-*` do site.
- `src/lib`: regras e utilitários sem interface.
- `src/styles`: CSS global. A ordem da cascata é a dos imports em `src/app/layout.tsx` (`globals.css` primeiro, `jacall.css` sobrescreve os tokens e `theme-fixes.css` por último).
- `scripts`: scripts de manutenção e da CI. `supabase/migrations` e `supabase/rollbacks`: SQL do banco.
