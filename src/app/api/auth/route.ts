import { authSchema } from '@/lib/auth-schema';
import { usernameKey } from '@/lib/validation';
import { adminClient, allow, anonClient, classifyMailError, clientIp, emailAlreadyRegistered, emailStatus, logAuthFailure, reply, resolveEmail, serverEnv, usernameTakenByOther } from '@/lib/server/auth-server';
export const runtime = 'nodejs';
const wrong = 'Usuário/email ou senha não conferem.';
const tooMany = 'Muitas tentativas. Dá uma pausa de alguns minutos e tenta de novo.';
const emailExists = 'Esse email já tem uma conta. Entre com ela ou recupere a senha.';
/** O Supabase recusou o CAPTCHA (token ausente, vencido ou reutilizado). */
const captchaFailed = 'Confirme que você não é um robô e tente de novo.';
const mailDown = 'Não conseguimos enviar o email agora. Tente de novo em alguns minutos; se continuar, avise a equipe.';
/** Falha do Supabase ao disparar um email. O motivo vai para o log do servidor; a pessoa nunca fica com um "enviado" falso. */
function mailFailure(action: string, error: { status?: number; code?: string }, other: string) {
  if (error.code === 'captcha_failed') return reply({ error: captchaFailed, code: 'captcha_failed' }, 400);
  logAuthFailure(action, error);
  const kind = classifyMailError(error);
  if (kind === 'rate') return reply({ error: 'Aguarde um minuto antes de pedir outro código.', code: 'rate_limited' }, 429);
  if (kind === 'delivery') return reply({ error: mailDown, code: 'mail_failed' }, 503);
  return reply({ error: other }, 400);
}
export async function POST(request: Request) {
  const env = serverEnv();
  if (!env) return reply({ error: 'O login ainda não está configurado no servidor.' }, 503);
  const origin = request.headers.get('origin');
  if (origin) { try { const source = new URL(origin); const host = request.headers.get('host') ?? new URL(request.url).host; if (!['http:', 'https:'].includes(source.protocol) || source.host !== host) return reply({ error: 'Origem não permitida.' }, 403); } catch { return reply({ error: 'Origem não permitida.' }, 403); } }
  let raw = '';
  try { const reader = request.body?.getReader(); if (!reader) return reply({ error: 'Formulário vazio.' }, 400); let size = 0; const decoder = new TextDecoder(); for (;;) { const part = await reader.read(); if (part.done) break; size += part.value.byteLength; if (size > 8192) { await reader.cancel(); return reply({ error: 'Formulário muito grande.' }, 413); } raw += decoder.decode(part.value, { stream: true }); } raw += decoder.decode(); } catch { return reply({ error: 'Não foi possível ler o formulário.' }, 400); }
  const parsed = authSchema.safeParse((() => { try { return JSON.parse(raw); } catch { return null; } })());
  if (!parsed.success) return reply({ error: parsed.error.issues[0]?.message ?? 'Confira os campos.' }, 400);
  const input = parsed.data, admin = adminClient(env), ip = clientIp(request);
  try {
    if (!(await allow(admin, env.secret, 'ip', ip, 60, 300))) return reply({ error: tooMany }, 429);
    switch (input.action) {
      case 'signup': {
        if (!(await allow(admin, env.secret, 'signup', ip, 5, 600))) return reply({ error: tooMany }, 429);
        await admin.rpc('purge_unconfirmed_accounts'); // libera nicks de cadastros abandonados há mais de um dia
        const taken = await admin.from('profiles').select('id').eq('username_key', usernameKey(input.username)).maybeSingle();
        if (taken.error) return reply({ error: 'Não foi possível consultar o nome de usuário.' }, 503);
        if (taken.data) {
          // O nick pode ser do próprio dono deste email: conta já criada ou cadastro que ficou sem confirmar.
          const owner = (await admin.auth.admin.getUserById(taken.data.id)).data.user;
          if (!owner || owner.email?.toLowerCase() !== input.email) return reply({ error: 'Esse usuário já está na party. Escolha outro nome.', code: 'username_taken' }, 409);
          if (owner.email_confirmed_at) return reply({ error: emailExists, code: 'email_exists' }, 409);
          // Cadastro pendente do mesmo email e usuário: refazer o cadastro reenvia o código em vez de travar a pessoa.
        }
        // O Supabase cria a conta e envia o código. Com a confirmação ligada, um email que já tem conta volta como usuário sem identidades.
        const { data, error } = await anonClient(env).auth.signUp({ email: input.email, password: input.password, options: { data: { username: input.username, display_name: input.displayName }, captchaToken: input.captchaToken } });
        if (error) {
          if (error.code === 'weak_password') return reply({ error: 'Essa senha é fraca demais. Escolha outra.' }, 400);
          return mailFailure('signup', error, 'Não foi possível criar a conta agora. Tente novamente em instantes.');
        }
        if (emailAlreadyRegistered(data.user)) return reply({ error: emailExists, code: 'email_exists' }, 409);
        return reply({ ok: true, email: input.email });
      }
      case 'verify': {
        // Checagem de código de 6 dígitos: o limite fica por email (de propósito). Por IP, quem tem muitos IPs poderia chutar o código.
        if (!(await allow(admin, env.secret, 'verify', input.email, 6, 600))) return reply({ error: tooMany }, 429);
        const { error } = await anonClient(env).auth.verifyOtp({ email: input.email, token: input.code, type: 'signup' });
        if (error) return reply({ error: 'Código inválido ou expirado. Confira os 6 dígitos ou peça um novo.' }, 400);
        return reply({ ok: true });
      }
      case 'resend': {
        if (!(await allow(admin, env.secret, 'resend-ip', `${ip}|${input.email}`, 3, 600))) return reply({ error: 'Muitos pedidos de código. Aguarde alguns minutos.' }, 429);
        if (!(await allow(admin, env.secret, 'resend', input.email, 10, 600))) return reply({ error: 'Muitos pedidos de código. Aguarde alguns minutos.' }, 429);
        const { error } = await anonClient(env).auth.resend({ type: 'signup', email: input.email, options: { captchaToken: input.captchaToken } });
        if (error) return mailFailure('resend', error, 'Não foi possível reenviar o código agora. Tente novamente em instantes.');
        return reply({ ok: true });
      }
      case 'login': {
        // Auditoria (login travado por terceiros): o limite apertado é por IP + usuário, então quem erra trava só a si mesmo.
        // O teto por conta é alto e só recebe quem passou do primeiro limite: travar a conta de alguém exige ~10 IPs, não 11 pedidos.
        // A conta é contada uma vez só: entrar com o email ou com o nick soma no mesmo limite (antes eram dois, e o teto real
        // por conta ficava em 200). O limite geral por IP (60 a cada 5 min, acima) já barra quem tenta muito antes desta consulta.
        const email = await resolveEmail(admin, input.identifier);
        const account = email ?? input.identifier;
        if (!(await allow(admin, env.secret, 'login-ip', `${ip}|${account}`, 10, 600))) return reply({ error: tooMany }, 429);
        if (!(await allow(admin, env.secret, 'login', account, 100, 600))) return reply({ error: tooMany }, 429);
        if (!email) return reply({ error: wrong }, 401);
        const { data, error } = await anonClient(env).auth.signInWithPassword({ email, password: input.password, options: { captchaToken: input.captchaToken } });
        if (error?.code === 'captcha_failed') return reply({ error: captchaFailed, code: 'captcha_failed' }, 400);
        // email_not_confirmed só aparece com a senha correta, então não revela contas a quem não tem a senha.
        if (error?.code === 'email_not_confirmed') return reply({ error: 'Falta confirmar seu email com o código que enviamos.', needsVerification: true, email }, 403);
        if (error || !data.session) return reply({ error: wrong }, 401);
        return reply({ session: { access_token: data.session.access_token, refresh_token: data.session.refresh_token } });
      }
      case 'check': {
        // Aviso ao vivo no cadastro: o usuário e o email já têm conta? (decisão de produto: revelar, ver docs/funcionalidades/AUTH.md)
        if (!(await allow(admin, env.secret, 'check', ip, 40, 300))) return reply({ error: tooMany }, 429);
        return reply({
          ...(input.username !== undefined ? { usernameTaken: await usernameTakenByOther(admin, input.username, input.email) } : {}),
          ...(input.email !== undefined ? { emailTaken: (await emailStatus(admin, input.email)) === 'confirmed' } : {}),
        });
      }
      case 'recover': {
        if (!(await allow(admin, env.secret, 'recover-ip', `${ip}|${input.email}`, 3, 600))) return reply({ error: 'Muitos pedidos de recuperação. Aguarde alguns minutos.' }, 429);
        if (!(await allow(admin, env.secret, 'recover', input.email, 10, 600))) return reply({ error: 'Muitos pedidos de recuperação. Aguarde alguns minutos.' }, 429);
        // Só envia o código se existe conta com o email; senão avisa (decisão de produto: revelar, ver docs/funcionalidades/AUTH.md).
        if ((await emailStatus(admin, input.email)) === 'none') return reply({ error: 'Não existe uma conta com esse email.', code: 'email_not_found' }, 404);
        // Uma falha de envio (SMTP recusado, limite) não pode virar "enviado".
        const { error } = await anonClient(env).auth.resetPasswordForEmail(input.email, { captchaToken: input.captchaToken });
        if (error) return mailFailure('recover', error, 'Não foi possível enviar o código agora. Tente novamente em instantes.');
        return reply({ ok: true });
      }
      case 'recover-confirm': {
        if (!(await allow(admin, env.secret, 'recover-confirm', input.email, 6, 600))) return reply({ error: tooMany }, 429);
        const client = anonClient(env);
        const { data, error } = await client.auth.verifyOtp({ email: input.email, token: input.code, type: 'recovery' });
        if (error || !data.session) return reply({ error: 'Código inválido ou expirado. Peça um novo código de recuperação.' }, 400);
        const updated = await client.auth.updateUser({ password: input.password });
        if (updated.error) return reply({ error: updated.error.code === 'weak_password' ? 'Essa senha é fraca demais. Escolha outra.' : 'Não foi possível atualizar a senha. Tente de novo.' }, 400);
        await admin.auth.admin.signOut(data.session.access_token, 'global').catch(() => undefined); // derruba sessões antigas
        return reply({ ok: true });
      }
    }
  } catch (error) {
    console.error(`[auth] erro inesperado: ${(error as { message?: string } | null)?.message ?? 'desconhecido'}`);
    return reply({ error: 'O banco precisa da atualização de segurança do NACALL. Avise a equipe.' }, 503);
  }
}
