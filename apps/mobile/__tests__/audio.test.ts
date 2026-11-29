import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AUDIO_MAX_MS, AUDIO_MIN_MS, checkRecording, formatClock, isM4a } from '../src/features/chat/audio-logic';

const read = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8');
const m4a = (size = 64) => { const b = new Uint8Array(size); b.set([0, 0, 0, 32, 0x66, 0x74, 0x79, 0x70], 0); return b; };

describe('mensagem de áudio no app', () => {
  test('mesmos limites do site (src/lib/chat-media.ts)', () => {
    const site = read('../../src/lib/chat-media.ts');
    expect(site).toMatch(/AUDIO_MAX_MS = 5 \* 60 \* 1000/);
    expect(site).toMatch(/AUDIO_MIN_MS = 700/);
    expect(AUDIO_MAX_MS).toBe(300000);
    expect(AUDIO_MIN_MS).toBe(700);
  });

  test('confere a gravação antes de enviar', () => {
    expect(isM4a(m4a())).toBe(true);
    expect(isM4a(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]))).toBe(false);
    expect(checkRecording(m4a(), 2000)).toBeNull();
    expect(checkRecording(m4a(), 300)).toMatch(/muito curto/);
    expect(checkRecording(new Uint8Array(), 2000)).toMatch(/vazia/);
    expect(checkRecording(m4a(5 * 1024 * 1024 + 1), 2000)).toMatch(/5 MB/);
    expect(checkRecording(new Uint8Array(64), 2000)).toMatch(/formato/);
  });

  test('cronômetro em m:ss', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(65400)).toBe('1:05');
    expect(formatClock(Number.NaN)).toBe('0:00');
  });

  test('a conversa grava, envia e toca áudio (sem gravar durante a call)', () => {
    const chat = read('src/features/chat/chat-screen.tsx');
    expect(chat).toMatch(/<AudioBubble path=\{item\.media_path\}/);
    expect(chat).toMatch(/sendAudio\(me, uri, ms, replyTo\?\.id\)/);
    expect(chat).toMatch(/<MicButton disabled=\{Boolean\(call\)\}/);
    const hook = read('src/features/chat/use-messages.ts');
    expect(hook).toMatch(/kind: 'audio', body: '', media_path: path/);
    expect(hook).toMatch(/storage\.from\('chat-audio'\)\.remove\(\[path\]\)/);
    const app = JSON.parse(read('app.json')).expo.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-audio');
    expect(app?.[1]?.microphonePermission).toMatch(/mensagens de áudio/);
  });
});
