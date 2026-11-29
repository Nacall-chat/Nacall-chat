import type { SupabaseClient } from '@supabase/supabase-js';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { squareCrop } from '@/features/account/logic';
import type { Sticker } from '@nacall/core/types';
import { checkSticker, movedIds, sortStickers, STICKER_SIDE } from './stickers-logic';

/**
 * Figurinhas no app: a mesma tabela `stickers` e o mesmo bucket privado `stickers` do site.
 * O banco gera o nome do arquivo, limita a 200 por pessoa e só deixa cada um mexer nas suas.
 */
export async function loadStickers(db: SupabaseClient): Promise<Sticker[]> {
  const { data, error } = await db.from('stickers').select('*').order('favorite', { ascending: false }).order('position', { ascending: true });
  if (error) throw error;
  return sortStickers((data ?? []) as Sticker[]);
}

/** Link assinado da figurinha (bucket privado; vale 1 hora), guardado em memória por 50 minutos. */
const links = new Map<string, { url: string; until: number }>();
export async function stickerUrl(db: SupabaseClient, path: string): Promise<string> {
  const hit = links.get(path);
  if (hit && hit.until > Date.now()) return hit.url;
  const { data, error } = await db.storage.from('stickers').createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) throw new Error('Esta figurinha não está mais disponível.');
  links.set(path, { url: data.signedUrl, until: Date.now() + 50 * 60 * 1000 });
  return data.signedUrl;
}
export const forgetStickerUrl = (path: string) => links.delete(path);

/**
 * Cria uma figurinha a partir de uma foto da galeria: recorte quadrado (a pessoa ajusta), 512 px em WebP.
 * Devolve null se a pessoa cancelou.
 */
export async function stickerFromGallery(db: SupabaseClient, count: number): Promise<Sticker | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new Error('Para escolher uma imagem, permita o acesso às fotos nos ajustes do celular.');
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
  const picked = result.canceled ? null : result.assets[0];
  if (!picked) return null;
  const image = await ImageManipulator.manipulate(picked.uri).crop(squareCrop(picked.width, picked.height)).resize({ width: STICKER_SIDE, height: STICKER_SIDE }).renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.WEBP, compress: 0.8 });
  const bytes = new Uint8Array(await (await fetch(saved.uri)).arrayBuffer());
  const problem = checkSticker(bytes, count);
  if (problem) throw new Error(problem);
  const created = await db.from('stickers').insert({ ext: 'webp' }).select('*').single();
  if (created.error) throw created.error;
  const sticker = created.data as Sticker;
  const uploaded = await db.storage.from('stickers').upload(sticker.path, bytes, { contentType: 'image/webp', cacheControl: '31536000', upsert: false });
  if (uploaded.error) {
    await db.from('stickers').delete().eq('id', sticker.id);
    throw new Error(`Não foi possível salvar a figurinha: ${uploaded.error.message}`);
  }
  return sticker;
}

export async function toggleFavorite(db: SupabaseClient, sticker: Sticker) {
  const { error } = await db.from('stickers').update({ favorite: !sticker.favorite }).eq('id', sticker.id);
  if (error) throw error;
}

/** Move uma casa (dentro das favoritas ou das outras). Devolve a lista nova, ou null se não mexeu. */
export async function moveSticker(db: SupabaseClient, list: Sticker[], sticker: Sticker, step: -1 | 1): Promise<Sticker[] | null> {
  const ids = movedIds(list, sticker, step);
  if (!ids) return null;
  const { error } = await db.rpc('reorder_stickers', { ids });
  if (error) throw error;
  return ids.map(id => list.find(s => s.id === id)!);
}

/** Exclui da coleção. O arquivo fica no Storage se alguma mensagem ainda usa a figurinha. */
export async function removeSticker(db: SupabaseClient, sticker: Sticker) {
  const { error } = await db.from('stickers').delete().eq('id', sticker.id);
  if (error) throw error;
  await db.storage.from('stickers').remove([sticker.path]);
}
