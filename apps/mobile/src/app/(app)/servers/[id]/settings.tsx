import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { Camera, Copy, Hash, Headphones, Link2, Plus, Save, Settings, Share2, Shield, Trash2, Users } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Switch, Text, View } from 'react-native';
import { Avatar, GroupIcon } from '@/components/avatar';
import { Header } from '@/components/header';
import { Body, Eyebrow, Field, Notice, PrimaryButton, Screen } from '@/components/ui';
import { changeGroupIcon, removeGroupIcon, saveGroup } from '@/features/account/images';
import { useSocial } from '@/features/social/social';
import { confirmAction } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import {
  assignableRoles, canManageMember, groupAccess, inviteDetail, inviteStatus, inviteUrl, newInvite, nextRolePosition, rolesOf, ROLE_COLORS, type Invite,
} from '@nacall/core/group-rules';
import { groupPermissions, type Channel, type MemberRole, type Server, type ServerRole } from '@nacall/core/types';
import { errorText } from '@nacall/core/validation';

/** Configurações do grupo no app: as mesmas cinco abas do site (src/components/social/group-settings.tsx). */
const TABS = [
  ['profile', Settings, 'Perfil'],
  ['roles', Shield, 'Cargos'],
  ['members', Users, 'Membros'],
  ['channels', Hash, 'Canais'],
  ['invites', Link2, 'Convites'],
] as const;
type Tab = (typeof TABS)[number][0];
const isTab = (value: unknown): value is Tab => TABS.some(([id]) => id === value);

const siteOrigin = () => (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '') || 'https://www.nacall.site';

export default function GroupSettingsScreen() {
  const { tokens } = useTheme();
  const params = useLocalSearchParams<{ id: string; tab?: string }>();
  const { servers } = useSocial();
  const server = servers.find((s) => s.id === params.id);
  if (!server) {
    return (
      <View style={{ flex: 1, backgroundColor: tokens.bg }}>
        <Header title="Configurações do grupo" />
        <Screen><Body muted>Carregando o grupo…</Body></Screen>
      </View>
    );
  }
  return <GroupSettings key={`${server.id}:${params.tab ?? ''}`} server={server} initialTab={isTab(params.tab) ? params.tab : 'profile'} />;
}

function GroupSettings({ server, initialTab }: { server: Server; initialTab: Tab }) {
  const { tokens } = useTheme();
  const { me, members, channels, profiles, reload } = useSocial();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [roles, setRoles] = useState<ServerRole[]>([]);
  const [assignments, setAssignments] = useState<MemberRole[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const lock = useRef(false);

  const groupMembers = members.filter((m) => m.server_id === server.id).map((m) => m.user_id);
  const groupChannels = channels.filter((c) => c.server_id === server.id);
  const { owner, rank, can } = groupAccess(server, me, roles, assignments);

  const fetchAll = useCallback(async () => {
    const db = supabase!;
    const [r, a, i] = await Promise.all([
      db.from('server_roles').select('*').eq('server_id', server.id).order('position', { ascending: false }),
      db.from('member_roles').select('*').eq('server_id', server.id),
      db.from('invites').select('*').eq('server_id', server.id).order('expires_at', { ascending: false }),
    ]);
    if (r.error) throw r.error;
    if (a.error) throw a.error;
    // sem permissão de convites a lista vem vazia
    return { roles: (r.data ?? []) as ServerRole[], assignments: (a.data ?? []) as MemberRole[], invites: i.error ? [] : ((i.data ?? []) as Invite[]) };
  }, [server.id]);
  const apply = useCallback((data: Awaited<ReturnType<typeof fetchAll>>) => { setRoles(data.roles); setAssignments(data.assignments); setInvites(data.invites); setLoaded(true); }, []);

  useEffect(() => {
    if (!supabase) return;
    let live = true;
    fetchAll().then((data) => { if (live) apply(data); }, (e) => { if (live) setNotice({ text: friendlyError(errorText(e)), error: true }); });
    return () => { live = false; };
  }, [fetchAll, apply]);

  /** Roda uma ação, recarrega tudo e mostra o resultado (uma por vez, como no site). */
  async function run(task: () => Promise<string | null | void>) {
    if (lock.current || !supabase) return;
    lock.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const text = await task();
      apply(await fetchAll());
      await reload();
      if (text) setNotice({ text, error: false });
    } catch (e) {
      setNotice({ text: friendlyError(errorText(e)), error: true });
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  const ctx = { server, me, owner, rank, can, roles, assignments, invites, busy, run, groupMembers, groupChannels, profiles };

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      <Header title={server.name} subtitle="Configurações do grupo" />
      <View style={{ borderBottomWidth: 1, borderBottomColor: tokens.line, backgroundColor: tokens.surface }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs} accessibilityRole="tablist">
          {TABS.map(([id, Icon, label]) => {
            const selected = tab === id;
            return (
              <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected }} onPress={() => { setTab(id); setNotice(null); }}
                style={[styles.tab, { backgroundColor: selected ? tokens.soft : 'transparent', borderColor: selected ? tokens.accent : tokens.line }]}>
                <Icon size={16} color={selected ? tokens.accent : tokens.muted} />
                <Text style={{ color: selected ? tokens.text : tokens.muted, fontWeight: '700', fontSize: 13 }}>{label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <Screen>
        {notice ? <Notice tone={notice.error ? 'error' : 'info'}>{notice.text}</Notice> : null}
        {!loaded ? <Body muted>Carregando configurações…</Body> : (
          <>
            {tab === 'profile' ? <ProfileTab {...ctx} /> : null}
            {tab === 'roles' ? <RolesTab {...ctx} /> : null}
            {tab === 'members' ? <MembersTab {...ctx} /> : null}
            {tab === 'channels' ? <ChannelsTab {...ctx} /> : null}
            {tab === 'invites' ? <InvitesTab {...ctx} /> : null}
          </>
        )}
      </Screen>
    </View>
  );
}

type Ctx = {
  server: Server; me: string; owner: boolean; rank: number; can: (p: string) => boolean; roles: ServerRole[]; assignments: MemberRole[]; invites: Invite[];
  busy: boolean; run: (task: () => Promise<string | null | void>) => Promise<void>; groupMembers: string[]; groupChannels: Channel[];
  profiles: ReturnType<typeof useSocial>['profiles'];
};

function ProfileTab({ server, can, busy, run, groupMembers, groupChannels }: Ctx) {
  const { tokens } = useTheme();
  const [name, setName] = useState(server.name);
  const [description, setDescription] = useState(server.description ?? '');
  const form = { name, description };
  const editable = can('manage_group');
  return (
    <View style={{ gap: space.lg }}>
      <Eyebrow>UMA CARA PARA SUA COMUNIDADE</Eyebrow>
      <View style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.line }]}>
        <GroupIcon server={server} size={56} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ color: tokens.text, fontWeight: '800', fontSize: 16 }}>{name || server.name}</Text>
          <Body muted small>{groupMembers.length} {groupMembers.length === 1 ? 'membro' : 'membros'} · {groupChannels.length} {groupChannels.length === 1 ? 'canal' : 'canais'}</Body>
        </View>
      </View>
      {editable ? (
        <>
          <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
            <Chip label="Trocar foto e salvar" disabled={busy} onPress={() => void run(async () => (supabase && (await changeGroupIcon(supabase, server, form)) ? 'Grupo atualizado. O lobby tá de cara nova.' : null))}>
              <Camera size={15} color={tokens.text} />
            </Chip>
            {server.icon_path ? (
              <Chip label="Remover foto" disabled={busy} onPress={() => void run(async () => { if (supabase) await removeGroupIcon(supabase, server, form); return 'Foto removida.'; })}>
                <Trash2 size={15} color={tokens.text} />
              </Chip>
            ) : null}
          </View>
          <Field label="Nome do grupo" value={name} onChangeText={setName} maxLength={60} />
          <Field label="Descrição" value={description} onChangeText={setDescription} maxLength={500} multiline placeholder="O que junta essa galera?" hint={`${description.length}/500`} />
          <PrimaryButton label={busy ? 'Salvando…' : 'Salvar grupo'} disabled={busy || name.trim().length < 2} onPress={() => void run(async () => { if (supabase) await saveGroup(supabase, server, form); return 'Grupo atualizado. O lobby tá de cara nova.'; })} />
        </>
      ) : (
        <>
          <Body>{server.description || 'Esse grupo ainda não escreveu sua história.'}</Body>
          <Body muted small>A edição é liberada pelo cargo ou pelo proprietário.</Body>
        </>
      )}
    </View>
  );
}

function RolesTab({ server, rank, can, roles, busy, run }: Ctx) {
  const { tokens } = useTheme();
  const [editing, setEditing] = useState<ServerRole | 'new' | null>(null);
  const manage = can('manage_roles');
  const remove = async (role: ServerRole) => {
    if (!(await confirmAction(`Excluir o cargo “${role.name}”?`, 'Os membros perdem apenas esse cargo.', 'Excluir'))) return;
    await run(async () => {
      const { error } = await supabase!.rpc('save_server_role', { s: server.id, r: role.id, role_name: role.name, role_color: role.color, role_position: role.position, role_permissions: role.permissions, remove_role: true });
      if (error) throw error;
      setEditing(null);
      return 'Cargo excluído.';
    });
  };
  return (
    <View style={{ gap: space.md }}>
      <Eyebrow>CARGOS E HIERARQUIA</Eyebrow>
      <Body muted small>Proprietário no topo, cargos por prioridade e @todos na base. As permissões dos cargos se somam. Você só gerencia cargos e pessoas abaixo do seu maior cargo.</Body>
      <Row>
        <Shield size={17} color={tokens.accent} />
        <Text style={[styles.rowTitle, { color: tokens.text }]}>Proprietário</Text>
        <Tag>Topo · todas as permissões</Tag>
      </Row>
      {roles.map((role) => (
        <Row key={role.id}>
          <View style={[styles.dot, { backgroundColor: role.color }]} />
          <Text numberOfLines={1} style={[styles.rowTitle, { color: tokens.text }]}>{role.name}</Text>
          <Tag>Prioridade {role.position}</Tag>
          {manage && role.position < rank ? (
            <>
              <Chip label="Editar" disabled={busy} onPress={() => setEditing(role)} />
              <Pressable accessibilityRole="button" accessibilityLabel={`Excluir cargo ${role.name}`} disabled={busy} hitSlop={8} onPress={() => void remove(role)}>
                <Trash2 size={17} color={tokens.error} />
              </Pressable>
            </>
          ) : null}
        </Row>
      ))}
      <Row>
        <Text style={[styles.rowTitle, { color: tokens.text }]}>@todos</Text>
        <Body muted small>Conversar, entrar nas calls e ouvir música</Body>
      </Row>
      {manage && rank > 1 ? (
        editing ? (
          <RoleForm key={editing === 'new' ? 'new' : editing.id} server={server} role={editing === 'new' ? null : editing} roles={roles} rank={rank} can={can} busy={busy} run={run} done={() => setEditing(null)} />
        ) : (
          <Chip label="Novo cargo" disabled={busy} onPress={() => setEditing('new')}><Plus size={16} color={tokens.text} /></Chip>
        )
      ) : null}
    </View>
  );
}

function RoleForm({ server, role, roles, rank, can, busy, run, done }: { server: Server; role: ServerRole | null; roles: ServerRole[]; rank: number; can: (p: string) => boolean; busy: boolean; run: Ctx['run']; done: () => void }) {
  const { tokens } = useTheme();
  const [name, setName] = useState(role?.name ?? '');
  const [color, setColor] = useState(role?.color ?? ROLE_COLORS[0]);
  const [position, setPosition] = useState(String(role?.position ?? nextRolePosition(roles, rank)));
  const [permissions, setPermissions] = useState<string[]>(role?.permissions ?? []);
  const value = Number(position);
  const issue = name.trim().length < 2 ? 'Dê um nome com pelo menos 2 letras.' : !Number.isInteger(value) || value < 1 || value >= rank ? `A prioridade vai de 1 a ${rank - 1}.` : null;
  return (
    <View style={[styles.form, { borderColor: tokens.line, backgroundColor: tokens.surface }]}>
      <Text style={{ color: tokens.text, fontWeight: '800', fontSize: 15 }}>{role ? `Editar ${role.name}` : 'Criar cargo'}</Text>
      <Field label="Nome do cargo" value={name} onChangeText={setName} maxLength={40} />
      <Text style={{ color: tokens.muted, fontSize: 12, fontWeight: '700' }}>Cor</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {ROLE_COLORS.map((c) => (
          <Pressable key={c} accessibilityRole="radio" accessibilityLabel={`Cor ${c}`} accessibilityState={{ selected: color.toUpperCase() === c }} onPress={() => setColor(c)}
            style={[styles.swatch, { backgroundColor: c, borderColor: color.toUpperCase() === c ? tokens.text : 'transparent' }]} />
        ))}
      </View>
      <Field label="Prioridade (maior fica acima)" value={position} onChangeText={(v) => setPosition(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={4} hint="Use números diferentes, por exemplo 10, 20 e 30, para deixar espaço entre cargos." />
      {groupPermissions.map(([id, label]) => (
        <Toggle key={id} label={label} disabled={!can(id)} value={permissions.includes(id)} onChange={(on) => setPermissions((prev) => (on ? [...prev, id] : prev.filter((p) => p !== id)))} />
      ))}
      {issue ? <Notice tone="error">{issue}</Notice> : null}
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Chip label="Cancelar" disabled={busy} onPress={done} />
        <View style={{ flex: 1 }}>
          <PrimaryButton label={busy ? 'Salvando…' : 'Salvar cargo'} disabled={busy || Boolean(issue)} onPress={() => void run(async () => {
            const { error } = await supabase!.rpc('save_server_role', { s: server.id, r: role?.id ?? null, role_name: name.trim(), role_color: color, role_position: value, role_permissions: permissions });
            if (error) throw error;
            done();
            return 'Cargo salvo. Número maior = cargo mais alto.';
          })} />
        </View>
      </View>
    </View>
  );
}

function MembersTab({ server, me, rank, can, roles, assignments, busy, run, groupMembers, profiles }: Ctx) {
  const { tokens } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const manage = can('manage_roles');
  const giveable = assignableRoles(roles, rank);
  return (
    <View style={{ gap: space.md }}>
      <Eyebrow>QUEM FAZ A RESENHA ACONTECER</Eyebrow>
      {groupMembers.map((id) => {
        const assigned = rolesOf(id, roles, assignments);
        const allowed = manage && canManageMember(server, me, id, rank, roles, assignments);
        return (
          <View key={id} style={[styles.form, { borderColor: tokens.line, backgroundColor: tokens.surface }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <Avatar profile={profiles[id]} size={40} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ color: tokens.text, fontWeight: '800' }}>{profiles[id]?.display_name || 'Membro'}</Text>
                <Text numberOfLines={1} style={{ color: tokens.muted, fontSize: 12 }}>@{profiles[id]?.username ?? '…'}</Text>
              </View>
              {id === server.owner_id ? <Tag>Proprietário</Tag> : null}
            </View>
            {assigned.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {assigned.map((r) => <Tag key={r.id} color={r.color}>{r.name}</Tag>)}
              </View>
            ) : null}
            {allowed ? (
              <>
                <Chip label={open === id ? 'Fechar cargos' : 'Atribuir cargos'} disabled={busy} onPress={() => setOpen(open === id ? null : id)} />
                {open === id ? (giveable.length ? giveable.map((r) => (
                  <Toggle key={r.id} label={r.name} disabled={busy} value={assigned.some((a) => a.id === r.id)} onChange={(on) => void run(async () => {
                    const { error } = await supabase!.rpc('assign_server_role', { s: server.id, member_id: id, r: r.id, assigned: on });
                    if (error) throw error;
                  })} />
                )) : <Body muted small>Crie um cargo primeiro.</Body>) : null}
              </>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function ChannelsTab({ server, can, busy, run, groupChannels }: Ctx) {
  const { tokens } = useTheme();
  const manage = can('manage_channels');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'text' | 'voice'>('text');
  return (
    <View style={{ gap: space.md }}>
      <Eyebrow>CANAIS E CALLS</Eyebrow>
      <Body muted small>Separe os assuntos, junte o squad. Os canais são acessíveis a todos os membros deste grupo.</Body>
      {groupChannels.map((c) => <ChannelRow key={c.id + c.name} channel={c} editable={manage} busy={busy} run={run} />)}
      {manage ? (
        <View style={[styles.form, { borderColor: tokens.line, backgroundColor: tokens.surface }]}>
          <Text style={{ color: tokens.text, fontWeight: '800', fontSize: 15 }}>Criar canal</Text>
          <Field label="Nome" value={name} onChangeText={setName} maxLength={60} />
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            {(['text', 'voice'] as const).map((k) => (
              <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: kind === k }} onPress={() => setKind(k)}
                style={[styles.kind, { borderColor: kind === k ? tokens.accent : tokens.line, backgroundColor: kind === k ? tokens.soft : 'transparent' }]}>
                {k === 'text' ? <Hash size={16} color={tokens.text} /> : <Headphones size={16} color={tokens.text} />}
                <Text style={{ color: tokens.text, fontWeight: '700', fontSize: 13 }}>{k === 'text' ? 'Canal de texto' : 'Sala de voz'}</Text>
              </Pressable>
            ))}
          </View>
          <PrimaryButton label={busy ? 'Criando…' : 'Criar canal'} disabled={busy || name.trim().length < 2} onPress={() => void run(async () => {
            const { error } = await supabase!.from('channels').insert({ server_id: server.id, name: name.trim(), kind });
            if (error) throw error;
            setName('');
            return 'Novo espaço criado. Bora ocupar!';
          })} />
        </View>
      ) : null}
    </View>
  );
}

function ChannelRow({ channel, editable, busy, run }: { channel: Channel; editable: boolean; busy: boolean; run: Ctx['run'] }) {
  const { tokens } = useTheme();
  const [name, setName] = useState(channel.name);
  const changed = name.trim() !== channel.name && name.trim().length >= 2;
  return (
    <View style={[styles.channel, { borderColor: tokens.line, backgroundColor: tokens.surface }]}>
      {channel.kind === 'voice' ? <Headphones size={17} color={tokens.muted} /> : <Hash size={17} color={tokens.muted} />}
      <View style={{ flex: 1 }}>
        <Field label={`Nome de ${channel.name}`} value={name} onChangeText={setName} maxLength={60} editable={editable} />
      </View>
      {editable ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Salvar canal ${channel.name}`} disabled={busy || !changed} hitSlop={8} onPress={() => void run(async () => {
          const { error } = await supabase!.from('channels').update({ name: name.trim() }).eq('id', channel.id);
          if (error) throw error;
          return 'Canal atualizado.';
        })} style={{ opacity: busy || !changed ? 0.4 : 1, paddingTop: 18 }}>
          <Save size={20} color={tokens.accent} />
        </Pressable>
      ) : null}
    </View>
  );
}

function InvitesTab({ server, can, invites, busy, run }: Ctx) {
  const { tokens } = useTheme();
  const [days, setDays] = useState<1 | 7 | 30>(7);
  const [maxUses, setMaxUses] = useState('');
  const [link, setLink] = useState('');
  if (!can('manage_invites')) return <Body muted>Peça um convite a alguém com permissão de gerenciar convites.</Body>;
  const share = async (url: string) => {
    await Clipboard.setStringAsync(url);
    await Share.share({ message: `Bora pro ${server.name} no NACALL: ${url}` }).catch(() => undefined);
  };
  return (
    <View style={{ gap: space.md }}>
      <Eyebrow>UMA CADEIRA A MAIS NO LOBBY</Eyebrow>
      <Body muted small>Quem abrir o link verá o grupo e entra com um toque depois do login.</Body>
      <View style={[styles.form, { borderColor: tokens.line, backgroundColor: tokens.surface }]}>
        <Text style={{ color: tokens.muted, fontSize: 12, fontWeight: '700' }}>Validade</Text>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          {([1, 7, 30] as const).map((d) => (
            <Pressable key={d} accessibilityRole="radio" accessibilityState={{ selected: days === d }} onPress={() => setDays(d)}
              style={[styles.kind, { borderColor: days === d ? tokens.accent : tokens.line, backgroundColor: days === d ? tokens.soft : 'transparent' }]}>
              <Text style={{ color: tokens.text, fontWeight: '700', fontSize: 13 }}>{d === 1 ? '1 dia' : `${d} dias`}</Text>
            </Pressable>
          ))}
        </View>
        <Field label="Limite de entradas" value={maxUses} onChangeText={(v) => setMaxUses(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={5} placeholder="Sem limite" />
        <PrimaryButton label={busy ? 'Criando…' : 'Criar e compartilhar convite'} disabled={busy} onPress={() => void run(async () => {
          const { data, error } = await supabase!.from('invites').insert(newInvite(server.id, days, maxUses)).select().single();
          if (error) throw error;
          const url = inviteUrl(siteOrigin(), (data as Invite).code);
          setLink(url);
          await share(url);
          return 'Convite copiado. Manda no grupo!';
        })} />
        {link ? <Text selectable style={{ color: tokens.accent, fontSize: 13 }}>{link}</Text> : null}
      </View>
      {invites.map((invite) => {
        const url = inviteUrl(siteOrigin(), invite.code);
        return (
          <Row key={invite.code}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.rowTitle, { color: tokens.text }]}>{inviteStatus(invite)}</Text>
              <Text style={{ color: tokens.muted, fontSize: 12 }}>{inviteDetail(invite)}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Copiar convite" disabled={busy} hitSlop={8} onPress={() => void run(async () => { await Clipboard.setStringAsync(url); return 'Convite copiado. Manda no grupo!'; })}>
              <Copy size={18} color={tokens.text} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Compartilhar convite" disabled={busy} hitSlop={8} onPress={() => void share(url)}>
              <Share2 size={18} color={tokens.text} />
            </Pressable>
            <Chip label="Revogar" disabled={busy} onPress={() => void run(async () => {
              const { error } = await supabase!.from('invites').delete().eq('code', invite.code);
              if (error) throw error;
              setLink('');
              return 'Convite revogado.';
            })} />
          </Row>
        );
      })}
    </View>
  );
}

function Row({ children }: { children: ReactNode }) {
  const { tokens } = useTheme();
  return <View style={[styles.row, { borderColor: tokens.line, backgroundColor: tokens.surface }]}>{children}</View>;
}

function Tag({ children, color }: { children: ReactNode; color?: string }) {
  const { tokens } = useTheme();
  return (
    <View style={[styles.tag, { borderColor: color ?? tokens.line }]}>
      <Text style={{ color: tokens.muted, fontSize: 11, fontWeight: '700' }}>{children}</Text>
    </View>
  );
}

function Chip({ label, onPress, disabled, children }: { label: string; onPress: () => void; disabled?: boolean; children?: ReactNode }) {
  const { tokens } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      style={[styles.chip, { borderColor: tokens.line, backgroundColor: tokens.panel, opacity: disabled ? 0.5 : 1 }]}>
      {children}
      <Text style={{ color: tokens.text, fontWeight: '700', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

function Toggle({ label, value, onChange, disabled }: { label: string; value: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  const { tokens } = useTheme();
  return (
    <View style={styles.toggle}>
      <Text style={{ color: disabled ? tokens.faint : tokens.text, flex: 1, fontSize: 14 }}>{label}</Text>
      <Switch accessibilityLabel={label} value={value} disabled={disabled} onValueChange={onChange} trackColor={{ true: tokens.primary, false: tokens.line }} />
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { gap: space.sm, paddingHorizontal: space.lg, paddingVertical: space.sm },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.md, minHeight: 38, borderRadius: radius.pill, borderWidth: 1 },
  card: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md, borderRadius: radius.md, borderWidth: 1, flexWrap: 'wrap' },
  rowTitle: { fontWeight: '800', fontSize: 14, flexShrink: 1 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, borderWidth: 1 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: space.md, borderRadius: radius.md, borderWidth: 1, alignSelf: 'flex-start' },
  form: { gap: space.md, padding: space.md, borderRadius: radius.md, borderWidth: 1 },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 3 },
  kind: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: space.md, borderRadius: radius.md, borderWidth: 1 },
  channel: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, padding: space.md, borderRadius: radius.md, borderWidth: 1 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 },
});
