// Bilhete de 03/dez/2026: saem as Próximas leituras não lidas; os lidos ficam.
import { describe, it, expect } from 'vitest';
import { ensureLeiturasSoLidos } from './lifeStore.jsx';

describe('ensureLeiturasSoLidos', () => {
  it('fica só com os lidos, uma vez só', () => {
    const d = ensureLeiturasSoLidos({ leituras: [
      { id: 'a', titulo: 'Lido', lido: true, lidoEm: [2025] },
      { id: 'b', titulo: 'Na estante' },
      { id: 'c', titulo: 'Não tenho', tenho: false },
    ], acompLeituras: [{ id: 'x' }] });
    expect(d.leituras.map(l => l.id)).toEqual(['a']);
    expect(d.acompLeituras).toEqual([{ id: 'x' }]);
    expect(ensureLeiturasSoLidos(d)).toBe(d);
  });
});
