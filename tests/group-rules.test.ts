import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assignableRoles, canManageMember, groupAccess, inviteStatus, inviteUrl, memberRank, newInvite, nextRolePosition, OWNER_RANK } from '../src/lib/group-rules';
import type { MemberRole, ServerRole } from '../src/lib/types';

const S = 'server-1', OWNER = 'dono', MOD = 'mod', VIP = 'vip', NOVO = 'novo';
const server = { owner_id: OWNER };
const role = (id: string, position: number, permissions: string[] = []): ServerRole => ({ id, server_id: S, name: id, color: '#8FE3B0', position, permissions });
const roles = [role('admin', 30, ['manage_roles', 'manage_invites']), role('vip', 10)];
const assignments: MemberRole[] = [{ server_id: S, user_id: MOD, role_id: 'admin' }, { server_id: S, user_id: VIP, role_id: 'vip' }];

test('regras do grupo: hierarquia e permissões iguais às do banco', () => {
  assert.equal(memberRank(server, OWNER, roles, assignments), OWNER_RANK);
  assert.equal(memberRank(server, MOD, roles, assignments), 30);
  assert.equal(memberRank(server, NOVO, roles, assignments), 0, 'sem cargo é @todos');
  const mod = groupAccess(server, MOD, roles, assignments);
  assert.equal(mod.can('manage_roles'), true);
  assert.equal(mod.can('manage_group'), false);
  assert.equal(groupAccess(server, OWNER, roles, assignments).can('manage_group'), true, 'o dono pode tudo');
  assert.deepEqual(assignableRoles(roles, 30).map(r => r.id), ['vip'], 'só cargos abaixo do meu');
  assert.equal(canManageMember(server, MOD, VIP, 30, roles, assignments), true);
  assert.equal(canManageMember(server, MOD, OWNER, 30, roles, assignments), false, 'ninguém mexe no dono');
  assert.equal(canManageMember(server, MOD, MOD, 30, roles, assignments), false, 'quem não é dono não se dá cargo');
  assert.equal(canManageMember(server, OWNER, OWNER, OWNER_RANK, roles, assignments), true, 'o dono pode se dar cargo');
  assert.equal(nextRolePosition(roles, OWNER_RANK), 31);
  assert.equal(nextRolePosition(roles, 30), 29, 'nunca passa do meu cargo');
});

test('regras do grupo: convites', () => {
  const now = new Date('2026-11-29T12:00:00Z');
  assert.equal(inviteStatus({ code: 'a', expires_at: '2026-11-28T00:00:00Z', max_uses: null, uses: 0 }, now), 'Expirado');
  assert.equal(inviteStatus({ code: 'a', expires_at: '2026-12-28T00:00:00Z', max_uses: 3, uses: 3 }, now), 'Limite atingido');
  assert.equal(inviteStatus({ code: 'a', expires_at: '2026-12-28T00:00:00Z', max_uses: null, uses: 9 }, now), 'Convite ativo');
  assert.equal(inviteUrl('https://nacall-hml.vercel.app/', 'c542'), 'https://nacall-hml.vercel.app/?invite=c542');
  assert.deepEqual(newInvite(S, 7, '', now.getTime()), { server_id: S, expires_at: '2026-12-06T12:00:00.000Z', max_uses: null });
  assert.equal(newInvite(S, 1, '10', now.getTime()).max_uses, 10);
  assert.throws(() => newInvite(S, 1, '0'), /1 a 10\.000/);
});

test('app: o menu do grupo abre as configurações na aba certa e a tela usa as mesmas funções do banco', async () => {
  const drawer = await readFile(new URL('../apps/mobile/src/features/nav/drawer-panel.tsx', import.meta.url), 'utf8');
  assert.match(drawer, /serverMenuItems\(target, me, can\)/, 'o menu agora mostra convidar, configurações, canal e cargos');
  assert.match(drawer, /invite: 'invites', settings: 'profile', 'create-channel': 'channels', roles: 'roles'/);
  const screen = await readFile(new URL('../apps/mobile/src/app/(app)/servers/[id]/settings.tsx', import.meta.url), 'utf8');
  for (const rpc of ['save_server_role', 'assign_server_role']) assert.match(screen, new RegExp(`rpc\\('${rpc}'`));
  assert.match(screen, /from\('invites'\)\.insert\(newInvite\(/);
  assert.match(screen, /Share\.share\(/, 'convite sai pelo compartilhar do celular');
});
