import type { MemberRole, Server, ServerRole } from './types';

/**
 * Regras das configurações do grupo (cargos, membros e convites) que não dependem de tela.
 * São as mesmas do banco (has_server_permission, save_server_role, assign_server_role) e da tela do site
 * (src/components/social/group-settings.tsx); o app do celular usa daqui. O banco continua sendo a trava de verdade:
 * isto só evita mostrar botão que daria erro.
 */
export type Invite = { code: string; expires_at: string; max_uses: number | null; uses: number };

export const OWNER_RANK = 1000;

/** Cargos de uma pessoa no grupo, do mais alto para o mais baixo. */
export function rolesOf(userId: string, roles: ServerRole[], assignments: MemberRole[]): ServerRole[] {
  return roles.filter(r => assignments.some(a => a.user_id === userId && a.role_id === r.id)).sort((a, b) => b.position - a.position);
}

/** Posição de alguém na hierarquia: o dono fica no topo (1000); quem não tem cargo fica em 0 (@todos). */
export function memberRank(server: Pick<Server, 'owner_id'>, userId: string, roles: ServerRole[], assignments: MemberRole[]): number {
  if (server.owner_id === userId) return OWNER_RANK;
  return Math.max(0, ...rolesOf(userId, roles, assignments).map(r => r.position));
}

/** O que eu posso fazer no grupo: dono pode tudo; os outros somam as permissões dos cargos. */
export function groupAccess(server: Pick<Server, 'owner_id'>, me: string, roles: ServerRole[], assignments: MemberRole[]) {
  const owner = server.owner_id === me;
  const mine = rolesOf(me, roles, assignments);
  const rank = memberRank(server, me, roles, assignments);
  const can = (permission: string) => owner || mine.some(r => r.permissions.includes(permission));
  return { owner, rank, can };
}

/** Posso mexer nos cargos de alguém? Só abaixo do meu maior cargo; o dono também pode dar cargo a si mesmo. */
export function canManageMember(server: Pick<Server, 'owner_id'>, me: string, memberId: string, myRank: number, roles: ServerRole[], assignments: MemberRole[]): boolean {
  if (memberId === me && server.owner_id === me) return true;
  return memberRank(server, memberId, roles, assignments) < myRank;
}

/** Cargos que eu consigo dar, criar ou editar: só os abaixo do meu maior cargo. */
export const assignableRoles = (roles: ServerRole[], myRank: number) => roles.filter(r => r.position < myRank);

/** Prioridade sugerida para um cargo novo: logo acima do mais alto que existe, sem passar do meu. */
export function nextRolePosition(roles: ServerRole[], myRank: number): number {
  return Math.max(1, Math.min(myRank - 1, Math.max(0, ...roles.map(r => r.position)) + 1));
}

/** Situação do convite, com o mesmo texto do site. */
export function inviteStatus(invite: Invite, now = new Date()): 'Expirado' | 'Limite atingido' | 'Convite ativo' {
  if (invite.expires_at <= now.toISOString()) return 'Expirado';
  if (invite.max_uses && invite.uses >= invite.max_uses) return 'Limite atingido';
  return 'Convite ativo';
}

/** "3/10 entradas · até 05/12/2026" */
export const inviteDetail = (invite: Invite) => `${invite.uses}${invite.max_uses ? `/${invite.max_uses}` : ''} entradas · até ${new Date(invite.expires_at).toLocaleDateString('pt-BR')}`;

/** Link do convite no site (quem abre vê o grupo e entra com um toque depois do login). */
export const inviteUrl = (siteOrigin: string, code: string) => `${siteOrigin.replace(/\/+$/, '')}/?invite=${code}`;

/** Validade e limite do convite novo (os mesmos limites do site: 1, 7 ou 30 dias; até 10.000 entradas). */
export function newInvite(serverId: string, days: 1 | 7 | 30, maxUses: string, now = Date.now()) {
  const limit = maxUses.trim() ? Number(maxUses) : null;
  if (limit !== null && (!Number.isInteger(limit) || limit < 1 || limit > 10000)) throw new Error('O limite de entradas vai de 1 a 10.000 (ou deixe vazio para sem limite).');
  return { server_id: serverId, expires_at: new Date(now + days * 86400000).toISOString(), max_uses: limit };
}

/** Cores prontas para cargo (o celular não tem seletor de cor como o navegador). */
export const ROLE_COLORS = ['#8FE3B0', '#5BC0EB', '#9B8CFF', '#FF8FB1', '#FFB86B', '#FFE066', '#FF6B6B', '#C9D1D9'] as const;
