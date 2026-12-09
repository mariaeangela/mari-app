// Metas do mês que ficaram sem ✓ passam pro mês seguinte sozinhas. Ao abrir o
// app, toda meta pendente de um mês que JÁ PASSOU vai pro mês atual (se pulou
// vários meses, cai direto no atual). `desde` guarda o mês em que ela nasceu, pra
// tela mostrar "desde out". As cumpridas ficam onde estavam.
// Devolve o MESMO objeto quando não há nada a mudar (o store usa isso pra saber
// se precisa gravar).
export function rolarMetas(d, mesHoje) {
  const metas = d.metas || {};
  const passados = Object.keys(metas).filter(k => k < mesHoje && (metas[k] || []).some(m => m && !m.feito)).sort();
  if (!passados.length) return d;
  const nx = { ...metas };
  const destino = [...(nx[mesHoje] || [])];
  const ids = new Set(destino.map(m => m && m.id));
  for (const k of passados) {
    const lista = nx[k] || [];
    nx[k] = lista.filter(m => m && m.feito);
    for (const m of lista) {
      if (!m || m.feito || ids.has(m.id)) continue;
      ids.add(m.id);
      destino.push({ ...m, desde: m.desde || k });
    }
  }
  nx[mesHoje] = destino;
  return { ...d, metas: nx };
}
