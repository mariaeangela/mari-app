import { describe, it, expect } from 'vitest';
import { previsaoMenstruacao } from './saudeCalc.js';

const r = (data, fim) => ({ id: data, data, fim });

describe('previsaoMenstruacao', () => {
  it('sem pelo menos dois inícios, não prevê', () => {
    expect(previsaoMenstruacao([], '2026-09-10')).toBeNull();
    expect(previsaoMenstruacao([r('2026-08-20')], '2026-09-10')).toBeNull();
  });

  it('soma o ciclo médio ao último início', () => {
    const p = previsaoMenstruacao([r('2026-06-01'), r('2026-06-29'), r('2026-07-27'), r('2026-08-24')], '2026-09-10');
    expect(p.ciclo).toBe(28);
    expect(p.proxima).toBe('2026-09-21');
    expect(p.faltam).toBe(11);
    expect(p.amostra).toBe(3);
  });

  it('um mês esquecido (ciclo de 56 dias) fica fora da média', () => {
    const p = previsaoMenstruacao([r('2026-04-01'), r('2026-04-30'), r('2026-06-25'), r('2026-07-24')], '2026-08-01');
    expect(p.ciclo).toBe(29);
    expect(p.amostra).toBe(2);
  });

  it('a ordem dos registros não importa', () => {
    const p = previsaoMenstruacao([r('2026-08-24'), r('2026-06-01'), r('2026-07-27'), r('2026-06-29')], '2026-09-10');
    expect(p.proxima).toBe('2026-09-21');
  });

  it('quando a data prevista já passou, faltam fica negativo', () => {
    const p = previsaoMenstruacao([r('2026-07-01'), r('2026-07-29')], '2026-09-01');
    expect(p.proxima).toBe('2026-08-26');
    expect(p.faltam).toBe(-6);
  });

  it('a duração média sai dos registros com fim', () => {
    const p = previsaoMenstruacao([r('2026-07-01', '2026-07-05'), r('2026-07-29', '2026-08-02')], '2026-08-10');
    expect(p.duracao).toBe(5);
  });
});

import { lembreteMenstruacao } from './saudeCalc.js';
describe('lembreteMenstruacao', () => {
  const r = (data, fim) => ({ id: data, data, fim });
  const ciclos = [r('2026-08-01', '2026-08-05'), r('2026-08-29', '2026-09-02'), r('2026-09-26', '2026-09-30')]; // ciclo de 28 → próxima 24/10
  it('longe da data: nada', () => {
    expect(lembreteMenstruacao(ciclos, '2026-10-10')).toBeNull();
  });
  it('3 dias antes até 15 de atraso: lembra do primeiro dia', () => {
    expect(lembreteMenstruacao(ciclos, '2026-10-21')).toMatchObject({ tipo: 'inicio', proxima: '2026-10-24', faltam: 3 });
    expect(lembreteMenstruacao(ciclos, '2026-11-08')).toMatchObject({ tipo: 'inicio', faltam: -15 });
    expect(lembreteMenstruacao(ciclos, '2026-11-09')).toBeNull();
  });
  it('marcou o primeiro sem o último: lembra do último', () => {
    const regs = [...ciclos, r('2026-10-23')];
    expect(lembreteMenstruacao(regs, '2026-10-25')).toEqual({ tipo: 'fim', id: '2026-10-23', inicio: '2026-10-23', dia: 3 });
  });
  it('marcou o último: some', () => {
    expect(lembreteMenstruacao([...ciclos, r('2026-10-23', '2026-10-27')], '2026-10-28')).toBeNull();
  });
  it('sem previsão (um registro só) e sem aberto: nada', () => {
    expect(lembreteMenstruacao([r('2026-10-01', '2026-10-05')], '2026-10-29')).toBeNull();
  });
});
