import { describe, it, expect } from 'vitest';
import { rolarMetas } from './metasRolar.js';

describe('rolarMetas', () => {
  it('pendente de mês passado vai pro mês atual com `desde`; cumprida fica', () => {
    const d = { metas: {
      '2026-10': [{ id: 'a', texto: 'ler', feito: false }, { id: 'b', texto: 'correr', feito: true }],
      '2026-11': [{ id: 'c', texto: 'nadar', feito: false, desde: '2026-09' }],
      '2026-12': [{ id: 'd', texto: 'já de dez', feito: false }],
    } };
    const r = rolarMetas(d, '2026-12');
    expect(r.metas['2026-10']).toEqual([{ id: 'b', texto: 'correr', feito: true }]);
    expect(r.metas['2026-11']).toEqual([]);
    expect(r.metas['2026-12'].map(m => [m.id, m.desde])).toEqual([['d', undefined], ['a', '2026-10'], ['c', '2026-09']]);
  });
  it('nada pendente no passado (ou mês futuro) devolve o mesmo objeto', () => {
    const d = { metas: { '2026-11': [{ id: 'b', feito: true }], '2027-01': [{ id: 'f', feito: false }] } };
    expect(rolarMetas(d, '2026-12')).toBe(d);
    expect(rolarMetas({}, '2026-12')).toEqual({});
  });
  it('não duplica se a mesma meta já está no mês atual', () => {
    const d = { metas: { '2026-11': [{ id: 'a', feito: false }], '2026-12': [{ id: 'a', feito: false }] } };
    expect(rolarMetas(d, '2026-12').metas['2026-12'].length).toBe(1);
  });
});
