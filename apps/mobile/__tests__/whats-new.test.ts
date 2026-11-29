import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { clampSlide, nextLabel, pendingNovidades } from '@nacall/core/novidades';

const read = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8');
const aviso = (id: string, date: string) => ({ id, date, title: `Título ${id}`, text: 'Texto simples.' });

describe('janela Novidades no app (a mesma regra do site)', () => {
  test('abre só com as não vistas, publicadas depois da conta, da mais antiga para a mais nova', () => {
    const list = [aviso('pr-3', '2026-11-28T10:00:00Z'), aviso('pr-2', '2026-11-27T10:00:00Z'), aviso('pr-1', '2026-11-20T10:00:00Z')];
    expect(pendingNovidades(list, ['pr-3'], '2026-11-25T00:00:00Z').map((a) => a.id)).toEqual(['pr-2']);
    expect(pendingNovidades(list, [], null).map((a) => a.id)).toEqual(['pr-1', 'pr-2', 'pr-3']);
    expect(nextLabel(0, 3)).toBe('Próximo');
    expect(clampSlide(9, 3)).toBe(2);
  });

  test('o sino abre a janela sozinho, marca como vista ao fechar e tem "Ver em destaque"', () => {
    const bell = read('src/features/notifications/notifications.tsx');
    expect(bell).toMatch(/pendingNovidades\(avisos, read, createdAt\)/);
    expect(bell).toMatch(/const closeSlides = useCallback\(\(\) => \{ markRead\(slides\.map/);
    expect(bell).toMatch(/<WhatsNewModal slides=\{slides\}/);
    expect(bell).toMatch(/Ver em destaque/);
    const modal = read('src/features/notifications/whats-new.tsx');
    expect(modal).toMatch(/NOVIDADE · \$\{current \+ 1\} DE \$\{total\}/);
    expect(modal).toMatch(/last \? 'Bora'/);
  });
});
