// Regras do login com Google/Facebook que não dependem de React (testadas em tests/login-social.test.ts).
export type SocialProvider = 'google' | 'facebook';
const KNOWN: SocialProvider[] = ['google', 'facebook'];

// Só mostra o botão dos provedores listados em NEXT_PUBLIC_OAUTH_PROVIDERS (ex.: "google,facebook"),
// para nunca oferecer um provedor que ainda não foi ligado no Supabase daquele ambiente.
export function enabledProviders(raw: string | undefined): SocialProvider[] {
  const wanted = (raw ?? '').split(',').map(p => p.trim().toLowerCase());
  return KNOWN.filter(p => wanted.includes(p));
}

// Volta para a mesma página (mantendo ?invite=...), mas nunca para /login, que manda quem já tem sessão para a home.
export function oauthRedirect(loc: { origin: string; pathname: string; search: string }): string {
  const path = loc.pathname.startsWith('/login') ? '/' : loc.pathname;
  const invite = new URLSearchParams(loc.search).get('invite');
  return `${loc.origin}${path}${invite ? `?invite=${encodeURIComponent(invite)}` : ''}`;
}

// O Supabase devolve o erro do provedor na URL (ex.: a pessoa cancelou na tela do Google).
export function oauthError(loc: { search: string; hash: string }): string | null {
  const params = new URLSearchParams(loc.search);
  const hash = new URLSearchParams(loc.hash.replace(/^#/, ''));
  const code = params.get('error') ?? hash.get('error');
  if (!code) return null;
  if (code === 'access_denied') return 'Login cancelado. Pode tentar de novo quando quiser.';
  return 'Não deu para entrar com essa conta agora. Tente de novo ou use usuário e senha.';
}

// Primeiro acesso pelo Google/Facebook: precisa escolher o nick (o perfil nasce com um provisório "u_...").
// Quem cria conta com email/senha nunca cai aqui.
type NickUser = { app_metadata?: Record<string, unknown> | null; user_metadata?: Record<string, unknown> | null };
export function needsNick(user: NickUser): boolean {
  return KNOWN.includes(String(user.app_metadata?.provider ?? '') as SocialProvider) && user.user_metadata?.nick_chosen !== true;
}
export const provisionalUsername = /^u_[0-9a-f]{20}$/;
