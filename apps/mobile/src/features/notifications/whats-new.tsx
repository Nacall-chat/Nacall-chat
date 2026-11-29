import { ArrowLeft, ArrowRight, Sparkles, X } from 'lucide-react-native';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { avisoDate, type Aviso } from '@nacall/core/avisos';
import { clampSlide, nextLabel } from '@nacall/core/novidades';

/**
 * Janela "Novidades" (a mesma do site, src/components/shell/whats-new.tsx): abre sozinha quando há novidade no ar
 * que a pessoa ainda não viu, uma por vez, da mais antiga para a mais nova. O conteúdo vem do banco (product_updates),
 * então cada feature nova aparece aqui sem atualizar o app. Quem decide quando abrir e marca como vista é o sino.
 */
export function WhatsNewModal({ slides, index, setIndex, close }: { slides: Aviso[]; index: number; setIndex: (i: number) => void; close: () => void }) {
  const { tokens } = useTheme();
  const total = slides.length;
  if (!total) return null;
  const current = clampSlide(index, total);
  const slide = slides[current];
  const last = current === total - 1;
  const go = (to: number) => setIndex(clampSlide(to, total));
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={close}>
      <View style={styles.center}>
        <Pressable accessibilityLabel="Fechar novidades" style={[StyleSheet.absoluteFill, { backgroundColor: '#000b' }]} onPress={close} />
        <View accessibilityViewIsModal style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.line }]}>
          <View style={styles.head}>
            <Text style={{ color: tokens.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1.4 }}>
              {total > 1 ? `NOVIDADE · ${current + 1} DE ${total}` : 'NOVIDADE'}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Fechar novidades" hitSlop={10} onPress={close} style={[styles.x, { backgroundColor: tokens.panel }]}>
              <X size={18} color={tokens.text} />
            </Pressable>
          </View>
          <View key={slide.id} accessibilityLiveRegion="polite" style={styles.body}>
            <View style={[styles.badge, { backgroundColor: tokens.soft }]}>
              <Sparkles size={28} color={tokens.accent} />
            </View>
            <Text accessibilityRole="header" style={{ color: tokens.text, fontSize: 22, fontWeight: '800', textAlign: 'center' }}>{slide.title}</Text>
            <Text style={{ color: tokens.muted, fontSize: 15, lineHeight: 21, textAlign: 'center' }}>{slide.text}</Text>
            <Text style={{ color: tokens.faint, fontSize: 12 }}>{avisoDate(slide.date)}</Text>
          </View>
          {total > 1 ? (
            <View accessibilityRole="tablist" style={styles.dots}>
              {slides.map((s, i) => (
                <Pressable key={s.id} accessibilityRole="tab" accessibilityLabel={`Novidade ${i + 1}: ${s.title}`} accessibilityState={{ selected: i === current }} hitSlop={8} onPress={() => go(i)}
                  style={[styles.dot, { backgroundColor: i === current ? tokens.accent : tokens.line, width: i === current ? 18 : 8 }]} />
              ))}
            </View>
          ) : null}
          <View style={styles.foot}>
            {total > 1 ? (
              <Pressable accessibilityRole="button" accessibilityState={{ disabled: current === 0 }} disabled={current === 0} onPress={() => go(current - 1)}
                style={[styles.button, { borderColor: tokens.line, opacity: current === 0 ? 0.45 : 1 }]}>
                <ArrowLeft size={16} color={tokens.text} />
                <Text style={{ color: tokens.text, fontWeight: '700' }}>Voltar</Text>
              </Pressable>
            ) : <View />}
            <Pressable accessibilityRole="button" onPress={() => (last ? close() : go(current + 1))} style={[styles.button, { backgroundColor: tokens.primary, borderColor: tokens.primary }]}>
              <Text style={{ color: tokens.onPrimary, fontWeight: '800' }}>{last ? 'Bora' : nextLabel(current, total)}</Text>
              {!last ? <ArrowRight size={16} color={tokens.onPrimary} /> : null}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg },
  card: { width: '100%', maxWidth: 420, borderRadius: radius.lg, borderWidth: 1, padding: space.lg, gap: space.md },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  x: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  body: { alignItems: 'center', gap: space.sm, paddingVertical: space.sm },
  badge: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: space.xs },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { height: 8, borderRadius: 4 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.md },
  button: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.lg, borderRadius: radius.md, borderWidth: 1 },
});
