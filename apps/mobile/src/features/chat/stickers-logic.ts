import type { Sticker } from '@nacall/core/types';

/** Regras puras das figurinhas no app (as mesmas do site e do banco; sem módulos nativos, para os testes). */
export const STICKER_LIMIT = 200;
export const STICKER_MAX_BYTES = 1024 * 1024;
/** Lado da figurinha criada no celular: 512 px em WebP (o banco aceita até 1024). */
export const STICKER_SIDE = 512;

/** Favoritas primeiro, depois pela ordem escolhida (igual à consulta do site). */
export const sortStickers = (list: Sticker[]) => [...list].sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.position - b.position);

/**
 * Nova ordem depois de mover uma figurinha uma casa para trás (-1) ou para frente (1), dentro do grupo dela
 * (favoritas ou não). Devolve null quando não dá para mover. É a lista que vai para reorder_stickers.
 */
export function movedIds(list: Sticker[], item: Sticker, step: -1 | 1): string[] | null {
  const group = list.filter(s => s.favorite === item.favorite);
  const from = group.findIndex(s => s.id === item.id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= group.length) return null;
  const reordered = [...group];
  [reordered[from], reordered[to]] = [reordered[to], reordered[from]];
  const favorites = item.favorite ? reordered : list.filter(s => s.favorite);
  const others = item.favorite ? list.filter(s => !s.favorite) : reordered;
  return [...favorites, ...others].map(s => s.id);
}

/** WebP pelos primeiros bytes ("RIFF....WEBP"). */
export const isWebp = (bytes: Uint8Array) => bytes.length >= 12 && String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP';

/** Confere a figurinha pronta antes de subir. */
export function checkSticker(bytes: Uint8Array, count: number): string | null {
  if (count >= STICKER_LIMIT) return 'Sua coleção chegou ao limite de 200 figurinhas. Exclua alguma para adicionar outra.';
  if (!bytes.length) return 'A imagem ficou vazia. Tente outra.';
  if (bytes.length > STICKER_MAX_BYTES) return 'A figurinha passou de 1 MB. Tente uma imagem mais simples.';
  if (!isWebp(bytes)) return 'Não consegui converter essa imagem. Tente outra.';
  return null;
}

/** Recentes dos emojis: o escolhido vai para o começo, sem repetir, até 32. */
export const pushRecent = (emoji: string, current: string[]) => [emoji, ...current.filter(e => e !== emoji)].slice(0, 32);

/** Insere texto no lugar do cursor, respeitando o limite da mensagem. */
export function insertAt(value: string, selection: { start: number; end: number } | null, text: string, max = 4000) {
  const from = Math.min(Math.max(selection?.start ?? value.length, 0), value.length);
  const to = Math.min(Math.max(selection?.end ?? from, from), value.length);
  if (value.length - (to - from) + text.length > max) return { value, cursor: from };
  return { value: value.slice(0, from) + text + value.slice(to), cursor: from + text.length };
}
