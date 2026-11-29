/** Regras puras da mensagem de áudio (sem módulos nativos, para os testes rodarem fora do celular). */
// Os mesmos limites de src/lib/chat-media.ts (repetidos aqui porque aquele arquivo depende do supabase-js do site,
// que não existe no build do app; tests/ confere que os números continuam iguais).
export const AUDIO_MAX_MS = 5 * 60 * 1000;
export const AUDIO_MIN_MS = 700;
const AUDIO_MAX_BYTES = 5 * 1024 * 1024;

/** MP4/M4A tem "ftyp" a partir do 5º byte (é o que o celular grava em AAC). */
export const isM4a = (bytes: Uint8Array) => bytes.length >= 8 && String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]) === 'ftyp';

/** Mm:ss para o cronômetro e o player (igual ao formatClock do site). */
export function formatClock(ms: number) {
  const total = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Confere a gravação antes de enviar: duração mínima, tamanho e formato pelos primeiros bytes (MP4/M4A). */
export function checkRecording(bytes: Uint8Array, ms: number): string | null {
  if (ms < AUDIO_MIN_MS) return 'Áudio muito curto. Grave um pouco mais.';
  if (!bytes.length) return 'A gravação ficou vazia. Tente gravar de novo.';
  if (bytes.length > AUDIO_MAX_BYTES) return 'O áudio passou de 5 MB. Grave um trecho mais curto.';
  if (!isM4a(bytes)) return 'O celular gravou o áudio num formato que o NACALL não aceita.';
  return null;
}

