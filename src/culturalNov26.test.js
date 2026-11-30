// O bilhete de 30/nov/2026 tira do calendário cultural o que já terminou,
// guarda o que tem ☑ "fui" e o que ainda está em cartaz, e roda uma vez só.
import { describe, it, expect } from 'vitest';
import { ensureLimparCulturalNov26 } from './lifeStore.jsx';

describe('ensureLimparCulturalNov26 — limpa o passado do calendário cultural', () => {
  const base = () => ({ cultural: { itens: [
    { id: 'velho', nome: 'Expo que acabou', dataMax: '2026-10-12' },
    { id: 'velhoIr', nome: 'Acabou, tinha quando ir', dataMax: '2026-11-02', quandoIr: '2026-10-30' },
    { id: 'fui', nome: 'Acabou e eu fui', dataMax: '2026-09-01', fui: true },
    { id: 'hoje', nome: 'Termina hoje', dataMax: '2026-11-30' },
    { id: 'semData', nome: 'Sem data' },
  ] } });

  it('tira o passado sem "fui" e guarda o que saiu', () => {
    const d = ensureLimparCulturalNov26(base());
    expect(d.cultural.itens.map(i => i.id)).toEqual(['fui', 'hoje', 'semData']);
    expect(d.culturalPassadoApagado.map(i => i.id)).toEqual(['velho', 'velhoIr']);
  });

  it('roda uma vez só', () => {
    const d = ensureLimparCulturalNov26(base());
    const depois = { ...d, cultural: { itens: [...d.cultural.itens, { id: 'novo', nome: 'x', dataMax: '2026-01-01' }] } };
    expect(ensureLimparCulturalNov26(depois)).toBe(depois);
  });
});
