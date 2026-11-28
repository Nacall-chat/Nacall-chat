/**
 * Janela "Novidades": abre sozinha quando há novidade no ar que a pessoa ainda não viu. O conteúdo vem do banco
 * (tabela product_updates, a mesma do sino; ver src/lib/avisos.ts e docs/funcionalidades/NOVIDADES.md), então
 * cada feature nova aparece aqui sem mexer no código: basta publicar a novidade (seção "Novidade para quem usa" no PR).
 * Vista = mesma lista de lidos do sino (avisosKey), para a janela e o sino nunca discordarem.
 */
import type { Aviso } from './avisos';

/** Novidades para abrir sozinhas: no ar, ainda não vistas e publicadas depois que a conta foi criada (conta nova não recebe o passado). */
export function pendingNovidades(list: Aviso[], read: string[], accountCreatedAt?: string | null): Aviso[] {
  const created = accountCreatedAt ? new Date(accountCreatedAt).getTime() : NaN;
  return list
    .filter(aviso => !read.includes(aviso.id))
    .filter(aviso => Number.isNaN(created) || new Date(aviso.date).getTime() >= created)
    .sort((a, b) => a.date.localeCompare(b.date)); // da mais antiga para a mais nova, como uma história
}

export const nextLabel = (index: number, total: number) => (index >= total - 1 ? 'Fechar' : 'Próximo');
export const clampSlide = (index: number, total: number) => Math.min(Math.max(index, 0), Math.max(total - 1, 0));

/** Evento que o sino dispara para abrir a janela numa novidade específica (ou em todas as que estão no ar). */
export const OPEN_EVENT = 'nacall-open-novidades';
/** Evento que a janela dispara depois de marcar novidades como vistas, para o sino tirar a bolinha. */
export const READ_EVENT = 'nacall-avisos-lidos';
