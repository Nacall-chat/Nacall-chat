import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkSticker, insertAt, isWebp, movedIds, pushRecent, sortStickers, STICKER_LIMIT } from '../src/features/chat/stickers-logic';
import type { Sticker } from '@nacall/core/types';

const read = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8');
const s = (id: string, position: number, favorite = false): Sticker => ({ id, owner_id: 'eu', ext: 'webp', favorite, position, path: `eu/${id}.webp`, created_at: '2026-11-29T00:00:00Z' });
const webp = (size = 64) => { const b = new Uint8Array(size); b.set([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80]); return b; };

describe('figurinhas e emojis no app', () => {
  test('favoritas primeiro e mover dentro do grupo (a lista que vai para reorder_stickers)', () => {
    const list = sortStickers([s('c', 3), s('a', 1, true), s('b', 2), s('d', 4, true)]);
    expect(list.map((x) => x.id)).toEqual(['a', 'd', 'b', 'c']);
    expect(movedIds(list, list[2], 1)).toEqual(['a', 'd', 'c', 'b']);
    expect(movedIds(list, list[1], -1)).toEqual(['d', 'a', 'b', 'c']);
    expect(movedIds(list, list[0], -1)).toBeNull();
    expect(movedIds(list, list[1], 1)).toBeNull(); // favorita não passa para as outras
  });

  test('confere a figurinha antes de subir', () => {
    expect(isWebp(webp())).toBe(true);
    expect(checkSticker(webp(), 10)).toBeNull();
    expect(checkSticker(webp(), STICKER_LIMIT)).toMatch(/limite de 200/);
    expect(checkSticker(webp(1024 * 1024 + 1), 0)).toMatch(/1 MB/);
    expect(checkSticker(new Uint8Array(64), 0)).toMatch(/converter/);
  });

  test('emoji entra no cursor e vira recente', () => {
    expect(insertAt('oi tudo', { start: 2, end: 2 }, '👋')).toEqual({ value: 'oi👋 tudo', cursor: 4 });
    expect(insertAt('oi', null, '🔥').value).toBe('oi🔥');
    expect(insertAt('x'.repeat(4000), null, '🔥').value).toHaveLength(4000);
    expect(pushRecent('🔥', ['😀', '🔥'])).toEqual(['🔥', '😀']);
  });

  test('a conversa mostra e envia figurinhas e abre o painel', () => {
    const chat = read('src/features/chat/chat-screen.tsx');
    expect(chat).toMatch(/item\.kind === 'sticker' && item\.media_path \? <StickerImage path=\{item\.media_path\}/);
    expect(chat).toMatch(/sendSticker\(sticker\.path, replyTo\?\.id\)/);
    expect(chat).toMatch(/accessibilityLabel="Emojis e figurinhas"/);
    expect(read('src/features/chat/use-messages.ts')).toMatch(/kind: 'sticker', body: '', media_path: path/);
    const stickers = read('src/features/chat/stickers.ts');
    expect(stickers).toMatch(/from\('stickers'\)\.insert\(\{ ext: 'webp' \}\)/);
    expect(stickers).toMatch(/rpc\('reorder_stickers'/);
  });
});
