import { requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { Mic, Pause, Play, Send, Trash2 } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { AUDIO_MAX_MS, audioUrl, forgetAudioUrl, formatClock, releaseTurn, takeTurn, VOICE_RECORDING } from './audio';

/**
 * Player do áudio dentro do balão. O link (privado, assinado por 1 hora) só é pedido no primeiro toque em ▶,
 * para a conversa não baixar todos os áudios ao abrir.
 */
export function AudioBubble({ path, durationMs, tint }: { path: string; durationMs?: number | null; tint: string }) {
  const { tokens } = useTheme();
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const total = durationMs ?? 0;
  const open = async () => {
    if (!supabase || loading) return;
    setLoading(true);
    setFailed(false);
    try { setUrl(await audioUrl(supabase, path)); }
    catch { forgetAudioUrl(path); setFailed(true); }
    finally { setLoading(false); }
  };
  if (url) return <Player key={url} url={url} totalMs={total} tint={tint} />;
  return (
    <View style={styles.player}>
      <Pressable accessibilityRole="button" accessibilityLabel={failed ? 'Tentar tocar o áudio de novo' : 'Tocar áudio'} onPress={() => void open()} hitSlop={8} style={[styles.play, { backgroundColor: tint }]}>
        {loading ? <ActivityIndicator size="small" color={tokens.onPrimary} /> : <Play size={18} color={tokens.onPrimary} fill={tokens.onPrimary} />}
      </Pressable>
      <View style={[styles.track, { backgroundColor: tokens.line }]} />
      <Text style={{ color: failed ? tokens.error : tokens.muted, fontSize: 12, minWidth: 36, textAlign: 'right' }}>{failed ? 'Erro' : formatClock(total)}</Text>
    </View>
  );
}

function Player({ url, totalMs, tint }: { url: string; totalMs: number; tint: string }) {
  const { tokens } = useTheme();
  const player = useAudioPlayer({ uri: url });
  const status = useAudioPlayerStatus(player);
  // Montou porque a pessoa tocou em ▶: começa a tocar e pausa qualquer outro áudio.
  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
    takeTurn(player);
    player.play();
    return () => releaseTurn(player);
  }, [player]);
  // Acabou: volta para o começo, pronto para tocar de novo.
  useEffect(() => { if (status.didJustFinish) { player.pause(); void player.seekTo(0); } }, [status.didJustFinish, player]);
  const durationMs = status.duration > 0 ? status.duration * 1000 : totalMs;
  const positionMs = status.currentTime * 1000;
  const progress = durationMs > 0 ? Math.min(1, positionMs / durationMs) : 0;
  const toggle = () => {
    if (status.playing) { player.pause(); return; }
    takeTurn(player);
    player.play();
  };
  return (
    <View style={styles.player}>
      <Pressable accessibilityRole="button" accessibilityLabel={status.playing ? 'Pausar áudio' : 'Tocar áudio'} onPress={toggle} hitSlop={8} style={[styles.play, { backgroundColor: tint }]}>
        {status.playing ? <Pause size={18} color={tokens.onPrimary} fill={tokens.onPrimary} /> : <Play size={18} color={tokens.onPrimary} fill={tokens.onPrimary} />}
      </Pressable>
      <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }} style={[styles.track, { backgroundColor: tokens.line }]}>
        <View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: tint }]} />
      </View>
      <Text style={{ color: tokens.muted, fontSize: 12, minWidth: 36, textAlign: 'right' }}>{formatClock(status.playing || positionMs > 0 ? positionMs : durationMs)}</Text>
    </View>
  );
}

/**
 * Barra de gravação no lugar do campo de texto: bolinha vermelha, cronômetro, descartar e enviar.
 * Para sozinha em 5 minutos (o limite do banco); aí é só enviar ou descartar.
 */
export function Recorder({ onSend, onCancel, onError }: { onSend: (uri: string, ms: number) => Promise<void>; onCancel: () => void; onError: (message: string) => void }) {
  const { tokens } = useTheme();
  const recorder = useAudioRecorder(VOICE_RECORDING);
  const state = useAudioRecorderState(recorder, 250);
  const [sending, setSending] = useState(false);
  const finished = useRef(false);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const permission = await requestRecordingPermissionsAsync();
        if (!permission.granted) throw new Error('Para gravar áudio, permita o microfone nos ajustes do celular.');
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        if (live) recorder.record({ forDuration: AUDIO_MAX_MS / 1000 });
      } catch (e) {
        if (live) { onError(e instanceof Error ? e.message : 'Não deu para usar o microfone agora.'); onCancel(); }
      }
    })();
    return () => {
      live = false;
      if (!finished.current) void recorder.stop().catch(() => undefined);
      void setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
    };
  }, [recorder]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = async (send: boolean) => {
    if (finished.current) return;
    finished.current = true;
    const ms = state.durationMillis;
    try { await recorder.stop(); } catch { /* já parado */ }
    if (!send || !recorder.uri) { onCancel(); return; }
    setSending(true);
    await onSend(recorder.uri, ms);
  };

  const ready = state.durationMillis > 0;
  const atLimit = ready && !state.isRecording;

  return (
    <View accessibilityLabel="Gravação de áudio" style={styles.recorder}>
      <Pressable accessibilityRole="button" accessibilityLabel="Descartar áudio" disabled={sending} hitSlop={8} onPress={() => void finish(false)} style={[styles.round, { backgroundColor: tokens.panel, borderColor: tokens.line }]}>
        <Trash2 size={19} color={tokens.error} />
      </Pressable>
      <View style={[styles.recording, { backgroundColor: tokens.bg, borderColor: tokens.line }]}>
        <View style={[styles.dot, { backgroundColor: state.isRecording ? tokens.error : tokens.faint }]} />
        <Text accessibilityRole="timer" style={{ color: tokens.text, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{formatClock(state.durationMillis)}</Text>
        <Text numberOfLines={1} style={{ color: tokens.muted, fontSize: 13, flex: 1 }}>{sending ? 'Enviando…' : state.isRecording ? 'Gravando… até 5 min' : atLimit ? 'Chegou em 5 min. Envie ou descarte.' : 'Preparando o microfone…'}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Concluir e enviar áudio" disabled={sending || !ready} onPress={() => void finish(true)}
        style={[styles.round, { backgroundColor: tokens.primary, borderColor: tokens.primary, opacity: sending || !ready ? 0.5 : 1 }]}>
        {sending ? <ActivityIndicator size="small" color={tokens.onPrimary} /> : <Send size={19} color={tokens.onPrimary} />}
      </Pressable>
    </View>
  );
}

/** Botão do microfone que aparece no lugar de "enviar" quando o campo está vazio. */
export function MicButton({ onPress, disabled, reason }: { onPress: () => void; disabled?: boolean; reason?: string }) {
  const { tokens } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Gravar mensagem de áudio" accessibilityHint={reason} disabled={disabled} onPress={onPress}
      style={[styles.round, { backgroundColor: tokens.primary, borderColor: tokens.primary, opacity: disabled ? 0.45 : 1 }]}>
      <Mic size={20} color={tokens.onPrimary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  player: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minWidth: 210, paddingVertical: 2 },
  play: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  track: { flex: 1, height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
  recorder: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  recording: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, borderRadius: radius.md, borderWidth: 1 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
