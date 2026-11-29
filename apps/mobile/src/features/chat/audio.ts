import type { SupabaseClient } from '@supabase/supabase-js';
import { RecordingPresets, type RecordingOptions } from 'expo-audio';
import { randomUUID } from 'expo-crypto';
import { AUDIO_MAX_MS, AUDIO_MIN_MS, checkRecording, formatClock, isM4a } from './audio-logic';

export { AUDIO_MAX_MS, AUDIO_MIN_MS, checkRecording, formatClock, isM4a };

/**
 * Mensagem de áudio no app: as mesmas regras do site (src/lib/chat-media.ts) e o mesmo bucket privado `chat-audio`
 * (<seu id>/<conversa>/<uuid>.m4a). O banco confere tudo de novo (tamanho, formato, dono da pasta e limite por minuto).
 */
/** Link assinado do áudio (bucket privado; vale 1 hora). Guardado em memória por 50 minutos. */
const links = new Map<string, { url: string; until: number }>();
export async function audioUrl(db: SupabaseClient, path: string): Promise<string> {
  const hit = links.get(path);
  if (hit && hit.until > Date.now()) return hit.url;
  const { data, error } = await db.storage.from('chat-audio').createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) throw new Error('Esta mídia não está mais disponível.');
  links.set(path, { url: data.signedUrl, until: Date.now() + 50 * 60 * 1000 });
  return data.signedUrl;
}
export const forgetAudioUrl = (path: string) => links.delete(path);

/** AAC mono a 64 kbps: 5 minutos dão ~2,4 MB, longe do limite de 5 MB, e voz fica clara. */
export const VOICE_RECORDING: RecordingOptions = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000 };

export const audioPath = (userId: string, containerId: string) => `${userId}/${containerId}/${randomUUID()}.m4a`;

/** Sobe o arquivo e devolve o caminho salvo (quem chama apaga se a mensagem não for gravada). */
export async function uploadRecording(db: SupabaseClient, userId: string, containerId: string, uri: string, ms: number): Promise<string> {
  const bytes = new Uint8Array(await (await fetch(uri)).arrayBuffer());
  const problem = checkRecording(bytes, ms);
  if (problem) throw new Error(problem);
  const path = audioPath(userId, containerId);
  const { error } = await db.storage.from('chat-audio').upload(path, bytes, { contentType: 'audio/mp4', cacheControl: '3600', upsert: false });
  if (error) throw new Error(`Não foi possível enviar o áudio: ${error.message}`);
  return path;
}

/** Só um áudio toca por vez: começar outro pausa o anterior. */
let current: { pause: () => void } | null = null;
export function takeTurn(player: { pause: () => void }) {
  if (current && current !== player) { try { current.pause(); } catch { /* player já liberado */ } }
  current = player;
}
export function releaseTurn(player: { pause: () => void }) { if (current === player) current = null; }
