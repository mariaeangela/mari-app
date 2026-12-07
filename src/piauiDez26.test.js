// Bilhete de 07/dez/2026: entram as edições novas da piauí sem duplicar e sem
// encostar nas marcas dela.
import { describe, it, expect } from 'vitest';
import { ensurePiauiDez26 } from './lifeStore.jsx';
import { PIAUI_EDICOES_DEZ26, PIAUI_MATERIAS_DEZ26 } from './piauiDez26.js';

describe('ensurePiauiDez26', () => {
  const base = () => ({
    reportagens: { edicoes: [{ n: 229, mes: 'outubro de 2025' }, { n: 243, mes: 'já tinha' }], materias: [{ id: 'pz229-01', ed: 229, tipo: 'reportagem', titulo: 'velha' }, { id: 'pz243-01', ed: 243, tipo: 'reportagem', titulo: 'minha' }] },
    reportagensMarcas: { 'pz229-01': { lida: true } },
  });
  it('acrescenta as novas, pula edição que já existe e não toca nas marcas', () => {
    const d = ensurePiauiDez26(base());
    expect(d.reportagens.edicoes.map(e => e.n)).toEqual([243, 242, 241.5, 241, 240, 239, 238, 237, 236, 235, 234, 233, 232, 231, 230, 229, 227, 226]);
    expect(d.reportagens.edicoes.find(e => e.n === 243).mes).toBe('já tinha');
    expect(d.reportagens.materias.filter(m => m.ed === 243)).toEqual([{ id: 'pz243-01', ed: 243, tipo: 'reportagem', titulo: 'minha' }]);
    expect(d.reportagens.materias.length).toBe(2 + PIAUI_MATERIAS_DEZ26.filter(m => m.ed !== 243).length);
    expect(d.reportagensMarcas).toEqual(base().reportagensMarcas);
    expect(ensurePiauiDez26(d)).toBe(d);
  });
  it('dados bem formados', () => {
    const eds = new Set(PIAUI_EDICOES_DEZ26.map(e => e.n));
    for (const m of PIAUI_MATERIAS_DEZ26) {
      expect(eds.has(m.ed)).toBe(true);
      expect(['reportagem', 'esquina', 'outro']).toContain(m.tipo);
      expect(m.titulo.length).toBeGreaterThan(1);
    }
    expect(PIAUI_EDICOES_DEZ26.find(e => e.n === 241.5).rotulo).toBe('piuí');
  });
});

describe('ensurePiauiDez26 depois da 1ª leva', () => {
  it('quem já tinha rodado a 1ª leva (flag antiga) ganha só as edições que faltavam', () => {
    const eds1 = PIAUI_EDICOES_DEZ26.filter(e => ![227, 230, 231, 232, 233, 235].includes(e.n));
    const d0 = { piauiDez26: true, reportagens: { edicoes: eds1, materias: PIAUI_MATERIAS_DEZ26.filter(m => eds1.some(e => e.n === m.ed)) } };
    const d = ensurePiauiDez26(d0);
    expect(d.reportagens.edicoes.length).toBe(PIAUI_EDICOES_DEZ26.length);
    expect(d.reportagens.materias.length).toBe(PIAUI_MATERIAS_DEZ26.length);
    expect(new Set(d.reportagens.materias.map(m => m.id)).size).toBe(PIAUI_MATERIAS_DEZ26.length);
  });
});
