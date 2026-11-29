import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { ArrowLeft, ArrowRight, Clock, ImagePlus, Pencil, Search, Star, Trash2, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { confirmAction } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { emojiCategories, loadEmojis, searchEmojis, type EmojiItem } from '@nacall/core/emoji';
import type { Sticker } from '@nacall/core/types';
import { errorText } from '@nacall/core/validation';
import { forgetStickerUrl, loadStickers, moveSticker, removeSticker, stickerFromGallery, stickerUrl, toggleFavorite } from './stickers';
import { pushRecent, STICKER_LIMIT } from './stickers-logic';

const RECENT_KEY = 'nacall:emojis-recentes'; // a mesma chave do site
/** Um emoji de cada categoria serve de ícone na barra (igual aos ícones do site, mas sem precisar de desenho). */
const CATEGORY_ICONS = ['😀', '👋', '🐶', '🍔', '⚽', '✈️', '💡', '❤️', '🏳️'];

/**
 * Painel de emojis e figurinhas (o mesmo do site, src/components/chat/chat-picker.tsx): fica aberto enquanto
 * se escolhe mais de um emoji; tocar numa figurinha envia na hora.
 */
export function ChatPicker({ visible, close, onEmoji, onSticker, sending }: { visible: boolean; close: () => void; onEmoji: (emoji: string) => void; onSticker: (sticker: Sticker) => Promise<void>; sending: boolean }) {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<'emoji' | 'sticker'>('emoji');
  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={close}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Fechar emojis e figurinhas" style={StyleSheet.absoluteFill} onPress={close} />
        <View accessibilityLabel="Emojis e figurinhas" style={[styles.sheet, { backgroundColor: tokens.surface, borderColor: tokens.line, paddingBottom: insets.bottom + space.sm }]}>
          <View style={styles.tabs} accessibilityRole="tablist">
            {(['emoji', 'sticker'] as const).map((id) => (
              <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} onPress={() => setTab(id)}
                style={[styles.tab, { backgroundColor: tab === id ? tokens.soft : 'transparent', borderColor: tab === id ? tokens.accent : tokens.line }]}>
                <Text style={{ color: tab === id ? tokens.text : tokens.muted, fontWeight: '800' }}>{id === 'emoji' ? 'Emojis' : 'Figurinhas'}</Text>
              </Pressable>
            ))}
            <View style={{ flex: 1 }} />
            <Pressable accessibilityRole="button" accessibilityLabel="Fechar painel" hitSlop={10} onPress={close} style={[styles.close, { backgroundColor: tokens.panel }]}>
              <X size={18} color={tokens.text} />
            </Pressable>
          </View>
          {tab === 'emoji' ? <EmojiTab onEmoji={onEmoji} /> : <StickerTab onSticker={onSticker} sending={sending} />}
        </View>
      </View>
    </Modal>
  );
}

function EmojiTab({ onEmoji }: { onEmoji: (emoji: string) => void }) {
  const { tokens } = useTheme();
  const { width } = useWindowDimensions();
  const [groups, setGroups] = useState<EmojiItem[][] | null>(null);
  const [recents, setRecents] = useState<string[]>([]);
  const [category, setCategory] = useState<number | 'recent' | null>(null);
  const [query, setQuery] = useState('');
  useEffect(() => {
    let live = true;
    void AsyncStorage.getItem(RECENT_KEY).then((raw) => {
      if (!live) return;
      let saved: string[] = [];
      try { const value = JSON.parse(raw ?? '[]') as unknown; saved = Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string').slice(0, 32) : []; } catch { /* lista vazia */ }
      setRecents(saved);
      setCategory((current) => current ?? (saved.length ? 'recent' : 0));
    }).catch(() => undefined);
    void loadEmojis().then((g) => { if (live) setGroups(g); });
    return () => { live = false; };
  }, []);
  const active = category ?? 0;
  const searching = query.trim().length > 0;
  const results = useMemo(() => (groups && searching ? searchEmojis(groups, query) : []), [groups, query, searching]);
  const shown = searching ? results : active === 'recent' ? recents.map((emoji) => ({ emoji, label: emoji })) : groups?.[active] ?? [];
  const title = searching ? 'Resultados' : active === 'recent' ? 'Usados recentemente' : emojiCategories[active].label;
  const columns = Math.max(6, Math.floor((width - 32) / 46));
  const pick = (emoji: string) => {
    setRecents((current) => { const next = pushRecent(emoji, current); void AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next)).catch(() => undefined); return next; });
    onEmoji(emoji);
  };
  return (
    <View style={{ flex: 1, gap: space.sm }}>
      <View style={[styles.search, { backgroundColor: tokens.bg, borderColor: tokens.line }]}>
        <Search size={16} color={tokens.muted} />
        <TextInput accessibilityLabel="Buscar emoji" placeholder="Buscar emoji (ex.: risada, fogo)" placeholderTextColor={tokens.faint} value={query} onChangeText={setQuery} style={{ flex: 1, color: tokens.text, paddingVertical: 8 }} />
      </View>
      <View style={styles.categories}>
        <CategoryButton label="Usados recentemente" selected={!searching && active === 'recent'} onPress={() => { setCategory('recent'); setQuery(''); }}>
          <Clock size={18} color={tokens.muted} />
        </CategoryButton>
        {emojiCategories.map((c, i) => (
          <CategoryButton key={c.id} label={c.label} selected={!searching && active === i} onPress={() => { setCategory(i); setQuery(''); }}>
            <Text style={{ fontSize: 18 }}>{CATEGORY_ICONS[i]}</Text>
          </CategoryButton>
        ))}
      </View>
      <Text style={{ color: tokens.muted, fontSize: 12, fontWeight: '800' }}>{title}</Text>
      {!groups ? <ActivityIndicator color={tokens.accent} /> : (
        <FlatList
          key={columns}
          data={shown}
          numColumns={columns}
          keyExtractor={(item, i) => `${item.emoji}-${i}`}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Text style={{ color: tokens.muted, textAlign: 'center', padding: space.lg }}>{searching ? 'Nenhum emoji com esse nome.' : 'Os emojis que você usar aparecem aqui.'}</Text>}
          renderItem={({ item }) => (
            <Pressable accessibilityRole="button" accessibilityLabel={item.label} onPress={() => pick(item.emoji)} style={({ pressed }) => [styles.emoji, { backgroundColor: pressed ? tokens.panel : 'transparent' }]}>
              <Text style={{ fontSize: 26 }}>{item.emoji}</Text>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

function CategoryButton({ label, selected, onPress, children }: { label: string; selected: boolean; onPress: () => void; children: React.ReactNode }) {
  const { tokens } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress}
      style={[styles.category, { backgroundColor: selected ? tokens.soft : 'transparent', borderColor: selected ? tokens.accent : 'transparent' }]}>
      {children}
    </Pressable>
  );
}

function StickerTab({ onSticker, sending }: { onSticker: (sticker: Sticker) => Promise<void>; sending: boolean }) {
  const { tokens } = useTheme();
  const { width } = useWindowDimensions();
  const [items, setItems] = useState<Sticker[] | null>(null);
  const [organize, setOrganize] = useState(false);
  const [working, setWorking] = useState('');
  const [notice, setNotice] = useState('');
  const reload = useCallback(async () => {
    if (!supabase) return;
    try { setItems(await loadStickers(supabase)); } catch (e) { setNotice(friendlyError(errorText(e))); setItems((current) => current ?? []); }
  }, []);
  useEffect(() => {
    if (!supabase) return;
    let live = true;
    loadStickers(supabase).then((list) => { if (live) setItems(list); }, (e) => { if (live) { setNotice(friendlyError(errorText(e))); setItems([]); } });
    return () => { live = false; };
  }, []);
  const act = async (label: string, task: () => Promise<unknown>) => {
    if (working || !supabase) return;
    setWorking(label);
    setNotice('');
    try { await task(); } catch (e) { setNotice(friendlyError(errorText(e))); }
    setWorking('');
    await reload();
  };
  const count = items?.length ?? 0;
  const size = Math.floor((width - 32 - 3 * space.sm) / 4);
  return (
    <View style={{ flex: 1, gap: space.sm }}>
      <View style={styles.toolbar}>
        <Text accessibilityLiveRegion="polite" style={{ color: tokens.muted, fontSize: 12, flex: 1 }}>{working || `${count}/${STICKER_LIMIT} figurinhas`}</Text>
        <ToolButton label="Criar da galeria" disabled={Boolean(working) || count >= STICKER_LIMIT} onPress={() => void act('Criando figurinha…', () => stickerFromGallery(supabase!, count))}>
          <ImagePlus size={15} color={tokens.text} />
        </ToolButton>
        <ToolButton label={organize ? 'Pronto' : 'Organizar'} selected={organize} disabled={!count} onPress={() => setOrganize((v) => !v)}>
          <Pencil size={15} color={tokens.text} />
        </ToolButton>
      </View>
      {notice ? <Text accessibilityRole="alert" style={{ color: tokens.error, fontSize: 13 }}>{notice}</Text> : null}
      {items === null ? <ActivityIndicator color={tokens.accent} /> : !count ? (
        <View style={{ padding: space.lg, gap: space.xs }}>
          <Text style={{ color: tokens.text, fontWeight: '800', textAlign: 'center' }}>Sua coleção está vazia.</Text>
          <Text style={{ color: tokens.muted, fontSize: 13, textAlign: 'center' }}>Crie uma figurinha a partir de uma foto da galeria. As que você tem no site aparecem aqui também.</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          numColumns={4}
          keyExtractor={(s) => s.id}
          columnWrapperStyle={{ gap: space.sm }}
          contentContainerStyle={{ gap: space.sm, paddingBottom: space.md }}
          renderItem={({ item }) => (
            <View style={{ width: size, gap: 4 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={organize ? 'Figurinha' : 'Enviar figurinha'} disabled={organize || sending} onPress={() => void onSticker(item)}
                style={({ pressed }) => [styles.sticker, { width: size, height: size, backgroundColor: pressed ? tokens.panel : tokens.bg, borderColor: tokens.line }]}>
                <StickerImage path={item.path} size={size - 12} />
                {item.favorite ? <View style={styles.star}><Star size={14} color="#FFD43B" fill="#FFD43B" /></View> : null}
              </Pressable>
              {organize ? (
                <View style={styles.organize}>
                  <SmallButton label={item.favorite ? 'Tirar dos favoritos' : 'Favoritar'} onPress={() => void act('Salvando…', () => toggleFavorite(supabase!, item))}><Star size={15} color={item.favorite ? '#FFD43B' : tokens.text} /></SmallButton>
                  <SmallButton label="Mover para trás" onPress={() => void act('Organizando…', async () => { const next = await moveSticker(supabase!, items, item, -1); if (next) setItems(next); })}><ArrowLeft size={15} color={tokens.text} /></SmallButton>
                  <SmallButton label="Mover para frente" onPress={() => void act('Organizando…', async () => { const next = await moveSticker(supabase!, items, item, 1); if (next) setItems(next); })}><ArrowRight size={15} color={tokens.text} /></SmallButton>
                  <SmallButton label="Excluir figurinha" onPress={() => void (async () => {
                    if (!(await confirmAction('Excluir esta figurinha?', 'Ela sai da sua coleção. Quem já recebeu continua vendo.', 'Excluir'))) return;
                    await act('Excluindo…', () => removeSticker(supabase!, item));
                  })()}><Trash2 size={15} color={tokens.error} /></SmallButton>
                </View>
              ) : null}
            </View>
          )}
        />
      )}
    </View>
  );
}

/** Figurinha a partir do caminho no bucket privado (link assinado, guardado em memória). */
export function StickerImage({ path, size }: { path: string; size: number }) {
  const { tokens } = useTheme();
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    let live = true;
    stickerUrl(supabase, path).then((u) => { if (live) setUrl(u); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [path]);
  if (failed) return <Text style={{ color: tokens.muted, fontSize: 12, fontStyle: 'italic' }}>Figurinha indisponível</Text>;
  if (!url) return <View style={{ width: size, height: size }}><ActivityIndicator color={tokens.accent} style={{ flex: 1 }} /></View>;
  return <Image accessibilityLabel="Figurinha" source={{ uri: url }} style={{ width: size, height: size }} contentFit="contain" onError={() => { forgetStickerUrl(path); setFailed(true); }} />;
}

function ToolButton({ label, onPress, disabled, selected, children }: { label: string; onPress: () => void; disabled?: boolean; selected?: boolean; children: React.ReactNode }) {
  const { tokens } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress}
      style={[styles.tool, { borderColor: selected ? tokens.accent : tokens.line, backgroundColor: selected ? tokens.soft : tokens.panel, opacity: disabled ? 0.5 : 1 }]}>
      {children}
      <Text style={{ color: tokens.text, fontWeight: '700', fontSize: 12 }}>{label}</Text>
    </Pressable>
  );
}

function SmallButton({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  const { tokens } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={4} onPress={onPress} style={[styles.small, { backgroundColor: tokens.panel }]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sheet: { height: '62%', borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, borderBottomWidth: 0, padding: space.md, gap: space.sm },
  tabs: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  tab: { paddingHorizontal: space.md, minHeight: 36, justifyContent: 'center', borderRadius: radius.pill, borderWidth: 1 },
  close: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, borderRadius: radius.md, borderWidth: 1 },
  categories: { flexDirection: 'row', justifyContent: 'space-between' },
  category: { width: 34, height: 34, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  emoji: { flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  tool: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 34, paddingHorizontal: space.sm, borderRadius: radius.md, borderWidth: 1 },
  sticker: { borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  star: { position: 'absolute', top: 4, right: 4 },
  organize: { flexDirection: 'row', justifyContent: 'space-between' },
  small: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
});
