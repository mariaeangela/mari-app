// Aba "Life": hub pessoal. Seção "Listas de compras" funcional; demais seções
// ainda em placeholder (vamos desenhar uma a uma).
import { useState, useEffect, useRef, createContext, useContext } from 'react';
import { useLife, MOEDAS, simboloMoeda, getOrcamentoViagem } from './lifeStore.jsx';
import { useCalendar } from './calendarStore.jsx';
import { EXERCICIO_BY_ID, subtipoCanon, fmtKm, fmtTempo, parseTempo } from './calendarConfig.js';
import { eventOccursOn } from './Calendario.jsx';
import { useNav } from './nav.jsx';
import { useSaved } from './savedStore.jsx';
import { exportarTexto, exportarJSON } from './exportar.js';
import { lerLixeira, listarBackups, lerBackup, restaurarBackup } from './cloud.js';
// Campos de dinheiro que aceitam conta — as três peças moram em `conta.jsx` agora
// (estavam duplicadas aqui e em GastosDetalhado, e a cópia de lá nasceu sem a trava).
import { evalValor, contaInvalida, PreviaConta } from './conta.jsx';
// Aba "Gastos detalhados" da VF: componente próprio e INDEPENDENTE (cópia, não
// linkada à Retrospectiva, que vai ser aposentada).
import GastosDetalhado from './GastosDetalhado.jsx';
import { previsaoMenstruacao } from './saudeCalc.js';

// A Life é dividida em ABAS (ago/2026, a pedido da Mari: estava complexa demais).
// Duas de conteúdo — Planos e Estudo —, a Saúde e "Seus dados" (exportar, cópias
// e versões do servidor), que antes ficava espremido no fim da lista de cards.
// A Vida Financeira saiu daqui há mais tempo (aba VF própria). A Saúde tinha ido
// pra Retrospectiva em ago/2026 e VOLTOU em set/2026: é canto pessoal do dia a
// dia (a próxima consulta, o remédio de agora), não retrospectiva. As contagens
// do ano vieram junto — Saúde é uma coisa só, num lugar só.
//
// set/2026: a aba Estudos deixou de ter um card "Estudos" que abria OUTRA tela de
// cards. Os cards de dentro subiram pra aba: Acompanhamento de leituras, Idiomas
// (o Inglês mora dentro), Reportagens, Temas (os tópicos que ela cria — Rússia,
// Filosofia…) e Aprendizados. Legendas foi pra aba Planos.
// nov/2026: Reportagens saiu daqui e foi pro Explorar, ao lado do Calendário cultural.
const SECOES = [
  { id: 'planos',         label: 'Planos',         desc: 'projetos com info + checklist',    cor: '#6b7a99' },
  { id: 'compras',        label: 'Compras',        desc: 'o que você quer comprar',          cor: '#ff8a3d' },
  { id: 'viagens',        label: 'Viagens',        desc: 'pra onde e quando',                cor: '#19b3a6' },
  { id: 'legendas',       label: 'Legendas',       desc: 'frases salvas pra reusar',         cor: '#c2548f' },
  { id: 'acomp',          label: 'Acompanhamento de leituras', desc: 'o livro que você está lendo, de perto', cor: '#7e57c2' },
  { id: 'idiomas',        label: 'Idiomas',        desc: 'inglês',                           cor: '#3f7cac' },
  { id: 'temas',          label: 'Temas',          desc: 'os assuntos que você estuda',      cor: '#5c6bc0' },
  { id: 'aprendizados',   label: 'Aprendizados',   desc: 'o que você aprendeu',              cor: '#c78a3a' },
];
// Saúde e "Seus dados" não têm cards: a aba já abre o conteúdo (secoes: []).
const ABAS_LIFE = [
  { id: 'planos', label: 'Planos', secoes: ['planos', 'compras', 'viagens', 'legendas'] },
  { id: 'estudo', label: 'Estudos', secoes: ['acomp', 'idiomas', 'temas', 'aprendizados'] },
  { id: 'saude',  label: 'Saúde', secoes: [] },
  { id: 'dados',  label: 'Seus dados', secoes: [] },
];
const ABA_DA_SECAO = (id) => (ABAS_LIFE.find(a => a.secoes.includes(id)) || ABAS_LIFE[0]).id;

// estilos
const inputStyle = { width: '100%', padding: '10px 12px', border: '1px solid #e2e2e2', borderRadius: 10, fontSize: 14, fontFamily: 'inherit', boxSizing: 'border-box', background: '#fff', color: '#222' };
const labelStyle = { fontSize: 11, color: '#999', letterSpacing: '0.5px', textTransform: 'uppercase', display: 'block', marginBottom: 5, marginTop: 14 };
const overlay = { position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' };
const sheet = { background: '#fafafa', width: '100%', maxWidth: 480, maxHeight: '92vh', overflowY: 'auto', borderRadius: '20px 20px 0 0', padding: '20px 20px 28px' };

const COR = '#ff8a3d';
const LISTAS_FIXAS = [{ id: 'geral', nome: 'Geral' }, { id: 'algumdia', nome: 'Algum dia' }, { id: 'internacional', nome: 'Internacional' }];
const fmtData = (s) => { const [y, m, d] = s.split('-'); return `${d}/${m}`; };

// ---- Vida financeira: helpers ----
const COR_FIN = '#54c08a';
// Listas fixas de categoria e finalidade oferecidas ao preencher um ativo (na
// ordem que a Mari definiu). São só as OPÇÕES da seleção: valores antigos fora
// destas listas (ex.: "CDB") continuam na carteira e aparecem ao editar aquele
// ativo, mas não viram chip pra novos. O "+ nova" segue criando outras.
const FIN_CATEGORIAS = ['Renda Fixa', 'Ações', 'ETF', 'Cripto', 'FGTS', 'Previdência Privada'];
const FIN_FINALIDADES = ['Aposentadoria', 'Aposta', 'Investimento', 'Reserva de emergência', 'Viagem', 'Vida'];
// As 13 categorias fixas de GASTOS, na ordem que a Mari definiu. Grafia igual à
// dos dados ("Presentes", "Skin care") pra casar com o que já está gravado. Tudo
// tem que cair numa destas; se aparecer gasto fora delas, o card avisa (não some).
const GASTO_CATEGORIAS = ['Fixos', 'Mercado', 'Uber', 'Trabalho', 'Mãe', 'Saúde', 'Viagem', 'Coisas', 'Roupa', 'Skin care', 'Bobeira', 'Rolês', 'Presentes'];
const gastoCatRank = (c) => { const i = GASTO_CATEGORIAS.indexOf(c); return i === -1 ? 99 : i; };
const FIN_PALETTE = ['#54c08a', '#5c6bc0', '#ff8a3d', '#c2548f', '#19b3a6', '#c78a3a', '#8d6e63', '#6b7a99', '#a8516a', '#9844a7', '#2f746d', '#b24624'];
const MES_ABREV = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
// Dinheiro nas abas financeiras (Carteira, Salários, Gastos): número inteiro
// ARREDONDADO, separador de milhar por vírgula (2,900 / 4,500), zero casas
// decimais — preferência da Mari. Nada de "2k". Usa en-US só pra ter a vírgula
// como separador de milhar; o "R$" na frente é fixo.
const fmtBRL = (n) => 'R$ ' + Math.round(Number(n) || 0).toLocaleString('en-US');
// "curto" não abrevia mais (nada de k/M): é o mesmo formato inteiro.
const fmtBRLcurto = fmtBRL;
const fmtMes = (ym) => { const [y, m] = ym.split('-'); return `${MES_ABREV[(+m) - 1]}/${y.slice(2)}`; };
const fmtMesLongo = (ym) => { const [y, m] = ym.split('-'); return `${MES_ABREV[(+m) - 1]} de ${y}`; };
const fmtUSD = (n) => 'US$ ' + (Number(n) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Privacidade da Vida Financeira: quando `oculto`, só os VALORES (dentro de <V>)
// ficam borrados; rótulos/categorias seguem legíveis. Provider na FinancasSection;
// os sub-componentes/gráficos consomem via useContext(PrivacyCtx).
const PrivacyCtx = createContext(false);
function V({ children, style }) {
  const o = useContext(PrivacyCtx);
  return <span style={{ filter: o ? 'blur(6px)' : 'none', transition: 'filter .15s', display: 'inline-block', userSelect: o ? 'none' : 'auto', ...style }}>{children}</span>;
}
// Valor de um ativo em R$ (converte de USD pela cotação `rate` quando moeda === 'USD').
const valorBRL = (h, rate) => (h.moeda === 'USD' ? (Number(h.valor) || 0) * (Number(rate) || 0) : (Number(h.valor) || 0));
// Total da CARTEIRA (exclui itens marcados como `externo`, ex.: FGTS).
const totalCarteiraBRL = (holdings, rate) => (holdings || []).filter(h => !h.externo).reduce((s, h) => s + valorBRL(h, rate), 0);
// Cotação travada de cada mês (cada snapshot guarda a sua em `usdRate`).
const rateOf = (snap) => Number(snap?.usdRate) || 0;
// Busca a cotação USD→BRL: mês atual (ou futuro) usa a cotação ao vivo; mês passado
// usa o fechamento do último dia útil daquele mês (histórico da AwesomeAPI).
async function fetchUsdRate(mes) {
  try {
    const agora = new Date();
    const mesAtual = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`;
    if (!mes || mes >= mesAtual) {
      const j = await (await fetch('https://economia.awesomeapi.com.br/json/last/USD-BRL')).json();
      return parseFloat(j?.USDBRL?.bid) || null;
    }
    const [y, m] = mes.split('-');
    const ultimo = new Date(+y, +m, 0).getDate();
    const arr = await (await fetch(`https://economia.awesomeapi.com.br/json/daily/USD-BRL/?start_date=${y}${m}01&end_date=${y}${m}${String(ultimo).padStart(2, '0')}`)).json();
    return parseFloat(arr?.[0]?.bid) || null; // [0] = dia mais recente do intervalo
  } catch { return null; }
}

function ComprasForm({ editing, listaAtual, listas, onClose }) {
  const life = useLife();
  const [titulo, setTitulo] = useState(editing?.titulo || '');
  const [listaId, setListaId] = useState(editing?.listaId || listaAtual);
  const [orcamento, setOrcamento] = useState(editing?.orcamento || '');
  const [moeda, setMoeda] = useState(editing?.moeda || 'BRL');
  const [grupo, setGrupo] = useState(editing?.grupo || '');
  const [pais, setPais] = useState(editing?.pais || '');
  const [dataLimite, setDataLimite] = useState(editing?.dataLimite || '');
  const [links, setLinks] = useState(editing?.links?.length ? editing.links : ['']);
  const gruposExist = [...new Set((life.compras.itens || []).map(i => i.grupo).filter(Boolean))];

  const setLink = (i, v) => setLinks(links.map((l, j) => j === i ? v : l));
  const podeSalvar = titulo.trim().length > 0;
  const salvar = () => {
    if (!podeSalvar) return;
    const obj = {
      titulo: titulo.trim(), listaId,
      orcamento: orcamento || undefined,
      moeda,
      grupo: grupo.trim() || undefined,
      pais: pais.trim() || undefined,
      dataLimite: dataLimite || undefined,
      links: links.map(l => l.trim()).filter(Boolean),
    };
    if (editing) life.updateComprasItem({ ...editing, ...obj });
    else life.addComprasItem(obj);
    onClose();
  };

  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{editing ? 'Editar' : 'Nova compra'}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>

        <label style={labelStyle}>O que comprar</label>
        <input value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="ex.: bolsa de couro preta" style={inputStyle} />

        <label style={labelStyle}>Lista</label>
        <select value={listaId} onChange={e => setListaId(e.target.value)} style={inputStyle}>
          {listas.map(l => <option key={l.id} value={l.id}>{l.nome}</option>)}
        </select>

        <label style={labelStyle}>Quanto posso gastar (opcional)</label>
        <div style={{ display: 'flex', gap: 8 }}>
          <select value={moeda} onChange={e => setMoeda(e.target.value)} style={{ ...inputStyle, width: 92, flexShrink: 0 }}>
            {MOEDAS.map(m => <option key={m.id} value={m.id}>{m.simbolo}</option>)}
          </select>
          <input type="number" inputMode="decimal" value={orcamento} onChange={e => setOrcamento(e.target.value)} placeholder="ex.: 500" style={inputStyle} />
        </div>

        <label style={labelStyle}>Sublista / grupo (opcional)</label>
        <input list="compras-grupos" value={grupo} onChange={e => setGrupo(e.target.value)} placeholder="ex.: Bolsas, Maquiagem…" style={inputStyle} />
        <datalist id="compras-grupos">{gruposExist.map(g => <option key={g} value={g} />)}</datalist>

        <label style={labelStyle}>Em qual país comprar (opcional)</label>
        <input value={pais} onChange={e => setPais(e.target.value)} placeholder="ex.: Estados Unidos, Japão…" style={inputStyle} />

        <label style={labelStyle}>Data limite (opcional — deixe vazio se não tem)</label>
        <input type="date" value={dataLimite} onChange={e => setDataLimite(e.target.value)} style={inputStyle} />

        <label style={labelStyle}>Links (opcional)</label>
        {links.map((l, i) => (
          <div key={i} style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
            <input value={l} onChange={e => setLink(i, e.target.value)} placeholder="https://…" style={inputStyle} />
            {links.length > 1 && <button onClick={() => setLinks(links.filter((_, j) => j !== i))} style={{ border: '1px solid #e2e2e2', borderRadius: 10, background: '#fff', color: '#999', cursor: 'pointer', padding: '0 12px' }}>×</button>}
          </div>
        ))}
        <button onClick={() => setLinks([...links, ''])} style={{ background: 'none', border: 'none', color: COR, fontSize: 13, fontWeight: 700, cursor: 'pointer', padding: 0 }}>+ outro link</button>

        <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
          {editing && <button onClick={() => { life.deleteComprasItem(editing.id); onClose(); }} style={{ padding: '12px 16px', borderRadius: 11, border: '1px solid #f0c0c0', background: '#fff', color: '#d05050', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Apagar</button>}
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, padding: '12px 0', borderRadius: 11, border: 'none', background: podeSalvar ? '#111' : '#ccc', color: '#fff', fontSize: 14, fontWeight: 700, cursor: podeSalvar ? 'pointer' : 'default' }}>{editing ? 'Salvar' : 'Adicionar'}</button>
        </div>
      </div>
    </div>
  );
}

function ComprasSection({ onBack, listaInicial, onConsumeLista }) {
  const life = useLife();
  const listas = [...LISTAS_FIXAS, ...life.compras.listas];
  const [listaSel, setListaSel] = useState(listaInicial || 'geral');
  useEffect(() => {
    if (listaInicial) { setListaSel(listaInicial); onConsumeLista && onConsumeLista(); }
  }, [listaInicial]); // eslint-disable-line
  const [form, setForm] = useState(null);      // { editing? }
  const [novaLista, setNovaLista] = useState('');
  const [criandoLista, setCriandoLista] = useState(false);
  const [gerenciar, setGerenciar] = useState(false);

  const itensLista = life.compras.itens.filter(i => i.listaId === listaSel);
  // ordena por data limite (mais próxima primeiro; sem data por último); já comprados ficam no fim.
  const porData = (a, b) => {
    if (!!a.comprado !== !!b.comprado) return a.comprado ? 1 : -1;
    return (a.dataLimite || '9999-99-99').localeCompare(b.dataLimite || '9999-99-99');
  };
  const semGrupo = itensLista.filter(i => !i.grupo).sort(porData);
  const gruposOrdem = [];
  itensLista.forEach(i => { if (i.grupo && !gruposOrdem.includes(i.grupo)) gruposOrdem.push(i.grupo); });
  const grupos = gruposOrdem.map(g => ({ nome: g, itens: itensLista.filter(i => i.grupo === g).sort(porData) }));
  const itemRow = (it) => {
    const meta = [it.orcamento ? simboloMoeda(it.moeda) + ' ' + it.orcamento : null, it.pais || null, it.dataLimite ? fmtData(it.dataLimite) : null].filter(Boolean).join(' · ');
    return (
      <div key={it.id} style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#fff', border: '1px solid #eee', borderRadius: 10, padding: '10px 12px', marginBottom: 6 }}>
        <span onClick={() => life.toggleComprado(it.id)} style={{ fontSize: 19, color: it.comprado ? '#54c08a' : '#ccc', cursor: 'pointer' }}>{it.comprado ? '☑' : '☐'}</span>
        <div onClick={() => setForm({ editing: it })} style={{ flex: 1, cursor: 'pointer' }}>
          <div style={{ fontSize: 14, color: '#222', textDecoration: it.comprado ? 'line-through' : 'none', opacity: it.comprado ? 0.5 : 1 }}>{it.titulo}</div>
          {meta && <div style={{ fontSize: 11.5, color: '#999', marginTop: 2 }}>{meta}</div>}
        </div>
        {(it.links || []).map((l, i) => (
          <a key={i} href={l} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} style={{ color: COR, fontWeight: 700, textDecoration: 'none', fontSize: 15 }}>↗</a>
        ))}
      </div>
    );
  };

  const criarLista = () => {
    if (!novaLista.trim()) { setCriandoLista(false); return; }
    const id = life.addComprasLista(novaLista.trim());
    setNovaLista(''); setCriandoLista(false); setListaSel(id);
  };

  return (
    <div style={{ padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 18, padding: 0 }}>&larr; Life</button>
      <div style={{ width: 36, height: 4, background: COR, borderRadius: 4, marginBottom: 12 }} />
      <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: '#111', margin: '0 0 16px' }}>Listas de compras</h2>

      {/* seletor de listas */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', flex: 1, paddingBottom: 4 }}>
        {listas.map(l => (
          <button key={l.id} onClick={() => setListaSel(l.id)} style={{
            whiteSpace: 'nowrap', padding: '7px 14px', borderRadius: 20, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', flexShrink: 0,
            border: '1px solid ' + (listaSel === l.id ? COR : '#e2e2e2'),
            background: listaSel === l.id ? COR + '1c' : '#fff', color: listaSel === l.id ? '#7a3d12' : '#888',
          }}>{l.nome}</button>
        ))}
        {criandoLista ? (
          <input autoFocus value={novaLista} onChange={e => setNovaLista(e.target.value)} onBlur={criarLista}
            onKeyDown={e => e.key === 'Enter' && criarLista()} placeholder="nome da lista" style={{ ...inputStyle, width: 140, flexShrink: 0, padding: '7px 12px' }} />
        ) : (
          <button onClick={() => setCriandoLista(true)} style={{ whiteSpace: 'nowrap', padding: '7px 12px', borderRadius: 20, fontSize: 13, fontWeight: 700, cursor: 'pointer', flexShrink: 0, border: '1px dashed #ccc', background: '#fff', color: '#999' }}>+ lista</button>
        )}
        {life.compras.listas.length > 0 && <button onClick={() => setGerenciar(true)} title="gerenciar listas" style={{ whiteSpace: 'nowrap', padding: '7px 11px', borderRadius: 20, fontSize: 14, cursor: 'pointer', flexShrink: 0, border: '1px solid #e2e2e2', background: '#fff', color: '#999' }}>⚙</button>}
        </div>
        <button onClick={() => setForm({})} title="adicionar compra" style={{ width: 42, height: 42, borderRadius: 12, border: 'none', background: '#111', color: '#fff', fontSize: 24, cursor: 'pointer', lineHeight: 1, flexShrink: 0 }}>+</button>
      </div>


      {/* itens (agrupados por sublista quando têm `grupo`) */}
      {itensLista.length === 0 ? (
        <p style={{ textAlign: 'center', color: '#bbb', fontSize: 13, padding: '30px 0', fontStyle: 'italic' }}>Nada nesta lista ainda. Toque no + acima.</p>
      ) : (
        <>
          {semGrupo.map(itemRow)}
          {grupos.map(g => (
            <div key={g.nome} style={{ marginTop: 16 }}>
              <div style={{ fontSize: 11.5, color: '#7a3d12', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.3px', marginBottom: 7 }}>{g.nome}</div>
              {g.itens.map(itemRow)}
            </div>
          ))}
        </>
      )}

      {form && <ComprasForm editing={form.editing} listaAtual={listaSel} listas={listas} onClose={() => setForm(null)} />}

      {gerenciar && (
        <div onClick={() => setGerenciar(false)} style={overlay}>
          <div onClick={e => e.stopPropagation()} style={sheet}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>Gerenciar listas</h3>
              <button onClick={() => setGerenciar(false)} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
            </div>
            {life.compras.listas.map((l, idx) => (
              <div key={l.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 0', borderBottom: '1px solid #f3f3f3' }}>
                <span style={{ flex: 1, fontSize: 14, color: '#222', fontWeight: 600 }}>{l.nome}</span>
                <button onClick={() => life.moveComprasLista(l.id, -1)} disabled={idx === 0} style={{ border: '1px solid #e2e2e2', borderRadius: 8, background: '#fff', color: idx === 0 ? '#ddd' : '#777', cursor: idx === 0 ? 'default' : 'pointer', width: 30, height: 30, fontSize: 14 }}>↑</button>
                <button onClick={() => life.moveComprasLista(l.id, 1)} disabled={idx === life.compras.listas.length - 1} style={{ border: '1px solid #e2e2e2', borderRadius: 8, background: '#fff', color: idx === life.compras.listas.length - 1 ? '#ddd' : '#777', cursor: idx === life.compras.listas.length - 1 ? 'default' : 'pointer', width: 30, height: 30, fontSize: 14 }}>↓</button>
                <button onClick={() => { if (window.confirm(`Apagar a lista "${l.nome}"? Os itens dela vão para a Geral.`)) { if (listaSel === l.id) setListaSel('geral'); life.deleteComprasLista(l.id); } }} style={{ border: '1px solid #f0c0c0', borderRadius: 8, background: '#fff', color: '#d05050', cursor: 'pointer', padding: '0 10px', height: 30, fontSize: 12, fontWeight: 700 }}>Apagar</button>
              </div>
            ))}
            <p style={{ fontSize: 11.5, color: '#aaa', marginTop: 12, lineHeight: 1.5 }}>As listas fixas (Geral, Algum dia, Internacional) não entram aqui. Apagar move os itens da lista para a Geral.</p>
          </div>
        </div>
      )}
    </div>
  );
}

const COR_PLANOS = '#6b7a99';

function InfoForm({ planoId, editing, onClose }) {
  const life = useLife();
  const [titulo, setTitulo] = useState(editing?.titulo || '');
  const [texto, setTexto] = useState(editing?.texto || '');
  const podeSalvar = titulo.trim() || texto.trim();
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{editing ? 'Editar' : 'Nova informação'}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <label style={labelStyle}>Título</label>
        <input value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="ex.: Segurança em primeiro lugar" style={inputStyle} />
        <label style={labelStyle}>Texto</label>
        <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={6} style={{ ...inputStyle, resize: 'vertical' }} />
        <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
          {editing && <button onClick={() => { life.deletePlanoInfo(editing.id); onClose(); }} style={{ padding: '12px 16px', borderRadius: 11, border: '1px solid #f0c0c0', background: '#fff', color: '#d05050', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Apagar</button>}
          <button onClick={() => { if (podeSalvar) { life.savePlanoInfo({ id: editing?.id, planoId, titulo: titulo.trim(), texto: texto.trim() }); onClose(); } }} disabled={!podeSalvar} style={{ flex: 1, padding: '12px 0', borderRadius: 11, border: 'none', background: podeSalvar ? '#111' : '#ccc', color: '#fff', fontSize: 14, fontWeight: 700, cursor: podeSalvar ? 'pointer' : 'default' }}>{editing ? 'Salvar' : 'Adicionar'}</button>
        </div>
      </div>
    </div>
  );
}

// Editor de um item de checklist de Planos — reutilizado na Hoje, no Calendário
// e no próprio Planos. Permite editar o texto, mudar o prazo, marcar/desmarcar
// e apagar, sem precisar ir até Life › Planos.
export function PlanoCheckSheet({ item, onClose }) {
  const life = useLife();
  // lê o item AO VIVO do store (pra toggle/prazo refletirem na hora); cai no
  // snapshot recebido se o item já tiver sido apagado.
  const live = (life.planos?.itens || []).find(x => x.id === item.id) || item;
  const [texto, setTexto] = useState(live.texto || '');
  const nome = (life.planos?.lista || []).find(p => p.id === live.planoId)?.nome;
  const podeSalvar = !!texto.trim();
  const salvar = () => { if (podeSalvar) { if (texto.trim() !== live.texto) life.setPlanoCheckTexto(live.id, texto.trim()); onClose(); } };
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>Editar item</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        {nome && <p style={{ fontSize: 12, color: COR_PLANOS, fontWeight: 700, margin: '0 0 6px' }}>{nome}</p>}

        <div onClick={() => life.togglePlanoCheck(live.id)} style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', padding: '8px 0' }}>
          <span style={{ fontSize: 22, color: live.feito ? '#54c08a' : '#ccc' }}>{live.feito ? '☑' : '☐'}</span>
          <span style={{ fontSize: 13.5, color: '#555' }}>{live.feito ? 'Concluído (tocar pra desmarcar)' : 'Marcar como concluído'}</span>
        </div>

        <label style={labelStyle}>Texto</label>
        <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={3} autoFocus style={{ ...inputStyle, resize: 'vertical' }} />

        <label style={labelStyle}>Prazo (opcional)</label>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input type="date" value={live.prazo || ''} onChange={e => life.setPlanoCheckPrazo(live.id, e.target.value)} style={{ ...inputStyle, width: 'auto' }} />
          {live.prazo && <button onClick={() => life.setPlanoCheckPrazo(live.id, '')} style={{ background: 'none', border: 'none', color: '#999', fontSize: 12.5, cursor: 'pointer' }}>limpar</button>}
        </div>

        <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
          <button onClick={() => { life.deletePlanoCheck(live.id); onClose(); }} style={{ padding: '12px 16px', borderRadius: 11, border: '1px solid #f0c0c0', background: '#fff', color: '#d05050', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Apagar</button>
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, padding: '12px 0', borderRadius: 11, border: 'none', background: podeSalvar ? '#111' : '#ccc', color: '#fff', fontSize: 14, fontWeight: 700, cursor: podeSalvar ? 'pointer' : 'default' }}>Salvar</button>
        </div>
      </div>
    </div>
  );
}

function PlanoView({ plano, onBack }) {
  const life = useLife();
  const [aba, setAba] = useState('check');
  const [infoForm, setInfoForm] = useState(null);
  const [infoAberta, setInfoAberta] = useState(null);
  const [novoCheck, setNovoCheck] = useState('');
  const [editCheck, setEditCheck] = useState(null);
  const infos = life.planos.infos.filter(i => i.planoId === plano.id);
  // Ordem: feitos por último; entre os pendentes, por prazo (mais próximo primeiro),
  // e os sem prazo depois dos com prazo.
  const checks = life.planos.itens.filter(i => i.planoId === plano.id)
    .sort((a, b) => (a.feito ? 1 : 0) - (b.feito ? 1 : 0) || (a.prazo || '￿').localeCompare(b.prazo || '￿'));
  const feitos = checks.filter(c => c.feito).length;
  const addCheck = () => { if (novoCheck.trim()) { life.addPlanoCheck(plano.id, novoCheck.trim()); setNovoCheck(''); } };

  return (
    <div style={{ padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 18, padding: 0 }}>&larr; Planos</button>
      <div style={{ width: 36, height: 4, background: COR_PLANOS, borderRadius: 4, marginBottom: 12 }} />
      <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: '#111', margin: '0 0 10px' }}>{plano.nome}</h2>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, fontSize: 12.5, color: '#888' }}>
        <span>Prazo (opcional):</span>
        <input type="date" value={plano.prazo || ''} onChange={e => life.setPlanoPrazo(plano.id, e.target.value)} style={{ ...inputStyle, width: 'auto', padding: '5px 10px', fontSize: 13 }} />
      </div>

      <div style={{ display: 'flex', gap: 6, marginBottom: 16 }}>
        {[['check', `Check list${checks.length ? ` (${feitos}/${checks.length})` : ''}`], ['info', 'Informações']].map(([id, label]) => (
          <button key={id} onClick={() => setAba(id)} style={{
            padding: '6px 14px', borderRadius: 20, fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
            border: '1px solid ' + (aba === id ? COR_PLANOS : '#e2e2e2'), background: aba === id ? COR_PLANOS + '1c' : '#fff', color: aba === id ? '#3e4a5e' : '#888',
          }}>{label}</button>
        ))}
      </div>

      {aba === 'info' && (
        <>
          {infos.length === 0 && <p style={{ color: '#bbb', fontSize: 13, fontStyle: 'italic', padding: '20px 0' }}>Sem informações ainda.</p>}
          {infos.map(info => {
            const aberta = infoAberta === info.id;
            return (
              <div key={info.id} style={{ background: '#fff', border: '1px solid #eee', borderRadius: 10, marginBottom: 8, overflow: 'hidden' }}>
                <div onClick={() => setInfoAberta(aberta ? null : info.id)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 14px', cursor: 'pointer' }}>
                  <span style={{ flex: 1, fontFamily: "'Playfair Display', serif", fontSize: 15, fontWeight: 700, color: '#222' }}>{info.titulo}</span>
                  <span style={{ color: '#bbb', fontSize: 13 }}>{aberta ? '▾' : '▸'}</span>
                </div>
                {aberta && (
                  <div style={{ padding: '0 14px 14px' }}>
                    <p style={{ fontFamily: "'Lora', serif", fontSize: 14, lineHeight: 1.7, color: '#333', whiteSpace: 'pre-line', margin: 0 }}>{info.texto}</p>
                    <button onClick={() => setInfoForm({ editing: info })} style={{ background: 'none', border: 'none', color: COR_PLANOS, fontSize: 12, fontWeight: 700, cursor: 'pointer', padding: '8px 0 0' }}>editar</button>
                  </div>
                )}
              </div>
            );
          })}
          <button onClick={() => setInfoForm({})} style={{ width: '100%', marginTop: 8, padding: '11px 0', borderRadius: 11, border: '1px dashed #bbb', background: '#fff', color: '#555', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>+ informação</button>
        </>
      )}

      {aba === 'check' && (
        <>
          <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
            <input value={novoCheck} onChange={e => setNovoCheck(e.target.value)} onKeyDown={e => e.key === 'Enter' && addCheck()} placeholder="novo item do checklist" style={inputStyle} />
            <button onClick={addCheck} style={{ border: 'none', borderRadius: 10, background: '#111', color: '#fff', cursor: 'pointer', padding: '0 16px', fontSize: 18 }}>+</button>
          </div>
          {checks.map(c => {
            const vencido = c.prazo && !c.feito && c.prazo < hojeKey();
            return (
            <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#fff', border: '1px solid #eee', borderRadius: 10, padding: '10px 12px', marginBottom: 6 }}>
              <span onClick={() => life.togglePlanoCheck(c.id)} style={{ fontSize: 19, color: c.feito ? '#54c08a' : '#ccc', cursor: 'pointer' }}>{c.feito ? '☑' : '☐'}</span>
              <span onClick={() => setEditCheck(c)} title="tocar pra editar" style={{ flex: 1, fontSize: 14, color: '#222', textDecoration: c.feito ? 'line-through' : 'none', opacity: c.feito ? 0.5 : 1, cursor: 'pointer' }}>{c.texto}</span>
              <label title="data máxima (opcional)" style={{ position: 'relative', cursor: 'pointer', fontSize: 11.5, fontWeight: 700, whiteSpace: 'nowrap', flexShrink: 0, opacity: c.feito ? 0.5 : 1, color: c.prazo ? (vencido ? '#d05050' : COR_PLANOS) : '#cfcfcf' }}>
                {c.prazo ? fmtData(c.prazo) : '+ prazo'}
                <input type="date" value={c.prazo || ''} onChange={e => life.setPlanoCheckPrazo(c.id, e.target.value)} style={{ position: 'absolute', inset: 0, width: '100%', opacity: 0, cursor: 'pointer' }} />
              </label>
              <span onClick={() => life.deletePlanoCheck(c.id)} style={{ color: '#ccc', cursor: 'pointer', fontSize: 16 }}>×</span>
            </div>
            );
          })}
        </>
      )}

      {infoForm && <InfoForm planoId={plano.id} editing={infoForm.editing} onClose={() => setInfoForm(null)} />}
      {editCheck && <PlanoCheckSheet item={editCheck} onClose={() => setEditCheck(null)} />}
    </div>
  );
}

function PlanosSection({ onBack }) {
  const life = useLife();
  const [planoSel, setPlanoSel] = useState(null);
  const [criando, setCriando] = useState(false);
  const [nome, setNome] = useState('');
  const [gerenciar, setGerenciar] = useState(false);

  if (planoSel) {
    const p = life.planos.lista.find(x => x.id === planoSel);
    if (p) return <PlanoView plano={p} onBack={() => setPlanoSel(null)} />;
  }
  const criar = () => { if (!nome.trim()) { setCriando(false); return; } const id = life.addPlano(nome.trim()); setNome(''); setCriando(false); setPlanoSel(id); };

  return (
    <div style={{ padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 18, padding: 0 }}>&larr; Life</button>
      <div style={{ width: 36, height: 4, background: COR_PLANOS, borderRadius: 4, marginBottom: 12 }} />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 16 }}>
        <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: '#111', margin: 0 }}>Planos</h2>
        {life.planos.lista.length > 1 && <button onClick={() => setGerenciar(true)} title="reordenar / gerenciar planos" style={{ flexShrink: 0, border: '1px solid #e2e2e2', borderRadius: 20, background: '#fff', color: '#999', cursor: 'pointer', padding: '7px 11px', fontSize: 14 }}>⚙</button>}
      </div>
      {life.planos.lista.map(p => {
        const total = life.planos.itens.filter(i => i.planoId === p.id).length;
        const feitos = life.planos.itens.filter(i => i.planoId === p.id && i.feito).length;
        return (
          <button key={p.id} onClick={() => setPlanoSel(p.id)} style={{ display: 'block', width: '100%', textAlign: 'left', background: COR_PLANOS + '12', border: '1px solid ' + COR_PLANOS + '33', borderRadius: 14, padding: '16px 16px', marginBottom: 8, cursor: 'pointer' }}>
            <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 16, fontWeight: 700, color: '#222' }}>{p.nome}</div>
            {total > 0 && <div style={{ fontSize: 12, color: '#888', marginTop: 3 }}>{feitos}/{total} no checklist</div>}
          </button>
        );
      })}
      {criando ? (
        <input autoFocus value={nome} onChange={e => setNome(e.target.value)} onBlur={criar} onKeyDown={e => e.key === 'Enter' && criar()} placeholder="nome do plano" style={inputStyle} />
      ) : (
        <button onClick={() => setCriando(true)} style={{ width: '100%', marginTop: 4, padding: '11px 0', borderRadius: 11, border: '1px dashed #bbb', background: '#fff', color: '#555', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>+ novo plano</button>
      )}

      {gerenciar && (
        <div onClick={() => setGerenciar(false)} style={overlay}>
          <div onClick={e => e.stopPropagation()} style={sheet}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>Gerenciar planos</h3>
              <button onClick={() => setGerenciar(false)} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
            </div>
            {life.planos.lista.map((p, idx) => (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 0', borderBottom: '1px solid #f3f3f3' }}>
                <span style={{ flex: 1, fontSize: 14, color: '#222', fontWeight: 600 }}>{p.nome}</span>
                <button onClick={() => life.movePlano(p.id, -1)} disabled={idx === 0} style={{ border: '1px solid #e2e2e2', borderRadius: 8, background: '#fff', color: idx === 0 ? '#ddd' : '#777', cursor: idx === 0 ? 'default' : 'pointer', width: 30, height: 30, fontSize: 14 }}>↑</button>
                <button onClick={() => life.movePlano(p.id, 1)} disabled={idx === life.planos.lista.length - 1} style={{ border: '1px solid #e2e2e2', borderRadius: 8, background: '#fff', color: idx === life.planos.lista.length - 1 ? '#ddd' : '#777', cursor: idx === life.planos.lista.length - 1 ? 'default' : 'pointer', width: 30, height: 30, fontSize: 14 }}>↓</button>
                <button onClick={() => { if (window.confirm(`Apagar o plano "${p.nome}" e todo o seu conteúdo?`)) { if (planoSel === p.id) setPlanoSel(null); life.deletePlano(p.id); } }} style={{ border: '1px solid #f0c0c0', borderRadius: 8, background: '#fff', color: '#d05050', cursor: 'pointer', padding: '0 10px', height: 30, fontSize: 12, fontWeight: 700 }}>Apagar</button>
              </div>
            ))}
            <p style={{ fontSize: 11.5, color: '#aaa', marginTop: 12, lineHeight: 1.5 }}>Use ↑ ↓ para reordenar os planos. Apagar remove o plano com infos e checklist.</p>
          </div>
        </div>
      )}
    </div>
  );
}

const COR_CULTURAL = '#c2548f';
const CULT_TIPOS = [
  { id: 'exposicao', label: 'Exposição' }, { id: 'teatro', label: 'Teatro' },
  { id: 'filme', label: 'Filme' }, { id: 'evento', label: 'Evento' },
];
const cultTipoLabel = (id) => CULT_TIPOS.find(t => t.id === id)?.label || 'Evento';
const DIAS_SEM = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DIAS_ABREV = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const fmtHora = (h) => h ? h.replace(':00', 'h').replace(':', 'h') : '';
// Formata o funcionamento (objeto novo {dias,abre,fecha} ou string antiga).
function fmtFuncionamento(f) {
  if (!f) return '';
  if (typeof f === 'string') return f;
  const { dias = [], abre, fecha } = f;
  let d = '';
  if (dias.length) {
    const set = [...dias].sort((a, b) => a - b);
    if (set.length === 7) d = 'todo dia';
    else if (set.length === 6) d = 'fecha ' + DIAS_ABREV[[0, 1, 2, 3, 4, 5, 6].find(x => !set.includes(x))];
    else {
      let contig = true;
      for (let i = 1; i < set.length; i++) if (set[i] !== set[i - 1] + 1) contig = false;
      d = (contig && set.length >= 2) ? DIAS_ABREV[set[0]] + ' a ' + DIAS_ABREV[set[set.length - 1]] : set.map(x => DIAS_ABREV[x]).join(', ');
    }
  }
  const h = (abre || fecha) ? [fmtHora(abre), fmtHora(fecha)].filter(Boolean).join('–') : '';
  return [d, h].filter(Boolean).join(' · ');
}

function CulturalForm({ editing, onClose }) {
  const life = useLife();
  const cal = useCalendar();
  // "Quando ir": vira um evento no Calendário (categoria Cultura). O id do evento
  // fica guardado no item (`eventoId`) pra reeditar/apagar em vez de duplicar.
  const [quandoIr, setQuandoIr] = useState(editing?.quandoIr || '');
  const [horaIr, setHoraIr] = useState(editing?.horaIr || '');
  const [nome, setNome] = useState(editing?.nome || '');
  const [tipo, setTipo] = useState(editing?.tipo || 'exposicao');
  const [cidade, setCidade] = useState(editing?.cidade || '');
  const [local, setLocal] = useState(editing?.local || '');
  const [dataMax, setDataMax] = useState(editing?.dataMax || '');
  const [preco, setPreco] = useState(editing?.preco || '');
  const [link, setLink] = useState(editing?.link || '');
  const f0 = (editing && typeof editing.funcionamento === 'object') ? editing.funcionamento : {};
  const [dias, setDias] = useState(f0.dias || []);
  const [abre, setAbre] = useState(f0.abre || '');
  const [fecha, setFecha] = useState(f0.fecha || '');
  const toggleDia = (i) => setDias(prev => prev.includes(i) ? prev.filter(d => d !== i) : [...prev, i]);
  const podeSalvar = nome.trim().length > 0;
  const salvar = () => {
    if (!podeSalvar) return;
    const func = (dias.length || abre || fecha) ? { dias: [...dias].sort((a, b) => a - b), abre: abre || undefined, fecha: fecha || undefined } : undefined;
    // Cria/atualiza (ou apaga) o evento do "quando ir" no Calendário.
    let eventoId = editing?.eventoId;
    if (quandoIr) {
      if (!eventoId) eventoId = 'e-cult-' + Date.now().toString(36);
      cal.saveEvent({ id: eventoId, titulo: nome.trim(), categoria: 'cultura', inicio: quandoIr, horaInicio: horaIr || undefined, local: local.trim() || undefined });
    } else if (eventoId) { cal.deleteEvent(eventoId); eventoId = undefined; }
    life.saveCulturalItem({
      id: editing?.id, nome: nome.trim(), tipo,
      cidade: cidade.trim() || undefined, local: local.trim() || undefined,
      dataMax: dataMax || undefined, preco: preco.trim() || undefined,
      link: link.trim() || undefined,
      funcionamento: func,
      quandoIr: quandoIr || undefined, horaIr: horaIr || undefined, eventoId,
    });
    onClose();
  };
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{editing ? 'Editar' : 'Novo em cartaz'}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <label style={labelStyle}>O quê</label>
        <input value={nome} onChange={e => setNome(e.target.value)} placeholder="ex.: Tarsila Popular" style={inputStyle} />
        <label style={labelStyle}>Tipo</label>
        <select value={tipo} onChange={e => setTipo(e.target.value)} style={inputStyle}>
          {CULT_TIPOS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        <label style={labelStyle}>Cidade</label>
        <input value={cidade} onChange={e => setCidade(e.target.value)} placeholder="ex.: São Paulo" style={inputStyle} />
        <label style={labelStyle}>Local (opcional)</label>
        <input value={local} onChange={e => setLocal(e.target.value)} placeholder="ex.: MASP" style={inputStyle} />
        <label style={labelStyle}>Em cartaz até (opcional)</label>
        <input type="date" value={dataMax} onChange={e => setDataMax(e.target.value)} style={inputStyle} />
        <label style={labelStyle}>Quando ir (vai pro Calendário)</label>
        <div style={{ display: 'flex', gap: 8 }}>
          <input type="date" value={quandoIr} onChange={e => setQuandoIr(e.target.value)} style={{ ...inputStyle, flex: 1, minWidth: 0 }} />
          <input type="time" value={horaIr} onChange={e => setHoraIr(e.target.value)} style={{ ...inputStyle, width: 110, flexShrink: 0 }} />
        </div>
        {quandoIr && <p style={{ fontSize: 11.5, color: COR_CULTURAL, margin: '5px 0 0' }}>✓ vai aparecer no Calendário em {quandoIr.slice(8, 10)}/{quandoIr.slice(5, 7)}{horaIr ? ' às ' + horaIr : ''}</p>}
        <label style={labelStyle}>Preço (opcional)</label>
        <input value={preco} onChange={e => setPreco(e.target.value)} placeholder="ex.: R$ 40 · grátis" style={inputStyle} />
        <label style={labelStyle}>Link (opcional)</label>
        <input value={link} onChange={e => setLink(e.target.value)} placeholder="https://…" style={inputStyle} />
        <label style={labelStyle}>Dias de funcionamento (opcional)</label>
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          {DIAS_SEM.map((d, i) => {
            const on = dias.includes(i);
            return (
              <button key={i} onClick={() => toggleDia(i)} style={{
                padding: '7px 11px', borderRadius: 9, fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                border: '1.5px solid ' + (on ? COR_CULTURAL : '#e2e2e2'),
                background: on ? COR_CULTURAL + '22' : '#fff', color: on ? '#6a2350' : '#999',
              }}>{d}</button>
            );
          })}
        </div>
        <label style={labelStyle}>Horário (opcional)</label>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <input type="time" value={abre} onChange={e => setAbre(e.target.value)} style={inputStyle} />
          <span style={{ color: '#999', fontSize: 13 }}>às</span>
          <input type="time" value={fecha} onChange={e => setFecha(e.target.value)} style={inputStyle} />
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
          {editing && <button onClick={() => { life.deleteCulturalItem(editing.id); onClose(); }} style={{ padding: '12px 16px', borderRadius: 11, border: '1px solid #f0c0c0', background: '#fff', color: '#d05050', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Apagar</button>}
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, padding: '12px 0', borderRadius: 11, border: 'none', background: podeSalvar ? '#111' : '#ccc', color: '#fff', fontSize: 14, fontWeight: 700, cursor: podeSalvar ? 'pointer' : 'default' }}>{editing ? 'Salvar' : 'Adicionar'}</button>
        </div>
      </div>
    </div>
  );
}

export function CulturalSection({ onBack, backLabel = 'Life' }) {
  const life = useLife();
  const [form, setForm] = useState(null);
  const [cidadeSel, setCidadeSel] = useState('todas');
  const [tipoSel, setTipoSel] = useState('todos');
  const [verRec, setVerRec] = useState(false);
  const [verPassado, setVerPassado] = useState(false);
  if (verRec) return <RecorrentesView onBack={() => setVerRec(false)} />;
  const cidades = [...new Set(life.cultural.itens.map(i => i.cidade).filter(Boolean))].sort();
  const hk = hojeKey();
  const filtrados = life.cultural.itens
    .filter(i => (cidadeSel === 'todas' || i.cidade === cidadeSel) && (tipoSel === 'todos' || i.tipo === tipoSel));
  // "Passado" = já saiu de cartaz (tem data de fim e ela passou). Sem data fica no atual.
  const ehPassado = (i) => i.dataMax && i.dataMax < hk;
  const atuais = filtrados.filter(i => !ehPassado(i)).sort((a, b) => (a.dataMax || '9999-99-99').localeCompare(b.dataMax || '9999-99-99'));
  const passados = filtrados.filter(ehPassado).sort((a, b) => (b.dataMax || '').localeCompare(a.dataMax || '')); // mais recente primeiro

  const chip = (ativo, label, onClick) => (
    <button key={label} onClick={onClick} style={{
      whiteSpace: 'nowrap', padding: '6px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700, cursor: 'pointer', flexShrink: 0,
      border: '1px solid ' + (ativo ? COR_CULTURAL : '#e2e2e2'), background: ativo ? COR_CULTURAL + '1c' : '#fff', color: ativo ? '#6a2350' : '#888',
    }}>{label}</button>
  );

  return (
    <div style={{ padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 18, padding: 0 }}>&larr; {backLabel}</button>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div style={{ flex: 1 }}>
          <div style={{ width: 36, height: 4, background: COR_CULTURAL, borderRadius: 4, marginBottom: 10 }} />
          <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: '#111', margin: 0 }}>Calendário cultural</h2>
        </div>
        <button onClick={() => setForm({})} title="adicionar" style={{ width: 42, height: 42, borderRadius: 12, border: 'none', background: '#111', color: '#fff', fontSize: 24, cursor: 'pointer', lineHeight: 1, flexShrink: 0 }}>+</button>
      </div>

      {/* atalho para os eventos recorrentes (o que fazer quando bate a dúvida) */}
      <button onClick={() => setVerRec(true)} style={{
        width: '100%', display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16,
        background: COR_CULTURAL + '12', border: '1px solid ' + COR_CULTURAL + '40', borderRadius: 10,
        padding: '11px 13px', cursor: 'pointer', color: '#6a2350', fontSize: 13.5, fontWeight: 700,
      }}>
        <span style={{ fontSize: 16 }}>↻</span>
        <span style={{ flex: 1, textAlign: 'left' }}>Eventos recorrentes</span>
        <span style={{ fontSize: 13, color: COR_CULTURAL }}>›</span>
      </button>

      {/* filtros */}
      {cidades.length > 0 && (
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4, marginBottom: 8 }}>
          {chip(cidadeSel === 'todas', 'Todas as cidades', () => setCidadeSel('todas'))}
          {cidades.map(c => chip(cidadeSel === c, c, () => setCidadeSel(c)))}
        </div>
      )}
      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4, marginBottom: 16 }}>
        {chip(tipoSel === 'todos', 'Todos', () => setTipoSel('todos'))}
        {CULT_TIPOS.map(t => chip(tipoSel === t.id, t.label, () => setTipoSel(t.id)))}
      </div>

      {/* card de um item (reusado no atual e no passado; `passou` deixa o passado esmaecido) */}
      {(() => {
        // O ☑ "fui" (ago/2026). Até então o calendário cultural não tinha como
        // registrar que ela FOI — só o "quando ir", que é intenção, não ida. Sem
        // isso, "apagar o que já passou e eu não fui" era um chute meu.
        // Fica em TODOS os cartões, não só nos passados: o normal é ela ir enquanto
        // a exposição ainda está em cartaz, e é ali que ela vai querer marcar.
        const toggleFui = (it) => life.saveCulturalItem({ ...it, fui: it.fui ? undefined : true });
        const renderItem = (it, passou) => {
          const meta = [it.local, it.dataMax ? (passou ? 'foi até ' : 'até ') + fmtData(it.dataMax) : null, it.preco, fmtFuncionamento(it.funcionamento) || null].filter(Boolean).join(' · ');
          return (
            <div key={it.id} onClick={() => setForm({ editing: it })} style={{ width: '100%', textAlign: 'left', background: '#fff', border: '1px solid ' + (it.fui ? '#54c08a55' : '#eee'), borderRadius: 10, padding: '11px 13px', marginBottom: 6, cursor: 'pointer', opacity: passou && !it.fui ? 0.6 : 1 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span onClick={(e) => { e.stopPropagation(); toggleFui(it); }} title={it.fui ? 'você foi — toque pra desmarcar' : 'marcar que você foi'}
                  style={{ fontSize: 17, color: it.fui ? '#54c08a' : '#d5d5d5', cursor: 'pointer', flexShrink: 0, lineHeight: 1 }}>{it.fui ? '☑' : '☐'}</span>
                <span style={{ flex: 1, fontSize: 14.5, color: '#222', fontWeight: 600 }}>{it.nome}</span>
                {it.link && <a href={it.link} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} style={{ color: COR_CULTURAL, fontWeight: 700, textDecoration: 'none', fontSize: 15, flexShrink: 0 }}>↗</a>}
                <span style={{ fontSize: 10, fontWeight: 700, color: COR_CULTURAL, textTransform: 'uppercase', letterSpacing: '0.5px', flexShrink: 0 }}>{cultTipoLabel(it.tipo)}</span>
              </div>
              <div style={{ fontSize: 11.5, color: '#999', marginTop: 3, paddingLeft: 25 }}>
                {[it.cidade, meta].filter(Boolean).join(' · ')}
                {it.fui && <span style={{ color: '#2e9e6b', fontWeight: 700 }}> · você foi</span>}
              </div>
            </div>
          );
        };
        if (atuais.length === 0 && passados.length === 0)
          return <p style={{ textAlign: 'center', color: '#bbb', fontSize: 13, padding: '30px 0', fontStyle: 'italic' }}>Nada em cartaz por aqui. Toque no + para adicionar.</p>;
        return (
          <>
            {atuais.length === 0
              ? <p style={{ textAlign: 'center', color: '#bbb', fontSize: 13, padding: '20px 0', fontStyle: 'italic' }}>Nada em cartaz agora.</p>
              : atuais.map(it => renderItem(it, false))}
            {passados.length > 0 && (
              <>
                <button onClick={() => setVerPassado(v => !v)} style={{
                  width: '100%', display: 'flex', alignItems: 'center', gap: 8, marginTop: 18, marginBottom: 8,
                  background: 'none', border: 'none', padding: '4px 0', cursor: 'pointer', color: '#999', fontSize: 12.5, fontWeight: 700,
                }}>
                  <span style={{ textTransform: 'uppercase', letterSpacing: '0.5px' }}>Passado ({passados.length})</span>
                  <span style={{ flex: 1, height: 1, background: '#eee' }} />
                  <span>{verPassado ? '▾' : '▸'}</span>
                </button>
                {verPassado && <>
                  {passados.map(it => renderItem(it, true))}
                  {/* Faxina do que já saiu de cartaz. É a mais conservadora possível:
                      só apaga o que passou E não tem nem o ☑ "fui" NEM um "quando ir".
                      A regra do "quando ir" é dela: ter marcado a data significa que
                      houve interesse, e interesse basta pra guardar. Nomeia tudo que
                      vai sair ANTES de apagar — nada some sem ela ver. */}
                  {(() => {
                    const guardar = (i) => i.fui || i.quandoIr;
                    const limpaveis = life.cultural.itens.filter(i => ehPassado(i) && !guardar(i));
                    if (!limpaveis.length) return null;
                    const nFui = life.cultural.itens.filter(i => ehPassado(i) && i.fui).length;
                    const nIr = life.cultural.itens.filter(i => ehPassado(i) && !i.fui && i.quandoIr).length;
                    const limpar = () => {
                      const nl = String.fromCharCode(10);
                      const nomes = limpaveis.slice(0, 10).map(i => '· ' + i.nome).join(nl);
                      const resto = limpaveis.length > 10 ? nl + '· e mais ' + (limpaveis.length - 10) : '';
                      const ficam = [
                        nFui ? `${nFui} que você marcou que foi` : null,
                        nIr ? `${nIr} que você marcou quando ir` : null,
                      ].filter(Boolean).join(' e ');
                      const guardadas = ficam ? nl + nl + 'Ficam: ' + ficam + '.' : '';
                      const pergunta = `Apagar ${limpaveis.length} ${limpaveis.length === 1 ? 'evento que já terminou' : 'eventos que já terminaram'}, sem "fui" e sem "quando ir"?`
                        + nl + nl + nomes + resto + guardadas
                        + nl + nl + 'Se der arrependimento, dá pra voltar em Life › Seus dados › "Sumiu alguma coisa?".';
                      if (!window.confirm(pergunta)) return;
                      life.deleteCulturalItens(limpaveis.map(i => i.id));
                    };
                    return (
                      <button onClick={limpar} style={{ marginTop: 8, background: 'none', border: 'none', color: '#c0392b', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', padding: '4px 0' }}>
                        limpar {limpaveis.length} sem "fui" e sem "quando ir"
                      </button>
                    );
                  })()}
                </>}
              </>
            )}
          </>
        );
      })()}

      {form && <CulturalForm editing={form.editing} onClose={() => setForm(null)} />}
    </div>
  );
}

// ---- Eventos recorrentes (opções que se repetem) ----
const REC_FREQS = [
  { id: 'semanal', label: 'Semanal' }, { id: 'mensal', label: 'Mensal' }, { id: 'outro', label: 'Outro' },
];
const recDiasLabel = (dias = []) => {
  if (!dias.length) return '';
  const set = [...dias].sort((a, b) => a - b);
  if (set.length === 7) return 'todo dia';
  return set.map(x => DIAS_ABREV[x]).join(', ');
};
// Monta o "quando" exibido a partir de frequência + dias + horário (+ fallback ao texto legado).
function fmtRecQuando(it) {
  const parts = [];
  if (it.freq) parts.push(REC_FREQS.find(f => f.id === it.freq)?.label || it.freq);
  const dias = recDiasLabel(it.dias);
  if (dias) parts.push(dias);
  if (!parts.length && it.quando) return it.quando;
  return parts.join(' · ');
}

function RecorrentesView({ onBack }) {
  const life = useLife();
  const [form, setForm] = useState(null);
  const [cidadeSel, setCidadeSel] = useState('todas');
  const [diaSel, setDiaSel] = useState(null);
  const cidades = [...new Set(life.recorrentes.map(i => i.cidade).filter(Boolean))].sort();
  const temDias = life.recorrentes.some(i => (i.dias || []).length);
  const itens = life.recorrentes
    .filter(i => (cidadeSel === 'todas' || i.cidade === cidadeSel) && (diaSel === null || (i.dias || []).includes(diaSel)))
    .sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));

  const chip = (ativo, label, onClick) => (
    <button key={label} onClick={onClick} style={{
      whiteSpace: 'nowrap', padding: '6px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700, cursor: 'pointer', flexShrink: 0,
      border: '1px solid ' + (ativo ? COR_CULTURAL : '#e2e2e2'), background: ativo ? COR_CULTURAL + '1c' : '#fff', color: ativo ? '#6a2350' : '#888',
    }}>{label}</button>
  );

  return (
    <div style={{ padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 18, padding: 0 }}>&larr; Calendário cultural</button>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div style={{ flex: 1 }}>
          <div style={{ width: 36, height: 4, background: COR_CULTURAL, borderRadius: 4, marginBottom: 10 }} />
          <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: '#111', margin: 0 }}>Eventos recorrentes</h2>
        </div>
        <button onClick={() => setForm({})} title="adicionar" style={{ width: 42, height: 42, borderRadius: 12, border: 'none', background: '#111', color: '#fff', fontSize: 24, cursor: 'pointer', lineHeight: 1, flexShrink: 0 }}>+</button>
      </div>

      {cidades.length > 0 && (
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4, marginBottom: temDias ? 8 : 16 }}>
          {chip(cidadeSel === 'todas', 'Todas as cidades', () => setCidadeSel('todas'))}
          {cidades.map(c => chip(cidadeSel === c, c, () => setCidadeSel(c)))}
        </div>
      )}
      {temDias && (
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4, marginBottom: 16 }}>
          {chip(diaSel === null, 'Todos os dias', () => setDiaSel(null))}
          {DIAS_SEM.map((d, i) => chip(diaSel === i, d, () => setDiaSel(i)))}
        </div>
      )}

      {itens.length === 0 ? (
        <p style={{ textAlign: 'center', color: '#bbb', fontSize: 13, padding: '30px 0', fontStyle: 'italic' }}>Nenhuma opção salva ainda. Toque no + para guardar algo que acontece sempre (uma feira, um cineclube, um rolê de domingo…).</p>
      ) : itens.map(it => {
        const meta = [fmtRecQuando(it), it.local, it.preco].filter(Boolean).join(' · ');
        return (
          <div key={it.id} onClick={() => setForm({ editing: it })} style={{ width: '100%', textAlign: 'left', background: '#fff', border: '1px solid #eee', borderRadius: 10, padding: '11px 13px', marginBottom: 6, cursor: 'pointer' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
              <span style={{ flex: 1, fontSize: 14.5, color: '#222', fontWeight: 600 }}>{it.hora && <span style={{ color: COR_CULTURAL }}>{it.hora} - </span>}{it.nome}</span>
              {it.link && <a href={it.link} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} style={{ color: COR_CULTURAL, fontWeight: 700, textDecoration: 'none', fontSize: 15, flexShrink: 0 }}>↗</a>}
            </div>
            <div style={{ fontSize: 11.5, color: '#999', marginTop: 3 }}>{[it.cidade, meta].filter(Boolean).join(' · ')}</div>
            {it.nota && <div style={{ fontSize: 12, color: '#777', marginTop: 4 }}>{it.nota}</div>}
          </div>
        );
      })}

      {form && <RecorrenteForm editing={form.editing} onClose={() => setForm(null)} />}
    </div>
  );
}

function RecorrenteForm({ editing, onClose }) {
  const life = useLife();
  const [nome, setNome] = useState(editing?.nome || '');
  const [freq, setFreq] = useState(editing?.freq || 'semanal');
  const [dias, setDias] = useState(editing?.dias || []);
  const [hora, setHora] = useState(editing?.hora || '');
  const [cidade, setCidade] = useState(editing?.cidade || '');
  const [local, setLocal] = useState(editing?.local || '');
  const [preco, setPreco] = useState(editing?.preco || '');
  const [link, setLink] = useState(editing?.link || '');
  const [nota, setNota] = useState(editing?.nota || '');
  const toggleDia = (i) => setDias(prev => prev.includes(i) ? prev.filter(d => d !== i) : [...prev, i]);
  const podeSalvar = nome.trim().length > 0;
  const salvar = () => {
    if (!podeSalvar) return;
    life.saveRecorrente({
      id: editing?.id, nome: nome.trim(),
      freq, dias: dias.length ? [...dias].sort((a, b) => a - b) : undefined, hora: hora || undefined,
      cidade: cidade.trim() || undefined, local: local.trim() || undefined,
      preco: preco.trim() || undefined,
      link: link.trim() || undefined, nota: nota.trim() || undefined,
    });
    onClose();
  };
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{editing ? 'Editar' : 'Nova opção recorrente'}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <label style={labelStyle}>O quê</label>
        <input value={nome} onChange={e => setNome(e.target.value)} placeholder="ex.: Feira da Benedito Calixto" style={inputStyle} />
        <label style={labelStyle}>Frequência</label>
        <div style={{ display: 'flex', gap: 6 }}>
          {REC_FREQS.map(f => {
            const on = freq === f.id;
            return (
              <button key={f.id} onClick={() => setFreq(f.id)} style={{
                flex: 1, padding: '9px 0', borderRadius: 9, fontSize: 13, fontWeight: 700, cursor: 'pointer',
                border: '1.5px solid ' + (on ? COR_CULTURAL : '#e2e2e2'),
                background: on ? COR_CULTURAL + '22' : '#fff', color: on ? '#6a2350' : '#999',
              }}>{f.label}</button>
            );
          })}
        </div>
        <label style={labelStyle}>Dias da semana (opcional)</label>
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          {DIAS_SEM.map((d, i) => {
            const on = dias.includes(i);
            return (
              <button key={i} onClick={() => toggleDia(i)} style={{
                padding: '7px 11px', borderRadius: 9, fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                border: '1.5px solid ' + (on ? COR_CULTURAL : '#e2e2e2'),
                background: on ? COR_CULTURAL + '22' : '#fff', color: on ? '#6a2350' : '#999',
              }}>{d}</button>
            );
          })}
        </div>
        <label style={labelStyle}>Horário (opcional)</label>
        <input type="time" value={hora} onChange={e => setHora(e.target.value)} style={inputStyle} />
        <label style={labelStyle}>Cidade (opcional)</label>
        <input value={cidade} onChange={e => setCidade(e.target.value)} placeholder="ex.: São Paulo" style={inputStyle} />
        <label style={labelStyle}>Local (opcional)</label>
        <input value={local} onChange={e => setLocal(e.target.value)} placeholder="ex.: Praça Benedito Calixto" style={inputStyle} />
        <label style={labelStyle}>Preço (opcional)</label>
        <input value={preco} onChange={e => setPreco(e.target.value)} placeholder="ex.: grátis · R$ 20" style={inputStyle} />
        <label style={labelStyle}>Link (opcional)</label>
        <input value={link} onChange={e => setLink(e.target.value)} placeholder="https://…" style={inputStyle} />
        <label style={labelStyle}>Nota (opcional)</label>
        <textarea value={nota} onChange={e => setNota(e.target.value)} rows={2} placeholder="explique a frequência (ex.: 1ª sexta do mês) ou anote detalhes…" style={{ ...inputStyle, resize: 'vertical' }} />
        <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
          {editing && <button onClick={() => { life.deleteRecorrente(editing.id); onClose(); }} style={{ padding: '12px 16px', borderRadius: 11, border: '1px solid #f0c0c0', background: '#fff', color: '#d05050', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Apagar</button>}
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, padding: '12px 0', borderRadius: 11, border: 'none', background: podeSalvar ? '#111' : '#ccc', color: '#fff', fontSize: 14, fontWeight: 700, cursor: podeSalvar ? 'pointer' : 'default' }}>{editing ? 'Salvar' : 'Adicionar'}</button>
        </div>
      </div>
    </div>
  );
}

// ---- Conteúdos para assistir/ler depois (renderizado na aba Explorar) ----
const COR_ASSISTIR = '#4f7cca';
const ASSISTIR_TIPOS = [
  { id: 'video', label: 'Vídeo', emoji: '▶' },
  { id: 'serie', label: 'Série', emoji: '📺' },
  { id: 'filme', label: 'Filme', emoji: '🎬' },
  { id: 'album', label: 'Álbum', emoji: '💿' },
  { id: 'artigo', label: 'Artigo', emoji: '📄' },
  { id: 'outro', label: 'Outro', emoji: '🔗' },
];
const assistirTipo = (id) => ASSISTIR_TIPOS.find(t => t.id === id) || ASSISTIR_TIPOS[2];

export function AssistirSection({ onBack, backLabel = 'Explorar' }) {
  const life = useLife();
  const [form, setForm] = useState(null);
  const [tipoSel, setTipoSel] = useState('todos');
  const lista = life.assistir.filter(i => tipoSel === 'todos' || i.tipo === tipoSel);
  const pendentes = lista.filter(i => !i.feito);
  const feitos = lista.filter(i => i.feito);

  const chip = (ativo, label, onClick) => (
    <button key={label} onClick={onClick} style={{
      whiteSpace: 'nowrap', padding: '6px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700, cursor: 'pointer', flexShrink: 0,
      border: '1px solid ' + (ativo ? COR_ASSISTIR : '#e2e2e2'), background: ativo ? COR_ASSISTIR + '1c' : '#fff', color: ativo ? '#2f4f86' : '#888',
    }}>{label}</button>
  );

  const row = (it) => {
    const t = assistirTipo(it.tipo);
    return (
      <div key={it.id} style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#fff', border: '1px solid #eee', borderRadius: 10, padding: '10px 12px', marginBottom: 6 }}>
        <span onClick={() => life.toggleAssistir(it.id)} title={it.feito ? 'marcar como não visto' : 'marcar como visto'} style={{ fontSize: 18, color: it.feito ? '#54c08a' : '#ccc', cursor: 'pointer', flexShrink: 0 }}>{it.feito ? '☑' : '☐'}</span>
        <div onClick={() => setForm({ editing: it })} style={{ flex: 1, cursor: 'pointer', minWidth: 0 }}>
          <div style={{ fontSize: 14, color: '#222', textDecoration: it.feito ? 'line-through' : 'none', opacity: it.feito ? 0.5 : 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.emoji} {it.titulo || it.url}</div>
          {it.nota && <div style={{ fontSize: 11.5, color: '#999', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.nota}</div>}
        </div>
        {it.url && <a href={it.url} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} style={{ color: COR_ASSISTIR, fontWeight: 700, textDecoration: 'none', fontSize: 15, flexShrink: 0 }}>↗</a>}
      </div>
    );
  };

  return (
    <div style={{ padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 18, padding: 0 }}>&larr; {backLabel}</button>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div style={{ flex: 1 }}>
          <div style={{ width: 36, height: 4, background: COR_ASSISTIR, borderRadius: 4, marginBottom: 10 }} />
          <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: '#111', margin: 0 }}>Conteúdos para assistir</h2>
          <p style={{ fontSize: 12.5, color: '#999', margin: '4px 0 0' }}>vídeos e matérias salvos para depois</p>
        </div>
        <button onClick={() => setForm({})} title="adicionar" style={{ width: 42, height: 42, borderRadius: 12, border: 'none', background: '#111', color: '#fff', fontSize: 24, cursor: 'pointer', lineHeight: 1, flexShrink: 0 }}>+</button>
      </div>

      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4, marginBottom: 16 }}>
        {chip(tipoSel === 'todos', 'Todos', () => setTipoSel('todos'))}
        {ASSISTIR_TIPOS.map(t => chip(tipoSel === t.id, t.label, () => setTipoSel(t.id)))}
      </div>

      {lista.length === 0 ? (
        <p style={{ textAlign: 'center', color: '#bbb', fontSize: 13, padding: '30px 0', fontStyle: 'italic' }}>Nada salvo ainda. Toque no + e cole o link de um vídeo ou matéria.</p>
      ) : <>
        {pendentes.map(row)}
        {feitos.length > 0 && <>
          <div style={{ fontSize: 11, color: '#bbb', letterSpacing: '0.5px', textTransform: 'uppercase', fontWeight: 700, margin: '18px 0 8px' }}>já vistos</div>
          {feitos.map(row)}
        </>}
      </>}

      {form && <AssistirForm editing={form.editing} onClose={() => setForm(null)} />}
    </div>
  );
}

function AssistirForm({ editing, onClose }) {
  const life = useLife();
  const [url, setUrl] = useState(editing?.url || '');
  const [titulo, setTitulo] = useState(editing?.titulo || '');
  const [tipo, setTipo] = useState(editing?.tipo || 'video');
  const [nota, setNota] = useState(editing?.nota || '');
  const podeSalvar = url.trim().length > 0 || titulo.trim().length > 0;
  const salvar = () => {
    if (!podeSalvar) return;
    life.saveAssistir({ id: editing?.id, url: url.trim() || undefined, titulo: titulo.trim() || undefined, tipo, nota: nota.trim() || undefined, feito: editing?.feito || false, criadoEm: editing?.criadoEm });
    onClose();
  };
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{editing ? 'Editar' : 'Novo'} conteúdo</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <label style={labelStyle}>Link</label>
        <input value={url} onChange={e => setUrl(e.target.value)} placeholder="cole o link do vídeo ou matéria" style={inputStyle} />
        <label style={labelStyle}>Título (opcional)</label>
        <input value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="ex.: Documentário sobre o Cerrado" style={inputStyle} />
        <label style={labelStyle}>Tipo</label>
        <select value={tipo} onChange={e => setTipo(e.target.value)} style={inputStyle}>
          {ASSISTIR_TIPOS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        <label style={labelStyle}>Anotação (opcional)</label>
        <textarea value={nota} onChange={e => setNota(e.target.value)} rows={2} placeholder="por que salvou, do que se trata…" style={{ ...inputStyle, resize: 'vertical' }} />
        <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
          {editing && <button onClick={() => { life.deleteAssistir(editing.id); onClose(); }} style={{ padding: '12px 16px', borderRadius: 11, border: '1px solid #f0c0c0', background: '#fff', color: '#d05050', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Apagar</button>}
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, padding: '12px 0', borderRadius: 11, border: 'none', background: podeSalvar ? '#111' : '#ccc', color: '#fff', fontSize: 14, fontWeight: 700, cursor: podeSalvar ? 'pointer' : 'default' }}>{editing ? 'Salvar' : 'Adicionar'}</button>
        </div>
      </div>
    </div>
  );
}

// ---- Próximas leituras (livros a ler; temas em vez de sinopse, sem spoiler) ----
const COR_LEITURA = '#7a5c9e';
const decadaDe = (ano) => { const a = Number(ano); return a ? Math.floor(a / 10) * 10 : null; };
// Gênero simplificado (1 filtro só): [valor, rótulo]. Ficção/não-ficção entram aqui também.
const LEITURA_CATS = [['ficção', 'Ficção'], ['não ficção', 'Não ficção'], ['poesia', 'Poesia'], ['teatro', 'Teatro'], ['contos e crônicas', 'Contos e crônicas'], ['quadrinhos', 'Quadrinhos'], ['YA', 'YA']];
// lidoEm = lista de anos (números) e/ou o marcador 'antes' (= "antes de 2013", livros da infância).
function lidoEmLabel(arr) {
  const nums = (arr || []).filter(a => typeof a === 'number').sort((x, y) => x - y);
  let s = nums.length ? 'lido em ' + nums.join(', ') : '';
  if ((arr || []).includes('antes')) s = s ? s + ' · antes de 2013' : 'lido antes de 2013';
  if ((arr || []).length > 1) s += ' (releitura)';
  return s;
}

// Planilha de TODAS as próximas leituras (nov/2026): ela vai levar a lista pra
// outro app. CSV com ";" e BOM, que o Excel em português abre direto, com acento.
function baixarPlanilhaLeituras(todas) {
  const status = (l) => l.lido ? 'lido' : (l.tenho === false ? 'não tenho' : 'na estante');
  const cols = [
    ['Título', l => l.titulo], ['Autor', l => l.autor], ['Ano', l => l.ano], ['País', l => l.pais],
    ['Idioma', l => l.idioma], ['Gênero', l => l.tipo || 'ficção'], ['Subgênero', l => l.genero],
    ['Páginas', l => l.paginas], ['Temas', l => (l.temas || []).join(', ')], ['Situação', status],
    ['Lido em', l => (l.lidoEm || []).map(a => a === 'antes' ? 'antes de 2013' : a).join(', ')], ['Nota', l => l.nota],
  ];
  const cel = (v) => { const t = v == null ? '' : String(v); return /[";\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const linhas = [cols.map(c => c[0]).join(';'), ...todas
    .slice().sort((a, b) => (a.titulo || '').localeCompare(b.titulo || '', 'pt'))
    .map(l => cols.map(c => cel(c[1](l))).join(';'))];
  const blob = new Blob(['\uFEFF' + linhas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'proximas-leituras.csv';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function LeiturasSection({ onBack, backLabel = 'Explorar' }) {
  const life = useLife();
  const [form, setForm] = useState(null);
  const [tipoSel, setTipoSel] = useState('todos');
  const [paisSel, setPaisSel] = useState('todos');
  const [idiomaSel, setIdiomaSel] = useState('todos');
  const [temaSel, setTemaSel] = useState('todos');
  const [decadaSel, setDecadaSel] = useState('todas');
  const [anoLeituraSel, setAnoLeituraSel] = useState('todos');
  const [abreFiltro, setAbreFiltro] = useState(null);
  const [ordem, setOrdem] = useState('titulo');
  const [aba, setAba] = useState('estante');

  const todas = life.leituras || [];
  const uniq = (arr) => [...new Set(arr.filter(Boolean))];
  const paises = uniq(todas.map(l => l.pais)).sort();
  const idiomas = uniq(todas.map(l => l.idioma)).sort();
  const temas = uniq(todas.flatMap(l => l.temas || [])).sort((a, b) => a.localeCompare(b));
  const decadas = uniq(todas.map(l => decadaDe(l.ano))).sort((a, b) => b - a);
  const anosLeitura = uniq(todas.flatMap(l => (l.lidoEm || []).filter(a => typeof a === 'number'))).sort((a, b) => b - a);
  const temAntesLeitura = todas.some(l => (l.lidoEm || []).includes('antes'));

  const passa = (l) => (tipoSel === 'todos' || (l.tipo || 'ficção') === tipoSel)
    && (paisSel === 'todos' || l.pais === paisSel)
    && (idiomaSel === 'todos' || l.idioma === idiomaSel)
    && (temaSel === 'todos' || (l.temas || []).includes(temaSel))
    && (decadaSel === 'todas' || decadaDe(l.ano) === decadaSel)
    && (anoLeituraSel === 'todos' || (anoLeituraSel === 'sem' ? !((l.lidoEm || []).length) : (l.lidoEm || []).includes(anoLeituraSel)));
  const ordenar = (arr) => arr.slice().sort((a, b) => ordem === 'paginas'
    ? ((a.paginas || 1e9) - (b.paginas || 1e9))
    : (a.titulo || '').localeCompare(b.titulo || ''));
  const filtradas = todas.filter(passa);
  const estante = ordenar(filtradas.filter(l => !l.lido && l.tenho !== false));
  const naotenho = ordenar(filtradas.filter(l => !l.lido && l.tenho === false));
  const lidos = ordenar(filtradas.filter(l => l.lido));

  const chip = (ativo, label, onClick) => (
    <button key={label} onClick={onClick} style={{
      whiteSpace: 'nowrap', padding: '6px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700, cursor: 'pointer', flexShrink: 0,
      border: '1px solid ' + (ativo ? COR_LEITURA : '#e2e2e2'), background: ativo ? COR_LEITURA + '1c' : '#fff', color: ativo ? '#4a3470' : '#888',
    }}>{label}</button>
  );
  const filtroRow = (vals, sel, setSel, rotuloTodos, fmt = (v) => v) => vals.length > 1 && (
    <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4, marginBottom: 8 }}>
      {chip(sel === (rotuloTodos.includes('Todas') ? 'todas' : 'todos'), rotuloTodos, () => setSel(rotuloTodos.includes('Todas') ? 'todas' : 'todos'))}
      {vals.map(v => chip(sel === v, fmt(v), () => setSel(v)))}
    </div>
  );

  const card = (l) => (
    <div key={l.id} style={{ background: '#fff', border: '1px solid #eee', borderRadius: 12, padding: '13px 15px', marginBottom: 8 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
        <span onClick={() => life.toggleLeituraLido(l.id)} title={l.lido ? 'marcar como não lido' : 'marcar como lido'} style={{ fontSize: 18, color: l.lido ? '#54c08a' : '#ccc', cursor: 'pointer', flexShrink: 0, marginTop: 1 }}>{l.lido ? '☑' : '☐'}</span>
        <div onClick={() => setForm({ editing: l })} style={{ flex: 1, cursor: 'pointer', minWidth: 0 }}>
          <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 16, fontWeight: 700, color: '#111', lineHeight: 1.25 }}>{l.titulo}</div>
          <div style={{ fontSize: 12.5, color: '#888', marginTop: 3 }}>{[l.autor, l.pais, l.idioma, l.ano, l.genero, l.paginas ? l.paginas + ' p.' : null, (l.lidoEm && l.lidoEm.length) ? lidoEmLabel(l.lidoEm) : null, (l.lido && l.tenho === false) ? 'não tenho' : null].filter(Boolean).join(' · ')}</div>
          {(l.temas || []).length > 0 && (
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 8 }}>
              {l.temas.map(t => (
                <span key={t} onClick={(e) => { e.stopPropagation(); setTemaSel(t); }} style={{ fontSize: 11, fontWeight: 700, color: '#4a3470', background: COR_LEITURA + '18', borderRadius: 12, padding: '3px 9px', cursor: 'pointer' }}>{t}</span>
              ))}
            </div>
          )}
          {l.nota && <div style={{ fontSize: 12.5, color: '#777', marginTop: 7, fontStyle: 'italic' }}>{l.nota}</div>}
        </div>
      </div>
    </div>
  );

  return (
    <div style={{ padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 18, padding: 0 }}>&larr; {backLabel}</button>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div style={{ flex: 1 }}>
          <div style={{ width: 36, height: 4, background: COR_LEITURA, borderRadius: 4, marginBottom: 10 }} />
          <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: '#111', margin: 0 }}>Próximas leituras</h2>
          <p style={{ fontSize: 12.5, color: '#999', margin: '4px 0 0' }}>estante, lidos e quero ler — por tema · país · idioma · ano · gênero</p>
        </div>
        <button onClick={() => setForm({})} title="adicionar livro" style={{ width: 42, height: 42, borderRadius: 12, border: 'none', background: '#111', color: '#fff', fontSize: 24, cursor: 'pointer', lineHeight: 1, flexShrink: 0 }}>+</button>
      </div>

      {todas.length > 0 && (
        <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
          {[['estante', 'Estante', estante.length], ['naotenho', 'Não tenho', naotenho.length], ['lidos', 'Já lidos', lidos.length]].map(([id, label, n]) => (
            <button key={id} onClick={() => setAba(id)} style={{
              flex: 1, padding: '9px 2px', borderRadius: 10, fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
              border: '1px solid ' + (aba === id ? COR_LEITURA : '#e2e2e2'),
              background: aba === id ? COR_LEITURA + '1c' : '#fff', color: aba === id ? '#4a3470' : '#999',
            }}>{label} ({n})</button>
          ))}
        </div>
      )}

      {todas.length > 0 && (() => {
        const dims = [
          { key: 'genero', label: 'Gênero', sel: tipoSel, set: setTipoSel, todos: 'todos', all: 'Todos os gêneros', opts: LEITURA_CATS },
          { key: 'tema', label: 'Tema', sel: temaSel, set: setTemaSel, todos: 'todos', all: 'Todos os temas', opts: temas.map(t => [t, t]) },
          { key: 'idioma', label: 'Idioma', sel: idiomaSel, set: setIdiomaSel, todos: 'todos', all: 'Todos os idiomas', opts: idiomas.map(i => [i, i]) },
          { key: 'pais', label: 'País', sel: paisSel, set: setPaisSel, todos: 'todos', all: 'Todos os países', opts: paises.map(p => [p, p]) },
          { key: 'decada', label: 'Década', sel: decadaSel, set: setDecadaSel, todos: 'todas', all: 'Todas as décadas', opts: decadas.map(d => [d, 'déc. ' + d]) },
          { key: 'anoLeitura', label: 'Ano da leitura', sel: anoLeituraSel, set: setAnoLeituraSel, todos: 'todos', all: 'Qualquer ano', opts: [['sem', 'Sem data'], ...(temAntesLeitura ? [['antes', 'Antes de 2013']] : []), ...anosLeitura.map(a => [a, String(a)])] },
        ].filter(dim => dim.opts.length > 0);
        const aberto = dims.find(dim => dim.key === abreFiltro);
        const labelDe = (dim) => dim.sel === dim.todos ? dim.label : ((dim.opts.find(([v]) => v === dim.sel) || [, dim.sel])[1]);
        const opcao = (label, on, onClick) => (
          <div key={String(label)} onClick={onClick} style={{ padding: '10px 12px', borderRadius: 8, fontSize: 13.5, cursor: 'pointer', fontWeight: on ? 700 : 400, color: on ? '#4a3470' : '#333', background: on ? COR_LEITURA + '12' : 'transparent' }}>{label}{on ? '  ✓' : ''}</div>
        );
        return (
          <div style={{ position: 'relative', marginBottom: 14 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', position: 'relative', zIndex: 13 }}>
              {dims.map(dim => {
                const ativo = dim.sel !== dim.todos;
                return (
                  <button key={dim.key} onClick={() => setAbreFiltro(abreFiltro === dim.key ? null : dim.key)} style={{
                    padding: '7px 12px', borderRadius: 20, fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                    border: '1px solid ' + ((ativo || abreFiltro === dim.key) ? COR_LEITURA : '#e2e2e2'),
                    background: ativo ? COR_LEITURA + '1c' : '#fff', color: ativo ? '#4a3470' : '#888',
                  }}>{labelDe(dim)} {abreFiltro === dim.key ? '▴' : '▾'}</button>
                );
              })}
            </div>
            {aberto && <>
              <div onClick={() => setAbreFiltro(null)} style={{ position: 'fixed', inset: 0, zIndex: 10 }} />
              <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 6, background: '#fff', border: '1px solid #e2e2e2', borderRadius: 12, boxShadow: '0 8px 24px rgba(0,0,0,0.14)', maxHeight: 320, overflowY: 'auto', zIndex: 12, padding: 6 }}>
                {opcao(aberto.all, aberto.sel === aberto.todos, () => { aberto.set(aberto.todos); setAbreFiltro(null); })}
                {aberto.opts.map(([v, label]) => opcao(label, aberto.sel === v, () => { aberto.set(v); setAbreFiltro(null); }))}
              </div>
            </>}
          </div>
        );
      })()}

      {todas.length === 0 ? (
        <p style={{ textAlign: 'center', color: '#bbb', fontSize: 13, padding: '30px 0', fontStyle: 'italic', lineHeight: 1.6 }}>Nenhum livro ainda. Toque no + pra adicionar — ou me mande os nomes que eu preencho autor, país, ano, gênero e temas.</p>
      ) : <>
        {todas.some(l => l.paginas) && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, marginBottom: 4 }}>
            <span style={{ fontSize: 11, color: '#bbb', textTransform: 'uppercase', letterSpacing: '0.5px' }}>ordenar</span>
            {[['titulo', 'A–Z'], ['paginas', '↑ páginas']].map(([id, label]) => (
              <button key={id} onClick={() => setOrdem(id)} style={{
                padding: '4px 10px', borderRadius: 14, fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
                border: '1px solid ' + (ordem === id ? COR_LEITURA : '#e2e2e2'), background: ordem === id ? COR_LEITURA + '1c' : '#fff', color: ordem === id ? '#4a3470' : '#999',
              }}>{label}</button>
            ))}
          </div>
        )}
        {(() => { const lista = aba === 'lidos' ? lidos : aba === 'naotenho' ? naotenho : estante; return <>
          <div style={{ marginTop: 4 }}>{lista.map(card)}</div>
          {lista.length === 0 && <p style={{ fontSize: 13, color: '#bbb', fontStyle: 'italic', padding: '10px 0', lineHeight: 1.6 }}>{aba === 'lidos' ? 'Nenhum livro lido nesse filtro.' : aba === 'naotenho' ? 'Nada em "não tenho" nesse filtro.' : 'Sua estante está vazia nesse filtro. Toque no + pra adicionar.'}</p>}
        </>; })()}
      </>}

      {todas.length > 0 && (
        <button onClick={() => baixarPlanilhaLeituras(todas)} style={{ display: 'block', margin: '26px auto 0', background: 'none', border: '1px solid #e2e2e2', borderRadius: 20, padding: '8px 16px', color: '#4a3470', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
          ↓ baixar planilha ({todas.length} livros)
        </button>
      )}
      {form && <LeituraForm editing={form.editing} onClose={() => setForm(null)} />}
    </div>
  );
}

function LeituraForm({ editing, onClose }) {
  const life = useLife();
  const [titulo, setTitulo] = useState(editing?.titulo || '');
  const [autor, setAutor] = useState(editing?.autor || '');
  const [pais, setPais] = useState(editing?.pais || '');
  const [idioma, setIdioma] = useState(editing?.idioma || 'Português');
  const [ano, setAno] = useState(editing?.ano != null ? String(editing.ano) : '');
  const [paginas, setPaginas] = useState(editing?.paginas != null ? String(editing.paginas) : '');
  const [genero] = useState(editing?.genero || '');
  const [tipo, setTipo] = useState(editing?.tipo || 'ficção');
  const [status, setStatus] = useState(editing ? (editing.lido ? 'lido' : (editing.tenho === false ? 'naotenho' : 'estante')) : 'estante');
  const [tenhoLido, setTenhoLido] = useState(editing && editing.lido ? editing.tenho !== false : true);
  const [lidoEm, setLidoEm] = useState((editing?.lidoEm || []).filter(a => typeof a === 'number').join(', '));
  const [antesCheck, setAntesCheck] = useState((editing?.lidoEm || []).includes('antes'));
  const [temas, setTemas] = useState((editing?.temas || []).join(', '));
  const [nota, setNota] = useState(editing?.nota || '');
  const podeSalvar = titulo.trim().length > 0;
  const salvar = () => {
    if (!podeSalvar) return;
    const temasArr = temas.split(',').map(t => t.trim()).filter(Boolean);
    life.saveLeitura({
      id: editing?.id, titulo: titulo.trim(), autor: autor.trim() || undefined,
      pais: pais.trim() || undefined, idioma: idioma.trim() || undefined, ano: ano ? Number(ano.replace(/\D/g, '')) || undefined : undefined,
      paginas: paginas ? Number(paginas.replace(/\D/g, '')) || undefined : undefined,
      genero: genero.trim() || undefined, tipo, tenho: status === 'lido' ? tenhoLido : status === 'estante', temas: temasArr, nota: nota.trim() || undefined,
      lidoEm: (() => { const a = [...new Set(lidoEm.split(/[,;\s]+/).map(s => parseInt(s, 10)).filter(n => n >= 1900 && n <= 2100))].sort((x, y) => x - y); const r = antesCheck ? [...a, 'antes'] : a; return r.length ? r : undefined; })(),
      lido: status === 'lido',
    });
    onClose();
  };
  const lista = life.leituras || [];
  const opts = (campo) => [...new Set(lista.map(l => l[campo]).filter(Boolean))].sort();
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{editing ? 'Editar livro' : 'Novo livro'}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <label style={labelStyle}>Título</label>
        <input value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="ex.: A Hora da Estrela" style={inputStyle} />
        <label style={labelStyle}>Autor(a)</label>
        <input value={autor} onChange={e => setAutor(e.target.value)} placeholder="ex.: Clarice Lispector" style={inputStyle} />
        <div style={{ display: 'flex', gap: 10 }}>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>País</label>
            <input list="leitura-paises" value={pais} onChange={e => setPais(e.target.value)} placeholder="ex.: Brasil" style={inputStyle} />
            <datalist id="leitura-paises">{opts('pais').map(p => <option key={p} value={p} />)}</datalist>
          </div>
          <div style={{ width: 84 }}>
            <label style={labelStyle}>Ano</label>
            <input type="text" inputMode="numeric" value={ano} onChange={e => setAno(e.target.value)} placeholder="1977" style={inputStyle} />
          </div>
          <div style={{ width: 84 }}>
            <label style={labelStyle}>Páginas</label>
            <input type="text" inputMode="numeric" value={paginas} onChange={e => setPaginas(e.target.value)} placeholder="240" style={inputStyle} />
          </div>
        </div>
        <label style={labelStyle}>Idioma</label>
        <select value={idioma} onChange={e => setIdioma(e.target.value)} style={inputStyle}>
          {['Português', 'Espanhol', 'Inglês'].map(i => <option key={i} value={i}>{i}</option>)}
        </select>
        <label style={labelStyle}>Gênero</label>
        <select value={tipo} onChange={e => setTipo(e.target.value)} style={inputStyle}>
          {LEITURA_CATS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </select>
        <label style={labelStyle}>Situação</label>
        <div style={{ display: 'flex', gap: 6 }}>
          {[['estante', 'Estante'], ['naotenho', 'Não tenho'], ['lido', 'Já li']].map(([v, label]) => {
            const on = status === v;
            return (
              <button key={v} onClick={() => setStatus(v)} style={{
                flex: 1, padding: '9px 0', borderRadius: 9, fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                border: '1.5px solid ' + (on ? COR_LEITURA : '#e2e2e2'), background: on ? COR_LEITURA + '22' : '#fff', color: on ? '#4a3470' : '#999',
              }}>{label}</button>
            );
          })}
        </div>
        {status === 'lido' && (
          <div onClick={() => setTenhoLido(v => !v)} style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, cursor: 'pointer' }}>
            <span style={{ fontSize: 18, color: tenhoLido ? '#54c08a' : '#ccc' }}>{tenhoLido ? '☑' : '☐'}</span>
            <span style={{ fontSize: 13.5, color: '#444' }}>Tenho o livro</span>
          </div>
        )}
        <label style={labelStyle}>Ano(s) que li (opcional)</label>
        <input type="text" inputMode="numeric" value={lidoEm} onChange={e => setLidoEm(e.target.value)} placeholder="ex.: 2024 · ou 2019, 2023 se releu" style={inputStyle} />
        <div onClick={() => setAntesCheck(v => !v)} style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, cursor: 'pointer' }}>
          <span style={{ fontSize: 18, color: antesCheck ? '#54c08a' : '#ccc' }}>{antesCheck ? '☑' : '☐'}</span>
          <span style={{ fontSize: 13.5, color: '#444' }}>Li antes de 2013 (infância)</span>
        </div>
        <label style={labelStyle}>Temas (separados por vírgula)</label>
        <input value={temas} onChange={e => setTemas(e.target.value)} placeholder="ex.: pobreza, identidade, solidão" style={inputStyle} />
        <label style={labelStyle}>Nota (opcional)</label>
        <textarea value={nota} onChange={e => setNota(e.target.value)} rows={2} placeholder="por que quer ler, de quem ganhou…" style={{ ...inputStyle, resize: 'vertical' }} />
        <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
          {editing && <button onClick={() => { life.deleteLeitura(editing.id); onClose(); }} style={{ padding: '12px 16px', borderRadius: 11, border: '1px solid #f0c0c0', background: '#fff', color: '#d05050', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Apagar</button>}
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, padding: '12px 0', borderRadius: 11, border: 'none', background: podeSalvar ? '#111' : '#ccc', color: '#fff', fontSize: 14, fontWeight: 700, cursor: podeSalvar ? 'pointer' : 'default' }}>{editing ? 'Salvar' : 'Adicionar'}</button>
        </div>
      </div>
    </div>
  );
}

// ---- Vida financeira ----
// Gráfico de pizza (SVG) por categoria.
function PizzaFin({ fatias, hover, setHover }) {
  const total = fatias.reduce((s, f) => s + f.valor, 0);
  const cx = 90, cy = 90, r = 82;
  if (total <= 0) return null;
  let acc = -Math.PI / 2;
  const arco = (start, end) => {
    const p = (a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    const [x1, y1] = p(start), [x2, y2] = p(end);
    const big = end - start > Math.PI ? 1 : 0;
    return `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${big} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
  };
  const on = (i) => ({ style: { cursor: 'pointer' }, onMouseEnter: () => setHover(i), onMouseLeave: () => setHover(null), onClick: () => setHover(hover === i ? null : i) });
  return (
    <svg viewBox="0 0 180 180" style={{ width: 180, height: 180, flexShrink: 0 }}>
      {fatias.length === 1
        ? <circle cx={cx} cy={cy} r={r} fill={fatias[0].cor} {...on(0)} />
        : fatias.map((f, i) => {
          const start = acc, end = acc + (f.valor / total) * 2 * Math.PI; acc = end;
          return <path key={i} d={arco(start, end)} fill={f.cor} stroke={hover === i ? '#111' : '#fafafa'} strokeWidth={hover === i ? 2 : 1.5} opacity={hover == null || hover === i ? 1 : 0.5} {...on(i)} />;
        })}
    </svg>
  );
}

// Gráfico de linha (SVG) — total por mês.
function EvolucaoFin({ pontos }) {
  const W = 320, H = 150, padX = 14, padTop = 14, padBot = 26;
  const max = Math.max(...pontos.map(p => p.total), 1);
  const n = pontos.length;
  const x = (i) => n === 1 ? W / 2 : padX + i * (W - 2 * padX) / (n - 1);
  const y = (v) => (H - padBot) - (v / max) * (H - padTop - padBot);
  const linha = pontos.map((p, i) => `${i ? 'L' : 'M'} ${x(i).toFixed(1)} ${y(p.total).toFixed(1)}`).join(' ');
  const pulado = n > 6;
  const [hi, setHi] = useState(null);
  const oculto = useContext(PrivacyCtx);
  const rw = 90, rh = 28;
  const tip = hi != null && pontos[hi] ? (() => {
    const px = x(hi), py = y(pontos[hi].total);
    const tx = Math.max(rw / 2 + 2, Math.min(W - rw / 2 - 2, px));
    const above = py - rh - 8 >= 0;
    return { tx, ry: above ? py - 8 - rh : py + 8, p: pontos[hi] };
  })() : null;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto' }}>
      <path d={linha} fill="none" stroke="#111" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
      {pontos.map((p, i) => (
        <g key={i}>
          {(!pulado || i % 2 === 0 || i === n - 1) &&
            <text x={x(i)} y={H - 9} textAnchor="middle" fontSize="9" fill="#bbb">{fmtMes(p.mes)}</text>}
          <circle cx={x(i)} cy={y(p.total)} r={hi === i ? 4 : 2.4} fill="#111" stroke="#fafafa" strokeWidth="1" />
          <circle cx={x(i)} cy={y(p.total)} r="11" fill="transparent" style={{ cursor: 'pointer' }}
            onMouseEnter={() => setHi(i)} onMouseLeave={() => setHi(null)} onClick={() => setHi(hi === i ? null : i)} />
        </g>
      ))}
      {tip && (
        <g pointerEvents="none">
          <rect x={tip.tx - rw / 2} y={tip.ry} width={rw} height={rh} rx="5" fill="#111" opacity="0.92" />
          <text x={tip.tx} y={tip.ry + 11} textAnchor="middle" fontSize="8" fill="#bbb">{fmtMes(tip.p.mes)}</text>
          <text x={tip.tx} y={tip.ry + 22} textAnchor="middle" fontSize="9" fontWeight="700" fill="#fff" style={{ filter: oculto ? 'blur(4px)' : 'none' }}>{fmtBRL(tip.p.total)}</text>
        </g>
      )}
    </svg>
  );
}

// `onClick` torna a linha tocável (editar o ativo, ou abrir/fechar a categoria);
// `seta` é o ▸/▾ das categorias e `dentro` recua os ativos listados sob elas.
function LinhaAtivo({ h, denom, rate, pctLabel, hideFin, onClick, seta, dentro }) {
  const v = valorBRL(h, rate);
  const pct = denom ? (v / denom * 100) : 0;
  const sub = [h.categoria, hideFin ? null : h.finalidade, h.moeda === 'USD' ? fmtUSD(h.valor) : null].filter(Boolean).join(' · ');
  return (
    <tr onClick={onClick} title={onClick && !seta ? 'tocar pra editar' : undefined} style={{ borderBottom: '1px solid #f3f3f3', cursor: onClick ? 'pointer' : 'default', background: dentro ? '#fcfcfc' : 'transparent' }}>
      <td style={{ padding: '10px 6px', paddingLeft: dentro ? 22 : 6 }}>
        <div style={{ color: '#222', fontWeight: 600 }}>{seta && <span style={{ color: COR_FIN, fontSize: 10, marginRight: 5 }}>{seta}</span>}{h.nome}</div>
        {sub && <div style={{ fontSize: 11, color: '#aaa', marginTop: 1 }}>{sub}</div>}
      </td>
      <td style={{ padding: '10px 6px', textAlign: 'right', color: '#333', whiteSpace: 'nowrap' }}><V>{fmtBRL(v)}</V></td>
      <td style={{ padding: '10px 6px', textAlign: 'right', color: '#999', whiteSpace: 'nowrap' }} title={pctLabel}>{pct.toFixed(1)}%</td>
    </tr>
  );
}

// Ordem das finalidades na tabela: Reserva → Investimento → Aposta → (demais por valor).
const FIN_ORDEM = ['reserva', 'investimento', 'aposta'];
const finRank = (f) => { const low = (f || '').toLowerCase().trim(); for (let i = 0; i < FIN_ORDEM.length; i++) if (low.startsWith(FIN_ORDEM[i])) return i; return FIN_ORDEM.length; };
// Agrupa por finalidade (na ordem acima); dentro de cada uma, mantém as classes
// (categoria) juntas — classes maiores primeiro, e por valor desc.
function gruposPorFinalidade(holdings, rate) {
  const map = {};
  holdings.forEach(h => { const f = (h.finalidade || '').trim() || 'Sem finalidade'; (map[f] = map[f] || []).push(h); });
  return Object.entries(map).map(([fin, hs]) => {
    const catTotal = {};
    hs.forEach(h => { const c = (h.categoria || '').trim(); catTotal[c] = (catTotal[c] || 0) + valorBRL(h, rate); });
    const rows = [...hs].sort((a, b) => {
      const ca = (a.categoria || '').trim(), cb = (b.categoria || '').trim();
      if (ca !== cb) return (catTotal[cb] - catTotal[ca]) || ca.localeCompare(cb);
      return valorBRL(b, rate) - valorBRL(a, rate);
    });
    return { fin, total: hs.reduce((s, h) => s + valorBRL(h, rate), 0), rows };
  }).sort((a, b) => (finRank(a.fin) - finRank(b.fin)) || (b.total - a.total));
}
// Soma os ativos por categoria, virando linhas-resumo (valor já em R$).
const agregarCat = (rows, rate) => Object.values(rows.reduce((acc, h) => {
  const c = (h.categoria || '').trim() || 'Sem categoria';
  (acc[c] = acc[c] || { id: 'agg-' + c, nome: c, categoria: '', moeda: 'BRL', valor: 0 }).valor += valorBRL(h, rate);
  return acc;
}, {})).sort((a, b) => b.valor - a.valor);

function FinTabela({ holdings, rate, onEditar, onNovo }) {
  const [modo, setModo] = useState('categoria');
  const [catAberta, setCatAberta] = useState(null);  // categoria expandida (modo 'categoria')
  const carteira = holdings.filter(h => !h.externo);
  const externos = [...holdings].filter(h => h.externo).sort((a, b) => (finRank(a.finalidade) - finRank(b.finalidade)) || (valorBRL(b, rate) - valorBRL(a, rate)));
  const total = carteira.reduce((s, h) => s + valorBRL(h, rate), 0);
  if (!carteira.length && !externos.length) return <p style={{ color: '#bbb', fontStyle: 'italic', fontSize: 13, textAlign: 'center', padding: '20px 0' }}>Sem ativos neste mês.</p>;
  const grupos = gruposPorFinalidade(carteira, rate);
  const thStyle = { color: '#aaa', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: 600 };
  return (
    <>
      {carteira.length > 0 && (
        <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
          {[['categoria', 'Por categoria'], ['ativo', 'Por ativo']].map(([k, txt]) => (
            <button key={k} onClick={() => setModo(k)} style={{ padding: '6px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: '1px solid ' + (modo === k ? COR_FIN : '#e2e2e2'), background: modo === k ? COR_FIN + '1c' : '#fff', color: modo === k ? '#1a7a4f' : '#888' }}>{txt}</button>
          ))}
        </div>
      )}
      {carteira.length > 0 && (
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
          <thead>
            <tr style={{ borderBottom: '1.5px solid #eee' }}>
              <th style={{ ...thStyle, textAlign: 'left', padding: '8px 6px' }}>Ativo</th>
              <th style={{ ...thStyle, textAlign: 'right', padding: '8px 6px' }}>Valor</th>
              <th style={{ ...thStyle, textAlign: 'right', padding: '8px 6px', width: 52 }}>%</th>
            </tr>
          </thead>
          {grupos.map(g => (
            <tbody key={g.fin}>
              <tr style={{ background: '#fafafa' }}>
                <td colSpan={2} style={{ padding: '9px 6px 5px', fontSize: 11.5, fontWeight: 700, color: '#888', textTransform: 'capitalize', letterSpacing: '0.3px' }}>{g.fin}</td>
                <td style={{ padding: '9px 6px 5px', textAlign: 'right', fontSize: 11.5, fontWeight: 700, color: '#888' }}>{total ? (g.total / total * 100).toFixed(0) : 0}%</td>
              </tr>
              {/* Por ativo: cada linha abre o próprio ativo. Por categoria: a linha
                  abre/fecha a categoria e os ativos de dentro é que são editáveis. */}
              {modo === 'ativo'
                ? g.rows.map((h, i) => <LinhaAtivo key={h.id || i} h={h} denom={total} rate={rate} hideFin onClick={onEditar && (() => onEditar(h))} />)
                : agregarCat(g.rows, rate).map(agg => {
                  const chave = g.fin + '|' + agg.nome;
                  const aberta = catAberta === chave;
                  const dentro = g.rows.filter(h => ((h.categoria || '').trim() || 'Sem categoria') === agg.nome);
                  return [
                    <LinhaAtivo key={agg.id} h={agg} denom={total} rate={rate} hideFin seta={aberta ? '▾' : '▸'} onClick={() => setCatAberta(aberta ? null : chave)} />,
                    ...(aberta ? dentro.map((h, i) => <LinhaAtivo key={agg.id + '-' + (h.id || i)} h={h} denom={total} rate={rate} hideFin dentro onClick={onEditar && (() => onEditar(h))} />) : []),
                    // "+" no fim da categoria aberta: adiciona um ativo já dentro dela,
                    // sem precisar reabrir o mês inteiro. 'Sem categoria'/'Sem finalidade'
                    // são rótulos de fallback, então voltam a ser vazio no ativo novo.
                    ...(aberta && onNovo ? [(
                      <tr key={agg.id + '-add'} onClick={() => onNovo({ categoria: agg.nome === 'Sem categoria' ? '' : agg.nome, finalidade: g.fin === 'Sem finalidade' ? '' : g.fin })}
                        style={{ borderBottom: '1px solid #f3f3f3', cursor: 'pointer', background: '#fcfcfc' }}>
                        <td colSpan={3} style={{ padding: '9px 6px 10px 22px', fontSize: 12.5, fontWeight: 700, color: COR_FIN }}>+ ativo em {agg.nome.toLowerCase()}</td>
                      </tr>
                    )] : []),
                  ];
                })}
            </tbody>
          ))}
          <tfoot>
            <tr style={{ borderTop: '2px solid #eee', fontWeight: 700 }}>
              <td style={{ padding: '10px 6px', color: '#111' }}>Total da carteira</td>
              <td style={{ padding: '10px 6px', textAlign: 'right', color: '#1a7a4f', whiteSpace: 'nowrap' }}><V>{fmtBRL(total)}</V></td>
              <td style={{ padding: '10px 6px', textAlign: 'right', color: '#999' }}>100%</td>
            </tr>
          </tfoot>
        </table>
      )}
      {externos.length > 0 && (
        <div style={{ marginTop: 22 }}>
          <p style={{ fontSize: 11, color: '#aaa', textTransform: 'uppercase', letterSpacing: '0.5px', margin: '0 0 4px', fontWeight: 600 }}>Fora da carteira</p>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
            <thead>
              <tr style={{ borderBottom: '1.5px solid #eee' }}>
                <th style={{ ...thStyle, textAlign: 'left', padding: '8px 6px' }}>Item</th>
                <th style={{ ...thStyle, textAlign: 'right', padding: '8px 6px' }}>Valor</th>
                <th style={{ ...thStyle, textAlign: 'right', padding: '8px 6px', width: 64 }}>% da carteira</th>
              </tr>
            </thead>
            <tbody>
              {externos.map((h, i) => <LinhaAtivo key={h.id || i} h={h} denom={total} rate={rate} pctLabel="em relação ao total da carteira" onClick={onEditar && (() => onEditar(h))} />)}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function FinPizza({ fatias, total }) {
  const [hover, setHover] = useState(null);
  if (!fatias.length || total <= 0) return <p style={{ color: '#bbb', fontStyle: 'italic', fontSize: 13, textAlign: 'center', padding: '20px 0' }}>Sem dados pra exibir.</p>;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center', justifyContent: 'center' }}>
      <PizzaFin fatias={fatias} hover={hover} setHover={setHover} />
      <div style={{ flex: 1, minWidth: 190 }}>
        {fatias.map((f, i) => (
          <div key={i}
            onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => setHover(hover === i ? null : i)}
            style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 6px', borderRadius: 7, cursor: 'pointer', background: hover === i ? COR_FIN + '14' : 'transparent' }}>
            <span style={{ width: 12, height: 12, borderRadius: 3, background: f.cor, flexShrink: 0 }} />
            <span style={{ fontSize: 13, color: '#333', flex: 1, fontWeight: hover === i ? 700 : 400 }}>{f.label}</span>
            <span style={{ fontSize: 12.5, color: '#999', width: 46, textAlign: 'right' }}>{(f.valor / total * 100).toFixed(1)}%</span>
            <V style={{ fontSize: 12.5, color: '#555', width: 92, textAlign: 'right' }}>{fmtBRLcurto(f.valor)}</V>
          </div>
        ))}
      </div>
    </div>
  );
}

function FinEvolucao({ snaps }) {
  // Normaliza como o resto do app (agregarCat, gruposPorFinalidade) já fazia: sem
  // isto, "Ações Brasil" e "Ações Brasil " viravam DUAS séries de nome idêntico, e
  // cada uma aparecia zerada nos meses da outra.
  const norm = (v) => (v || '').trim();
  const ativos = [...new Set(snaps.flatMap(s => (s.holdings || []).map(h => norm(h.nome)).filter(Boolean)))];
  const categorias = [...new Set(snaps.flatMap(s => (s.holdings || []).filter(h => !h.externo && norm(h.categoria)).map(h => norm(h.categoria))))];
  const finalidades = [...new Set(snaps.flatMap(s => (s.holdings || []).filter(h => !h.externo && norm(h.finalidade)).map(h => norm(h.finalidade))))];
  const DIMS = [
    ['carteira', 'Carteira'],
    ...(ativos.length ? [['ativo', 'Por ativo']] : []),
    ...(categorias.length ? [['categoria', 'Por categoria']] : []),
    ...(finalidades.length ? [['finalidade', 'Por finalidade']] : []),
  ];
  const [dim, setDim] = useState('carteira');
  const [item, setItem] = useState('');
  const itens = dim === 'ativo' ? ativos : dim === 'categoria' ? categorias : dim === 'finalidade' ? finalidades : [];
  const itemAtivo = dim === 'carteira' ? null : (itens.includes(item) ? item : itens[0]);

  const daSerie = (h) => dim === 'carteira' ? !h.externo
    : dim === 'ativo' ? norm(h.nome) === itemAtivo
    : dim === 'categoria' ? (!h.externo && norm(h.categoria) === itemAtivo)
    : (!h.externo && norm(h.finalidade) === itemAtivo);
  // Um mês sem cotação zerava os ativos em dólar (valor × 0), e a série despencava
  // 100% como se ela tivesse vendido tudo. Meses assim ficam FORA do gráfico, com
  // um aviso — melhor um buraco honesto do que um número inventado.
  const todos = snaps.map(s => {
    const r = rateOf(s);
    const hs = (s.holdings || []).filter(daSerie);
    return { mes: s.mes, total: hs.reduce((a, h) => a + valorBRL(h, r), 0), semCotacao: !r && hs.some(h => h.moeda === 'USD') };
  });
  const pontos = todos.filter(p => !p.semCotacao);
  const semCotacao = todos.filter(p => p.semCotacao).map(p => fmtMes(p.mes));
  const linhas = [...pontos].reverse();
  const chip = (on) => ({ padding: '6px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0, border: '1px solid ' + (on ? COR_FIN : '#e2e2e2'), background: on ? COR_FIN + '1c' : '#fff', color: on ? '#1a7a4f' : '#888' });

  return (
    <div>
      {DIMS.length > 1 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
          {DIMS.map(([k, txt]) => <button key={k} onClick={() => setDim(k)} style={chip(dim === k)}>{txt}</button>)}
        </div>
      )}
      {dim !== 'carteira' && itens.length > 0 && (
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', marginBottom: 14, paddingBottom: 4 }}>
          {itens.map(it => <button key={it} onClick={() => setItem(it)} style={chip(itemAtivo === it)}>{it}</button>)}
        </div>
      )}
      {semCotacao.length > 0 && (
        <p style={{ fontSize: 12, color: '#b0752a', background: '#fdf6ec', border: '1px solid #f0dcc0', borderRadius: 9, padding: '8px 11px', margin: '0 0 12px', lineHeight: 1.5 }}>
          ⚠ Fora do gráfico por falta da cotação do dólar: {semCotacao.join(', ')}. Defina a cotação no mês pra ele entrar.
        </p>
      )}
      {pontos.length < 2 ? (
        <p style={{ color: '#bbb', fontStyle: 'italic', fontSize: 13, textAlign: 'center', padding: '20px 0', lineHeight: 1.6 }}>Adicione pelo menos dois meses pra ver a evolução.</p>
      ) : (
        <>
          <EvolucaoFin pontos={pontos} />
          <div style={{ marginTop: 16 }}>
            {linhas.map((p, i) => {
              const prev = linhas[i + 1];
              const delta = prev ? p.total - prev.total : null;
              const pct = prev && prev.total ? (delta / prev.total * 100) : null;
              const up = delta != null && delta >= 0;
              return (
                <div key={p.mes} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid #f3f3f3' }}>
                  <span style={{ fontSize: 13, color: '#444', width: 70, textTransform: 'capitalize' }}>{fmtMes(p.mes)}</span>
                  <V style={{ fontSize: 13.5, color: '#222', fontWeight: 600, flex: 1 }}>{fmtBRL(p.total)}</V>
                  {pct != null && <span style={{ fontSize: 12.5, fontWeight: 700, color: up ? '#1a7a4f' : '#c0392b' }}>{up ? '▲' : '▼'} {Math.abs(pct).toFixed(1)}%</span>}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

function FinancasForm({ editing, snaps, onClose }) {
  const life = useLife();
  const hojeMes = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const novaRow = () => ({ nome: '', categoria: '', finalidade: '', valor: '', moeda: 'BRL', externo: false });
  const [mes, setMes] = useState(editing?.mes || hojeMes());
  const [rows, setRows] = useState(editing?.holdings?.length ? editing.holdings.map(h => ({ ...h, finalidade: h.finalidade || '', valor: String(h.valor), moeda: h.moeda || 'BRL', externo: !!h.externo })) : [novaRow()]);
  const [usdRate, setUsdRate] = useState(editing?.usdRate ? String(editing.usdRate) : '');
  const [buscandoR, setBuscandoR] = useState(false);
  const cats = [...new Set(snaps.flatMap(s => (s.holdings || []).map(h => h.categoria).filter(Boolean)))];
  const fins = [...new Set(snaps.flatMap(s => (s.holdings || []).map(h => h.finalidade).filter(Boolean)))];
  const temUSDrow = rows.some(r => r.moeda === 'USD');
  const buscarR = async () => { setBuscandoR(true); const b = await fetchUsdRate(mes); if (b) setUsdRate(b.toFixed(4)); setBuscandoR(false); };

  const setRow = (i, k, v) => setRows(rows.map((r, j) => j === i ? { ...r, [k]: v } : r));
  const addRow = () => setRows([...rows, novaRow()]);
  const delRow = (i) => setRows(rows.filter((_, j) => j !== i));

  const limpos = rows.filter(r => r.nome.trim() && evalValor(r.valor) > 0);
  // Conta escrita errada devolve NaN, que não passa no `> 0` acima — sem esta trava
  // a linha do ativo era DESCARTADA em silêncio ao salvar (mesmo bug já corrigido
  // nos Salários e no GastoForm). Melhor travar o Salvar e avisar.
  const temContaInvalida = rows.some(r => contaInvalida(r.valor));
  const podeSalvar = mes && limpos.length > 0 && !temContaInvalida;

  const salvar = () => {
    if (!podeSalvar) return;
    const existente = !editing && snaps.find(s => s.mes === mes);
    const snap = {
      id: editing?.id || existente?.id,
      mes,
      usdRate: Number(usdRate) || undefined,
      // canonizar: aqui o datalist só sugere; se digitar "ETF " ou "etf" à mão,
      // casa com a categoria que já existe em vez de criar uma variante nova.
      holdings: limpos.map((r, i) => ({ id: r.id || ('h' + Date.now().toString(36) + i), nome: r.nome.trim(), categoria: canonizar(r.categoria, [...FIN_CATEGORIAS, ...cats]), finalidade: canonizar(r.finalidade, [...FIN_FINALIDADES, ...fins]) || undefined, valor: evalValor(r.valor), moeda: r.moeda === 'USD' ? 'USD' : 'BRL', externo: !!r.externo })),
    };
    life.saveFinancasSnapshot(snap);
    onClose();
  };

  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{editing ? 'Editar mês' : 'Novo mês'}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>

        <label style={labelStyle}>Mês</label>
        <input type="month" value={mes} onChange={e => setMes(e.target.value)} style={inputStyle} />

        <label style={labelStyle}>Ativos</label>
        <datalist id="fin-cats">{FIN_CATEGORIAS.map(c => <option key={c} value={c} />)}</datalist>
        <datalist id="fin-fins">{FIN_FINALIDADES.map(c => <option key={c} value={c} />)}</datalist>
        {rows.map((r, i) => (
          <div key={i} style={{ border: '1px solid #eee', borderRadius: 11, padding: 10, marginBottom: 8, background: '#fff' }}>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6 }}>
              <input value={r.nome} onChange={e => setRow(i, 'nome', e.target.value)} placeholder="nome do ativo" style={{ ...inputStyle, flex: 1, minWidth: 0 }} />
              <button onClick={() => delRow(i)} title="remover" style={{ background: 'none', border: 'none', color: '#ccc', fontSize: 22, cursor: 'pointer', flexShrink: 0, padding: '0 2px' }}>×</button>
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6 }}>
              <input list="fin-cats" value={r.categoria} onChange={e => setRow(i, 'categoria', e.target.value)} placeholder="categoria (ex.: Ações)" style={{ ...inputStyle, flex: 1, minWidth: 0 }} />
              <input list="fin-fins" value={r.finalidade} onChange={e => setRow(i, 'finalidade', e.target.value)} placeholder="finalidade (ex.: Aposentadoria)" style={{ ...inputStyle, flex: 1, minWidth: 0 }} />
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <select value={r.moeda} onChange={e => setRow(i, 'moeda', e.target.value)} style={{ ...inputStyle, width: 66, flexShrink: 0, padding: '10px 6px' }}>
                <option value="BRL">R$</option>
                <option value="USD">US$</option>
              </select>
              <input type="text" inputMode="text" value={r.valor} onChange={e => setRow(i, 'valor', e.target.value)} placeholder="valor (ex.: 1000+2500)" style={{ ...inputStyle, flex: 1, minWidth: 0 }} />
            </div>
            {/[+\-*/]/.test(r.valor) && (() => {
              const v = evalValor(r.valor);
              return <div style={{ fontSize: 11.5, color: isFinite(v) ? '#1a7a4f' : '#c0392b', textAlign: 'right', marginTop: 4 }}>{isFinite(v) ? '= ' + (r.moeda === 'USD' ? fmtUSD(v) : fmtBRL(v)) : 'conta inválida'}</div>;
            })()}
            <label style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 8, fontSize: 12.5, color: '#777', cursor: 'pointer' }}>
              <input type="checkbox" checked={r.externo} onChange={e => setRow(i, 'externo', e.target.checked)} style={{ width: 15, height: 15, accentColor: COR_FIN }} />
              fora da carteira (ex.: FGTS — não entra no total/pizza)
            </label>
          </div>
        ))}
        <button onClick={addRow} style={{ background: 'none', border: '1px dashed #ccc', borderRadius: 9, padding: '9px 0', width: '100%', color: '#999', fontSize: 13, cursor: 'pointer', marginTop: 2 }}>+ ativo</button>
        {temContaInvalida && <p style={{ fontSize: 12, color: '#c0392b', margin: '10px 0 0', textAlign: 'center' }}>Tem uma conta escrita errado — corrija pra poder salvar.</p>}

        {temUSDrow && (
          <>
            <label style={labelStyle}>Cotação do dólar neste mês (US$ 1 = R$)</label>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input type="number" inputMode="decimal" step="0.0001" value={usdRate} onChange={e => setUsdRate(e.target.value)} placeholder="ex.: 5,40" style={{ ...inputStyle, flex: 1 }} />
              <button onClick={buscarR} disabled={buscandoR} style={{ background: '#fff', border: '1px solid ' + COR_FIN + '55', color: '#1a7a4f', borderRadius: 9, padding: '10px 12px', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0 }}>{buscandoR ? 'buscando…' : '↻ buscar'}</button>
            </div>
            <p style={{ fontSize: 11, color: '#aaa', margin: '4px 2px 0', lineHeight: 1.5 }}>buscar usa a cotação atual no mês corrente; nos meses passados, o fechamento do último dia do mês.</p>
          </>
        )}

        <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
          {editing && <button onClick={() => { life.deleteFinancasSnapshot(editing.id); onClose(); }} style={{ padding: '12px 16px', borderRadius: 11, border: '1px solid #f0c0c0', background: '#fff', color: '#d05050', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Apagar</button>}
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, padding: '12px 0', borderRadius: 11, border: 'none', background: podeSalvar ? '#111' : '#ccc', color: '#fff', fontSize: 14, fontWeight: 700, cursor: podeSalvar ? 'pointer' : 'default' }}>{editing ? 'Salvar' : 'Adicionar'}</button>
        </div>
      </div>
    </div>
  );
}

// Seletor de mês em DROPDOWN (clica → abre a lista), no lugar da fila que rolava
// pro lado (ruim no celular). options: [{key,label}]; selected=key; onSelect(key).
// Se o texto digitado for igual a um valor já usado a menos de espaços e
// maiúsculas, grava o que já existe. Sem isto, "ETF", "Etf" e "ETF " viram três
// categorias diferentes — e cada uma aparece zerada nos meses das outras.
const canonizar = (txt, existentes) => {
  const t = (txt || '').trim();
  if (!t) return '';
  return (existentes || []).find(e => e.toLowerCase() === t.toLowerCase()) || t;
};

// Escolher entre o que já existe em vez de digitar. O "+ nova" abre o campo livre
// pra quando for mesmo uma categoria/finalidade nova; tocar de novo no escolhido
// limpa o campo (os dois são opcionais).
function SeletorComNovo({ label, valor, onChange, opcoes, placeholder }) {
  const [livre, setLivre] = useState(!!valor && !opcoes.includes(valor));
  const chip = (on) => ({ padding: '6px 11px', borderRadius: 20, fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', border: '1px solid ' + (on ? COR_FIN : '#e2e2e2'), background: on ? COR_FIN + '1c' : '#fff', color: on ? '#1a7a4f' : '#888' });
  return (
    <>
      <label style={labelStyle}>{label}</label>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {opcoes.map(o => (
          <button key={o} onClick={() => { setLivre(false); onChange(valor === o ? '' : o); }} style={chip(!livre && valor === o)}>{o}</button>
        ))}
        <button onClick={() => { setLivre(true); onChange(''); }} style={chip(livre)}>+ nova</button>
      </div>
      {livre && <input autoFocus value={valor} onChange={e => onChange(e.target.value)} placeholder={placeholder} style={{ ...inputStyle, marginTop: 8 }} />}
    </>
  );
}

// Um ativo só, sem abrir o mês inteiro: chega tocando na linha da tabela (editar)
// ou no "+" no fim de uma categoria expandida (criar, já com a categoria e a
// finalidade daquele grupo preenchidas). Mexe só naquele holding do snapshot —
// os demais ficam como estavam. Sem `holding.id`, é um ativo novo.
function AtivoForm({ snap, holding, onClose }) {
  const life = useLife();
  const ehNovo = !holding.id;
  const [nome, setNome] = useState(holding.nome || '');
  const [categoria, setCategoria] = useState(holding.categoria || '');
  const [finalidade, setFinalidade] = useState(holding.finalidade || '');
  const [valor, setValor] = useState(String(holding.valor ?? ''));
  const [moeda, setMoeda] = useState(holding.moeda || 'BRL');
  const [externo, setExterno] = useState(!!holding.externo);
  // Chips oferecidos: as listas fixas. Canonização casa contra elas primeiro (pra
  // "renda fixa" virar "Renda Fixa") e depois contra o que já existe na carteira
  // (pra um "CDB" antigo, fora da lista, não virar duplicata ao ser reeditado).
  const todosHoldings = (life.financas.snapshots || []).flatMap(s => s.holdings || []);
  const catsUsadas = [...new Set(todosHoldings.map(h => (h.categoria || '').trim()).filter(Boolean))];
  const finsUsadas = [...new Set(todosHoldings.map(h => (h.finalidade || '').trim()).filter(Boolean))];
  const podeSalvar = nome.trim() && evalValor(valor) > 0 && !contaInvalida(valor);
  const salvar = () => {
    if (!podeSalvar) return;
    const campos = { nome: nome.trim(), categoria: canonizar(categoria, [...FIN_CATEGORIAS, ...catsUsadas]), finalidade: canonizar(finalidade, [...FIN_FINALIDADES, ...finsUsadas]) || undefined, valor: evalValor(valor), moeda, externo };
    const atuais = snap.holdings || [];
    life.saveFinancasSnapshot({
      ...snap,
      holdings: ehNovo
        ? [...atuais, { ...campos, id: 'h' + Date.now().toString(36) }]
        : atuais.map(h => h.id === holding.id ? { ...h, ...campos } : h),
    });
    onClose();
  };
  const apagar = () => {
    life.saveFinancasSnapshot({ ...snap, holdings: (snap.holdings || []).filter(h => h.id !== holding.id) });
    onClose();
  };
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{ehNovo ? 'Novo ativo' : 'Editar ativo'}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <p style={{ fontSize: 12, color: '#aaa', margin: '0 0 4px' }}>em {fmtMesLongo(snap.mes)}</p>
        <label style={labelStyle}>Ativo</label>
        <input value={nome} onChange={e => setNome(e.target.value)} placeholder="ex.: Tesouro Selic" style={inputStyle} />
        <SeletorComNovo label="Categoria" valor={categoria} onChange={setCategoria} opcoes={FIN_CATEGORIAS} placeholder="ex.: Renda fixa" />
        <SeletorComNovo label="Finalidade" valor={finalidade} onChange={setFinalidade} opcoes={FIN_FINALIDADES} placeholder="ex.: Reserva" />
        <label style={labelStyle}>Valor (aceita conta)</label>
        <div style={{ display: 'flex', gap: 8 }}>
          <select value={moeda} onChange={e => setMoeda(e.target.value)} style={{ ...inputStyle, width: 78, flexShrink: 0 }}>
            <option value="BRL">R$</option>
            <option value="USD">US$</option>
          </select>
          <input type="text" inputMode="text" value={valor} onChange={e => setValor(e.target.value)} placeholder="ex.: 1000+2500" style={{ ...inputStyle, flex: 1, minWidth: 0 }} />
        </div>
        <PreviaConta txt={valor} />
        <label style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 12, fontSize: 12.5, color: '#777', cursor: 'pointer' }}>
          <input type="checkbox" checked={externo} onChange={e => setExterno(e.target.checked)} style={{ width: 15, height: 15, accentColor: COR_FIN }} />
          fora da carteira (ex.: FGTS — não entra no total/pizza)
        </label>
        <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
          {!ehNovo && <button onClick={apagar} style={{ padding: '12px 16px', borderRadius: 11, border: '1px solid #f0c0c0', background: '#fff', color: '#d05050', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Apagar</button>}
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, padding: '12px 0', borderRadius: 11, border: 'none', background: podeSalvar ? '#111' : '#ccc', color: '#fff', fontSize: 14, fontWeight: 700, cursor: podeSalvar ? 'pointer' : 'default' }}>{ehNovo ? 'Adicionar' : 'Salvar'}</button>
        </div>
      </div>
    </div>
  );
}

function MesDropdown({ options, selected, onSelect }) {
  const [open, setOpen] = useState(false);
  const cur = options.find(o => o.key === selected) || options[options.length - 1];
  return (
    <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
      <button onClick={() => setOpen(o => !o)} style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, width: '100%',
        padding: '10px 14px', borderRadius: 12, fontSize: 13.5, fontWeight: 700, cursor: 'pointer',
        border: '1px solid ' + COR_FIN + '55', background: COR_FIN + '10', color: '#1a7a4f',
      }}>
        <span style={{ textTransform: 'capitalize', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cur ? cur.label : 'mês'}</span>
        <span style={{ fontSize: 10, color: COR_FIN, flexShrink: 0 }}>{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 60 }} />
          <div style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 61, background: '#fff', border: '1px solid #e6e6e6', borderRadius: 12, boxShadow: '0 6px 24px rgba(0,0,0,0.14)', maxHeight: 280, overflowY: 'auto', padding: 4 }}>
            {options.map(o => (
              <button key={o.key} onClick={() => { onSelect(o.key); setOpen(false); }} style={{
                display: 'block', width: '100%', textAlign: 'left', padding: '10px 12px', borderRadius: 8, border: 'none', cursor: 'pointer',
                fontSize: 13.5, fontWeight: o.key === selected ? 700 : 500, textTransform: 'capitalize',
                background: o.key === selected ? COR_FIN + '16' : 'transparent', color: o.key === selected ? '#1a7a4f' : '#555',
              }}>{o.label}</button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// Cadeado de ocultar valores, em linha e monocromático (o emoji 🔒/🔓 destoava
// do resto). Herda a cor do botão via currentColor, como a bússola da aba Explorar.
function IconeCadeado({ aberto }) {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" focusable="false" style={{ display: 'block', margin: '0 auto' }}>
      <rect x="4.6" y="9" width="10.8" height="7.8" rx="1.9" />
      {/* fechado: a haste desce dos dois lados. aberto: ela fica suspensa à direita. */}
      <path d={aberto ? 'M7.1 9 V6.4 a2.9 2.9 0 0 1 5.8 0' : 'M7.1 9 V6.4 a2.9 2.9 0 0 1 5.8 0 V9'} />
    </svg>
  );
}

// A Vida Financeira. Mora na aba VF, hoje a única porta de entrada — o card que
// existia no hub do Life saiu quando a aba nasceu.
//
// `comoHub` (o que a VF passa): a capa mostra Gastos/Carteira/Salários como três
// cards horizontais, no formato dos cards de Viagens; escolhido um, ele ocupa a
// tela e um "← Vida Financeira" volta pra capa. Sem `comoHub` a seção abre direto
// na Carteira, com as três pastilhas em cima — é o formato antigo, que ninguém
// usa no momento mas continua funcionando.
export function FinancasSection({ comoHub }) {
  const life = useLife();
  const snaps = [...life.financas.snapshots].sort((a, b) => a.mes.localeCompare(b.mes));
  // Contagens do resumo à direita de cada card da capa (modo hub).
  const qtdAnosSal = (life.salarios || []).length;
  const qtdMesesGastos = (life.gastos || []).length;
  const [view, setView] = useState('tabela');
  const [selId, setSelId] = useState(null);
  const [form, setForm] = useState(null);
  const [rate, setRate] = useState('');
  const [buscando, setBuscando] = useState(false);
  const [sub, setSub] = useState(comoHub ? null : 'carteira');  // null = capa dos cards (só no modo hub)
  const [oculto, setOculto] = useState(true);

  const atual = snaps.find(s => s.id === selId) || snaps[snaps.length - 1] || null;
  const atualTemUSD = (atual?.holdings || []).some(h => h.moeda === 'USD');
  // Seletores de ano + mês da carteira. Trocar de ano leva pro mês mais recente dele.
  const anoSel = (atual?.mes || '').slice(0, 4);
  const anosCarteira = [...new Set(snaps.map(s => s.mes.slice(0, 4)))].sort().reverse();
  const mesesDoAno = snaps.filter(s => s.mes.slice(0, 4) === anoSel).reverse();
  const escolherAno = (a) => { const ult = snaps.filter(s => s.mes.slice(0, 4) === a).pop(); if (ult) setSelId(ult.id); };
  const [ativoEdit, setAtivoEdit] = useState(null);  // ativo aberto pra edição individual
  const agora = new Date();
  const mesAtualStr = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`;
  const ehMesCorrente = atual && atual.mes >= mesAtualStr;

  // Campo de cotação reflete o mês selecionado (cada mês trava a sua).
  useEffect(() => { setRate(atual?.usdRate ? String(atual.usdRate) : ''); }, [atual?.id]); // eslint-disable-line
  const rateNum = Number(rate) || 0;

  const salvarRate = (n) => { if (atual && n > 0) life.saveFinancasSnapshot({ ...atual, usdRate: n }); };
  const persistRate = () => salvarRate(Number(rate));
  const buscarDolar = async () => {
    if (!atual) return;
    setBuscando(true);
    const b = await fetchUsdRate(atual.mes);
    if (b) { setRate(b.toFixed(4)); salvarRate(b); }
    setBuscando(false);
  };

  const total = atual ? totalCarteiraBRL(atual.holdings, rateNum) : 0;

  const [pizzaGroup, setPizzaGroup] = useState('categoria');
  const temFinalidade = (atual?.holdings || []).some(h => !h.externo && h.finalidade);
  const pizzaOpcoes = [['nome', 'Por ativo'], ['categoria', 'Por categoria'], ...(temFinalidade ? [['finalidade', 'Por finalidade']] : []), ...(atualTemUSD ? [['moeda', 'Por moeda']] : [])];
  const FALLBACK_LABEL = { nome: 'Sem nome', categoria: 'Sem categoria', finalidade: 'Sem finalidade' };
  const MOEDA_LABEL = { USD: 'Dólar (US$)', BRL: 'Reais (R$)' };
  const grupoAtivo = pizzaOpcoes.some(([k]) => k === pizzaGroup) ? pizzaGroup : 'categoria';
  const agrupar = (campo) => {
    const m = {};
    (atual?.holdings || []).filter(h => !h.externo).forEach(h => {
      const c = campo === 'moeda' ? MOEDA_LABEL[h.moeda === 'USD' ? 'USD' : 'BRL'] : ((h[campo] || '').trim() || FALLBACK_LABEL[campo]);
      m[c] = (m[c] || 0) + valorBRL(h, rateNum);
    });
    return Object.entries(m).map(([label, valor]) => ({ label, valor })).sort((a, b) => b.valor - a.valor)
      .map((f, i) => ({ ...f, cor: FIN_PALETTE[i % FIN_PALETTE.length] }));
  };

  const tabBtn = (id, txt) => (
    <button onClick={() => setView(id)} style={{
      flex: 1, padding: '9px 0', borderRadius: 9, border: 'none', cursor: 'pointer', fontSize: 12.5, fontWeight: 700,
      background: view === id ? COR_FIN : '#eee', color: view === id ? '#fff' : '#888',
    }}>{txt}</button>
  );

  return (
    <div style={{ padding: '24px 20px 90px', maxWidth: 640, margin: '0 auto' }}>
      <div style={{ width: 36, height: 4, background: COR_FIN, borderRadius: 4, marginBottom: 12 }} />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
        <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: '#111', margin: 0 }}>Vida Financeira</h2>
        <button onClick={() => setOculto(o => !o)} title={oculto ? 'mostrar valores' : 'ocultar valores'} aria-label={oculto ? 'mostrar valores' : 'ocultar valores'} style={{ flexShrink: 0, border: '1px solid ' + (oculto ? COR_FIN + '66' : '#e2e2e2'), borderRadius: 12, background: oculto ? COR_FIN + '14' : '#fff', color: oculto ? COR_FIN : '#b0b0b0', cursor: 'pointer', width: 42, height: 42, lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><IconeCadeado aberto={!oculto} /></button>
      </div>
      {comoHub ? (sub === null ? (
        // Capa da VF: os três cards horizontais, no mesmo formato dos de Viagens.
        <div style={{ marginTop: 4 }}>
          {[
            { k: 'gastos', emoji: '🛍️', titulo: 'Gastos', qtd: qtdMesesGastos, unidade: qtdMesesGastos === 1 ? 'mês' : 'meses' },
            { k: 'carteira', emoji: '📈', titulo: 'Carteira', qtd: snaps.length, unidade: snaps.length === 1 ? 'mês' : 'meses' },
            { k: 'performance', emoji: '📊', titulo: 'Performance', meta: 'em construção' },
            { k: 'salarios', emoji: '💵', titulo: 'Salários', qtd: qtdAnosSal, unidade: qtdAnosSal === 1 ? 'ano' : 'anos' },
          ].map(c => (
            <button key={c.k} onClick={() => setSub(c.k)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', textAlign: 'left', background: COR_FIN + '12', border: '1px solid ' + COR_FIN + '33', borderRadius: 14, padding: '13px 16px', marginBottom: 10, cursor: 'pointer' }}>
              <span><span style={{ fontSize: 15 }}>{c.emoji}</span> <span style={{ fontFamily: "'Playfair Display', serif", fontSize: 15, fontWeight: 700, color: '#222' }}>{c.titulo}</span></span>
              <span style={{ fontSize: 12, color: '#999', fontStyle: c.meta ? 'italic' : 'normal' }}>{c.meta || (c.qtd ? `${c.qtd} ${c.unidade} ›` : '›')}</span>
            </button>
          ))}
        </div>
      ) : (
        <button onClick={() => setSub(null)} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, margin: '0 0 14px', padding: 0 }}>&larr; Vida Financeira</button>
      )) : (
        <div style={{ display: 'flex', gap: 6, marginBottom: 16 }}>
          {[['carteira', 'Carteira'], ['salarios', 'Salários'], ['gastos', 'Gastos']].map(([k, txt]) => (
            <button key={k} onClick={() => setSub(k)} style={{ flex: 1, padding: '9px 6px', borderRadius: 10, border: 'none', cursor: 'pointer', fontSize: 12.5, fontWeight: 700, background: sub === k ? COR_FIN : '#eee', color: sub === k ? '#fff' : '#888' }}>{txt}</button>
          ))}
        </div>
      )}

      <PrivacyCtx.Provider value={oculto}>
      {sub === 'salarios' && <SalariosVida />}
      {sub === 'gastos' && <GastosVida oculto={oculto} />}
      {/* Reservado: a Mari pediu o card já criado pra desenharmos depois. */}
      {sub === 'performance' && (
        <div style={{ marginTop: 12, padding: 28, borderRadius: 16, background: COR_FIN + '10', border: '1px dashed ' + COR_FIN + '55', textAlign: 'center' }}>
          <p style={{ fontFamily: "'Lora', serif", fontStyle: 'italic', fontSize: 16, color: '#555', margin: 0 }}>Performance — em construção.</p>
          <p style={{ fontSize: 13, color: '#999', marginTop: 8, lineHeight: 1.6 }}>Ainda não desenhamos esta parte. Quando quiser, me diga o que ela deve mostrar.</p>
        </div>
      )}

      {sub === 'carteira' && (<>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <p style={{ fontSize: 12.5, color: '#999', margin: 0 }}>carteira de investimentos · valores convertidos para R$</p>
        <button onClick={() => setForm({})} title="adicionar mês" style={{ width: 40, height: 40, borderRadius: 11, border: 'none', background: '#111', color: '#fff', fontSize: 22, cursor: 'pointer', lineHeight: 1, flexShrink: 0 }}>+</button>
      </div>

      {snaps.length === 0 ? (
        <div style={{ marginTop: 12, padding: 24, borderRadius: 16, background: COR_FIN + '10', border: '1px dashed ' + COR_FIN + '55', textAlign: 'center' }}>
          <p style={{ fontFamily: "'Lora', serif", fontStyle: 'italic', fontSize: 16, color: '#555', margin: 0 }}>Nenhum mês ainda.</p>
          <p style={{ fontSize: 13, color: '#999', marginTop: 8, lineHeight: 1.6 }}>Toque no + pra adicionar a carteira do mês — ou me mande como ela está que eu preencho.</p>
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, marginBottom: 14 }}>
            {/* Ano e mês em seletores separados: com anos acumulando, uma lista só
                de "jan/24 … dez/26" ficaria longa demais pra achar o mês. */}
            <div style={{ display: 'flex', gap: 8, flex: 1, minWidth: 0 }}>
              <MesDropdown options={anosCarteira.map(a => ({ key: a, label: a }))} selected={anoSel} onSelect={escolherAno} />
              <MesDropdown options={mesesDoAno.map(s => ({ key: s.id, label: fmtMes(s.mes) }))} selected={atual.id} onSelect={setSelId} />
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ fontSize: 10.5, color: '#aaa', textTransform: 'uppercase', letterSpacing: '0.5px' }}>total</div>
              <V style={{ fontFamily: "'Playfair Display', serif", fontSize: 22, fontWeight: 700, color: atualTemUSD && !rateNum ? '#c0392b' : '#1a7a4f' }}>{fmtBRL(total)}</V>
              {atualTemUSD && !rateNum && <div style={{ fontSize: 10, color: '#c0392b', fontWeight: 700, marginTop: 1 }}>⚠ falta a cotação — dólar fora</div>}
            </div>
          </div>

          {atualTemUSD && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 16, padding: '10px 12px', background: COR_FIN + '10', borderRadius: 11, fontSize: 12.5, color: '#555' }}>
              <span style={{ fontWeight: 700 }}>Dólar em {fmtMes(atual.mes)}:</span>
              <span>US$ 1 = R$</span>
              <input type="number" inputMode="decimal" step="0.0001" value={rate} onChange={e => setRate(e.target.value)} onBlur={persistRate} placeholder="5,40" style={{ ...inputStyle, width: 84, padding: '6px 8px', flexShrink: 0 }} />
              <button onClick={buscarDolar} disabled={buscando} style={{ background: '#fff', border: '1px solid ' + COR_FIN + '55', color: '#1a7a4f', borderRadius: 8, padding: '6px 10px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>{buscando ? 'buscando…' : '↻ buscar'}</button>
              <span style={{ width: '100%', marginTop: 2, color: rateNum ? '#aaa' : '#c0392b' }}>
                {rateNum ? (ehMesCorrente ? 'cotação atual (atualizável)' : 'travada no fechamento do mês') : 'defina a cotação para converter os ativos em dólar.'}
              </span>
            </div>
          )}

          <div style={{ display: 'flex', gap: 6, marginBottom: 18 }}>
            {tabBtn('tabela', 'Tabela')}
            {tabBtn('pizza', 'Pizza')}
            {tabBtn('evolucao', 'Evolução')}
          </div>

          {view === 'tabela' && <FinTabela holdings={atual.holdings} rate={rateNum} onEditar={setAtivoEdit} onNovo={(preset) => setAtivoEdit({ nome: '', valor: '', moeda: 'BRL', externo: false, ...preset })} />}
          {view === 'pizza' && (
            <>
              {pizzaOpcoes.length > 1 && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
                  {pizzaOpcoes.map(([g, txt]) => (
                    <button key={g} onClick={() => setPizzaGroup(g)} style={{ padding: '6px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: '1px solid ' + (grupoAtivo === g ? COR_FIN : '#e2e2e2'), background: grupoAtivo === g ? COR_FIN + '1c' : '#fff', color: grupoAtivo === g ? '#1a7a4f' : '#888' }}>{txt}</button>
                  ))}
                </div>
              )}
              <FinPizza fatias={agrupar(grupoAtivo)} total={total} />
            </>
          )}
          {view === 'evolucao' && <FinEvolucao snaps={snaps} />}

          <button onClick={() => setForm({ editing: atual })} style={{ marginTop: 22, background: 'none', border: '1px solid #ddd', borderRadius: 10, padding: '9px 14px', fontSize: 12.5, color: '#777', cursor: 'pointer' }}>Editar {fmtMesLongo(atual.mes)}</button>
        </>
      )}

      </>)}
      </PrivacyCtx.Provider>
      {form && <FinancasForm editing={form.editing} snaps={snaps} onClose={() => setForm(null)} />}
      {ativoEdit && atual && <AtivoForm snap={atual} holding={ativoEdit} onClose={() => setAtivoEdit(null)} />}
    </div>
  );
}

// ---- Salários vida (histórico de renda anual) ----
const SAL_MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function BarrasSalario({ barras, fmt }) {
  const fmtV = fmt || fmtBRL;
  const [hi, setHi] = useState(null);
  const oculto = useContext(PrivacyCtx);
  const W = 320, H = 110, padTop = 12, padBot = 18;
  const n = barras.length;
  const gap = n > 14 ? 2 : 5;
  const max = Math.max(...barras.map(b => b.valor), 1);
  const bw = n > 0 ? (W - (n - 1) * gap) / n : W;
  const tip = hi != null ? barras[hi] : null;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto' }}>
      {barras.map((b, i) => {
        const bh = Math.max(1, (b.valor / max) * (H - padTop - padBot));
        const x = i * (bw + gap), y = H - padBot - bh;
        return (
          <g key={i}>
            <rect x={x} y={y} width={bw} height={bh} rx="2" fill="#111" opacity={hi == null || hi === i ? 1 : 0.4}
              style={{ cursor: 'pointer' }} onMouseEnter={() => setHi(i)} onMouseLeave={() => setHi(null)} onClick={() => setHi(hi === i ? null : i)} />
            {(n <= 14 || i % 2 === 0) && <text x={x + bw / 2} y={H - 6} textAnchor="middle" fontSize="7.5" fill="#bbb">{b.label}</text>}
          </g>
        );
      })}
      {tip && (() => {
        const bh = Math.max(1, (tip.valor / max) * (H - padTop - padBot));
        const cxp = hi * (bw + gap) + bw / 2, y = H - padBot - bh;
        const rw = 84, rh = 26, tx = Math.max(rw / 2 + 2, Math.min(W - rw / 2 - 2, cxp)), ry = Math.max(0, y - rh - 4);
        return (
          <g pointerEvents="none">
            <rect x={tx - rw / 2} y={ry} width={rw} height={rh} rx="5" fill="#111" opacity="0.92" />
            <text x={tx} y={ry + 11} textAnchor="middle" fontSize="8" fill="#bbb">{tip.full}</text>
            <text x={tx} y={ry + 21} textAnchor="middle" fontSize="9" fontWeight="700" fill="#fff" style={{ filter: oculto ? 'blur(4px)' : 'none' }}>{fmtV(tip.valor)}</text>
          </g>
        );
      })()}
    </svg>
  );
}

function SalariosVida() {
  const life = useLife();
  const [aberto, setAberto] = useState(null);
  const [abertoP, setAbertoP] = useState(null);
  const [modo, setModo] = useState('ganhos');
  const [form, setForm] = useState(null);

  let acc = 0, prevTotal = null;
  const anos = (life.salarios || []).map(a => {
    const total = (a.meses || []).reduce((s, v) => s + (Number(v) || 0), 0) + (Number(a.extra) || 0) + (Number(a.bonus) || 0);
    acc += total;
    const yoy = a.yoy != null ? a.yoy : (prevTotal ? (total / prevTotal - 1) * 100 : null);
    prevTotal = total;
    return { ...a, total, media: total / 12, vida: acc, yoyCalc: yoy };
  });
  const vidaTotal = acc;
  const maxTotal = Math.max(...anos.map(a => a.total), 1);

  const snaps2026 = [...life.financas.snapshots].filter(s => s.mes.startsWith('2026')).sort((x, y) => x.mes.localeCompare(y.mes));
  const mesesPL = snaps2026.map(s => ({ mes: s.mes, valor: totalCarteiraBRL(s.holdings, rateOf(s)) }));
  // Patrimônio por ano: anos fechados (pl) + 2026 (último ponto); 2026 guarda os meses.
  const patrimonioAnos = anos.filter(a => a.ano < 2026 && a.pl != null).map(a => ({ ano: a.ano, valor: a.pl, meses: null }));
  if (mesesPL.length) patrimonioAnos.push({ ano: 2026, valor: mesesPL[mesesPL.length - 1].valor, meses: mesesPL });
  else { const a26 = anos.find(a => a.ano === 2026); if (a26 && a26.pl != null) patrimonioAnos.push({ ano: 2026, valor: a26.pl, meses: null }); }

  // Destaques do ano corrente (último ano da lista)
  const cy = anos[anos.length - 1] || {};
  const plAtual = mesesPL.length ? mesesPL[mesesPL.length - 1].valor : (cy.pl != null ? cy.pl : 0);
  // ---- Quanto SAIU (era "quanto poupei") ----
  // O destaque antigo dizia "poupei X%", calculado como (patrimônio de hoje −
  // patrimônio do ano passado) ÷ renda. Isso conta o RENDIMENTO dos ativos como
  // se fosse dinheiro guardado: num ano de bolsa boa o número inflava sozinho,
  // sem ela ter poupado um real a mais. Ela pediu o contrário — o que de fato
  // saiu, vindo dos Gastos, e o que sobrou, que é o aporte novo de verdade.
  //
  // Comparação mês a mês, e só onde os DOIS lados existem: mês que tem gasto
  // lançado E salário preenchido. A 1ª versão comparava o gasto de 8 meses com o
  // salário só dos meses que ela já tinha digitado, e passava de 100% sem ela ter
  // gastado mais do que ganhou. Extra e bônus são anuais: entram na proporção dos
  // meses contados, senão o "gastei" briga com o "ganhei" logo ao lado.
  const gastoDoAno = (a) => {
    if (!a.meses) return null;
    const gastoDe = (m) => (m.itens || []).reduce((t, i) => t + (Number(i.valor) || 0), 0);
    const doAno = (life.gastos || []).filter(m => String(m.mes || '').startsWith(String(a.ano)));
    const pares = doAno
      .map(m => ({ i: Number(m.mes.slice(5, 7)) - 1, gasto: gastoDe(m) }))
      .filter(x => x.i >= 0 && x.i < 12 && x.gasto > 0 && (Number(a.meses[x.i]) || 0) > 0);
    if (!pares.length) return null;
    const total = pares.reduce((s, x) => s + x.gasto, 0);
    const salario = pares.reduce((s, x) => s + Number(a.meses[x.i]), 0);
    const anuais = (Number(a.extra) || 0) + (Number(a.bonus) || 0);
    const renda = salario + anuais * pares.length / 12;
    return {
      total, renda, sobrou: renda - total, pct: total / renda * 100, n: pares.length,
      de: MES_ABREV[Math.min(...pares.map(x => x.i))], ate: MES_ABREV[Math.max(...pares.map(x => x.i))],
      temAnuais: anuais > 0,
    };
  };
  const gastoCy = gastoDoAno(cy);
  const metaPL = Number(cy.metaPL) || 0;
  const metaProg = metaPL ? plAtual / metaPL * 100 : 0;

  const barrasGanhos = anos.map(a => ({ label: "'" + String(a.ano).slice(2), full: String(a.ano), valor: a.total }));
  const barrasPatr = patrimonioAnos.map(p => ({ label: "'" + String(p.ano).slice(2), full: String(p.ano), valor: p.valor }));

  const chip = (k, txt) => <button onClick={() => setModo(k)} style={{ flex: 1, padding: '8px 0', borderRadius: 9, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700, background: modo === k ? COR_FIN : '#eee', color: modo === k ? '#fff' : '#888' }}>{txt}</button>;
  const rowMes = { display: 'flex', justifyContent: 'space-between', fontSize: 12.5, padding: '5px 0', borderBottom: '1px solid #f5f5f5' };
  const destaque = (rotulo, valor, sub, subCor, prog) => (
    <div style={{ flex: 1, background: '#fafafa', borderRadius: 12, padding: '11px 12px', minWidth: 0 }}>
      <div style={{ fontSize: 9.5, color: '#aaa', textTransform: 'uppercase', letterSpacing: '0.3px', lineHeight: 1.25 }}>{rotulo}</div>
      <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 17, fontWeight: 700, color: '#111', marginTop: 4, lineHeight: 1 }}>{valor}</div>
      {sub && <div style={{ fontSize: 10.5, color: subCor || '#999', marginTop: 3, fontWeight: subCor ? 700 : 400 }}>{sub}</div>}
      {prog != null && <div style={{ height: 4, background: '#e8e8e8', borderRadius: 4, marginTop: 6, overflow: 'hidden' }}><div style={{ height: '100%', width: Math.min(100, Math.max(0, prog)) + '%', background: '#1a7a4f', borderRadius: 4 }} /></div>}
    </div>
  );

  return (
    <div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
        {chip('ganhos', 'Ganhos por ano')}
        {chip('patrimonio', 'Patrimônio por ano')}
      </div>

      {modo === 'ganhos' ? (
        <>
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            {destaque('ganhei em ' + (cy.ano || ''), <V>{fmtBRLcurto(cy.total || 0)}</V>)}
            {gastoCy && destaque('gastei em ' + (cy.ano || ''), <V>{fmtBRLcurto(gastoCy.total)}</V>,
              <span>{gastoCy.pct.toFixed(0)}% · sobrou <V>{fmtBRLcurto(gastoCy.sobrou)}</V></span>)}
            {metaPL > 0 && destaque('meta de PL', <V>{fmtBRLcurto(metaPL)}</V>, metaProg.toFixed(0) + '% atingido', '#1a7a4f', metaProg)}
          </div>
          {gastoCy && (
            <p style={{ fontSize: 11, color: '#aaa', margin: '-4px 0 12px', lineHeight: 1.45 }}>
              Comparados os mesmos {gastoCy.n} meses ({gastoCy.de}–{gastoCy.ate}): o que você gastou contra
              o que ganhou neles{gastoCy.temAnuais ? ', com extra e bônus na proporção desses meses' : ''} —
              por isso os dois números não batem com o "ganhei" do ano inteiro. O que sobrou é o dinheiro novo
              que dá pra aportar, sem contar o que os investimentos renderam.
            </p>
          )}
          <BarrasSalario barras={barrasGanhos} />
          <p style={{ fontSize: 12, color: '#999', textAlign: 'center', margin: '8px 0 0' }}>ganho na vida <b style={{ color: '#555' }}><V>{fmtBRL(vidaTotal)}</V></b> · {anos.length} anos</p>
          <div style={{ marginTop: 18 }}>
            {[...anos].reverse().map(a => {
              const exp = aberto === a.ano;
              const g = gastoDoAno(a);   // ano sem gasto lançado não mostra nada (era "poupou X%")
              return (
                <div key={a.ano} style={{ border: '1px solid #eee', borderRadius: 12, marginBottom: 8, overflow: 'hidden', background: '#fff' }}>
                  <div onClick={() => setAberto(exp ? null : a.ano)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', cursor: 'pointer' }}>
                    <div style={{ flexShrink: 0, textAlign: 'center', minWidth: 40 }}>
                      <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, fontWeight: 700, color: '#111', lineHeight: 1 }}>{a.ano}</div>
                      <div style={{ fontSize: 9.5, color: '#aaa', marginTop: 2 }}>{a.idade} anos</div>
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, color: '#333', fontWeight: 600 }}>{a.cargo}</div>
                      <div style={{ fontSize: 11.5, color: '#999', marginTop: 2 }}>média <V>{fmtBRLcurto(a.media)}</V>/mês{g ? ` · gastou ${g.pct.toFixed(0)}%` : ''}</div>
                      <div style={{ height: 4, background: '#f0f0f0', borderRadius: 4, marginTop: 6, overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: (a.total / maxTotal * 100) + '%', background: '#111', borderRadius: 4 }} />
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontSize: 14.5, fontWeight: 700, color: '#111', whiteSpace: 'nowrap' }}><V>{fmtBRLcurto(a.total)}</V></div>
                      {a.yoyCalc != null && <div style={{ fontSize: 11.5, fontWeight: 700, color: a.yoyCalc >= 0 ? '#1a7a4f' : '#c0392b' }}>{a.yoyCalc >= 0 ? '▲' : '▼'} {Math.abs(a.yoyCalc).toFixed(0)}%</div>}
                    </div>
                  </div>
                  {exp && (
                    <div style={{ padding: '0 14px 12px', borderTop: '1px solid #f3f3f3' }}>
                      <div style={{ marginTop: 8 }}>
                        {a.meses.map((v, mi) => (
                          <div key={mi} style={{ ...rowMes, color: v ? '#444' : '#ccc' }}>
                            <span style={{ textTransform: 'capitalize' }}>{SAL_MESES[mi]}</span><V>{v ? fmtBRL(v) : '—'}</V>
                          </div>
                        ))}
                        {a.extra > 0 && <div style={{ ...rowMes, color: '#444' }}><span>extra</span><V>{fmtBRL(a.extra)}</V></div>}
                        {a.bonus > 0 && <div style={{ ...rowMes, color: '#444' }}><span>bônus</span><V>{fmtBRL(a.bonus)}</V></div>}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, paddingTop: 8, borderTop: '1px solid #eee', fontSize: 13, fontWeight: 700, color: '#111' }}>
                        <span>Total do ano</span><V>{fmtBRL(a.total)}</V>
                      </div>
                      {a.pl != null && <div style={{ fontSize: 11.5, color: '#999', marginTop: 6 }}>patrimônio no fim do ano: <V>{fmtBRL(a.pl)}</V></div>}
                      <button onClick={() => setForm({ editing: a })} style={{ marginTop: 12, background: 'none', border: '1px solid #ddd', borderRadius: 9, padding: '8px 14px', fontSize: 12.5, color: '#777', cursor: 'pointer' }}>Editar {a.ano}</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <button onClick={() => setForm({ novo: true })} style={{ background: 'none', border: '1px dashed #ccc', borderRadius: 10, padding: '11px 0', width: '100%', color: '#999', fontSize: 13, fontWeight: 600, cursor: 'pointer', marginTop: 4 }}>+ adicionar ano</button>
        </>
      ) : (
        <>
          <BarrasSalario barras={barrasPatr} />
          <div style={{ marginTop: 16 }}>
            {patrimonioAnos.length === 0 ? (
              <p style={{ color: '#bbb', fontStyle: 'italic', fontSize: 13, textAlign: 'center', padding: '16px 0' }}>Sem patrimônio registrado ainda.</p>
            ) : [...patrimonioAnos].reverse().map((p, i, arr) => {
              const prev = arr[i + 1];
              const pct = prev && prev.valor ? (p.valor - prev.valor) / prev.valor * 100 : null;
              const temMeses = p.meses && p.meses.length > 0;
              const exp = abertoP === p.ano;
              return (
                <div key={p.ano} style={{ border: '1px solid #eee', borderRadius: 12, marginBottom: 8, overflow: 'hidden', background: '#fff' }}>
                  <div onClick={temMeses ? () => setAbertoP(exp ? null : p.ano) : undefined} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', cursor: temMeses ? 'pointer' : 'default' }}>
                    <div style={{ flexShrink: 0, minWidth: 40 }}>
                      <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, fontWeight: 700, color: '#111', lineHeight: 1 }}>{p.ano}</div>
                      <div style={{ fontSize: 9.5, color: '#aaa', marginTop: 2 }}>{temMeses ? 'mês a mês' : 'fim do ano'}</div>
                    </div>
                    <div style={{ flex: 1 }} />
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontSize: 14.5, fontWeight: 700, color: '#111', whiteSpace: 'nowrap' }}><V>{fmtBRL(p.valor)}</V></div>
                      {pct != null && <div style={{ fontSize: 11.5, fontWeight: 700, color: pct >= 0 ? '#1a7a4f' : '#c0392b' }}>{pct >= 0 ? '▲' : '▼'} {Math.abs(pct).toFixed(0)}%</div>}
                    </div>
                  </div>
                  {exp && temMeses && (
                    <div style={{ padding: '0 14px 12px', borderTop: '1px solid #f3f3f3' }}>
                      <div style={{ marginTop: 8 }}>
                        {[...p.meses].reverse().map((m, mi, ma) => {
                          const pm = ma[mi + 1];
                          const dpct = pm && pm.valor ? (m.valor - pm.valor) / pm.valor * 100 : null;
                          return (
                            <div key={m.mes} style={{ ...rowMes, color: '#444', alignItems: 'center' }}>
                              <span style={{ textTransform: 'capitalize' }}>{fmtMes(m.mes)}</span>
                              <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                {dpct != null && <span style={{ fontSize: 11, fontWeight: 700, color: dpct >= 0 ? '#1a7a4f' : '#c0392b' }}>{dpct >= 0 ? '▲' : '▼'} {Math.abs(dpct).toFixed(1)}%</span>}
                                <b><V>{fmtBRL(m.valor)}</V></b>
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <p style={{ fontSize: 11, color: '#aaa', marginTop: 8, lineHeight: 1.5 }}>anos fechados pelo patrimônio do fim do ano; 2026 pelos meses salvos na carteira (toque pra abrir).</p>
        </>
      )}

      {form && <SalarioForm editing={form.editing} onClose={() => setForm(null)} />}
    </div>
  );
}

function SalarioForm({ editing, onClose }) {
  const life = useLife();
  const [ano, setAno] = useState(editing?.ano ? String(editing.ano) : '');
  const [idade, setIdade] = useState(editing?.idade != null ? String(editing.idade) : '');
  const [cargo, setCargo] = useState(editing?.cargo || '');
  const [meses, setMeses] = useState(editing ? editing.meses.map(v => v ? String(v) : '') : Array(12).fill(''));
  const [extra, setExtra] = useState(editing?.extra ? String(editing.extra) : '');
  const [bonus, setBonus] = useState(editing?.bonus ? String(editing.bonus) : '');
  const [pl, setPl] = useState(editing?.pl != null ? String(editing.pl) : '');
  const [metaPL, setMetaPL] = useState(editing?.metaPL != null ? String(editing.metaPL) : '');
  const setMes = (i, v) => setMeses(meses.map((x, j) => j === i ? v : x));
  const temContaInvalida = [...meses, extra, bonus, pl, metaPL].some(contaInvalida);
  const podeSalvar = Number(ano) >= 2000 && !temContaInvalida;
  const salvar = () => {
    if (!podeSalvar) return;
    life.saveSalarioAno({
      ...(editing || {}),
      ano: Number(ano), idade: Number(idade) || undefined, cargo: cargo.trim(),
      meses: meses.map(v => evalValor(v) || 0),
      extra: evalValor(extra) || 0, bonus: evalValor(bonus) || 0,
      // evalValor (e não Number) também aqui: com `Number`, digitar "80000+5000"
      // dava NaN, o teste falhava e o campo era descartado — a conta sumia.
      pl: evalValor(pl) > 0 ? evalValor(pl) : undefined,
      metaPL: evalValor(metaPL) > 0 ? evalValor(metaPL) : undefined,
    });
    onClose();
  };
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{editing ? 'Editar ano' : 'Novo ano'}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <div style={{ flex: 1 }}><label style={labelStyle}>Ano</label><input type="number" value={ano} onChange={e => setAno(e.target.value)} placeholder="2026" style={inputStyle} /></div>
          <div style={{ flex: 1 }}><label style={labelStyle}>Idade</label><input type="number" value={idade} onChange={e => setIdade(e.target.value)} placeholder="27" style={inputStyle} /></div>
        </div>
        <label style={labelStyle}>Cargo / empresa</label>
        <input value={cargo} onChange={e => setCargo(e.target.value)} placeholder="ex.: Analista — Research" style={inputStyle} />
        <label style={labelStyle}>Ganhos por mês (R$ · aceita conta)</label>
        {meses.map((v, i) => (
          <div key={i} style={{ marginBottom: 5 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 32, fontSize: 12.5, color: '#888', textTransform: 'capitalize' }}>{SAL_MESES[i]}</span>
              <input type="text" inputMode="text" value={v} onChange={e => setMes(i, e.target.value)} placeholder="0" style={{ ...inputStyle, flex: 1 }} />
            </div>
            <PreviaConta txt={v} />
          </div>
        ))}
        <div style={{ display: 'flex', gap: 8 }}>
          <div style={{ flex: 1 }}><label style={labelStyle}>Extra (aceita conta)</label><input type="text" value={extra} onChange={e => setExtra(e.target.value)} placeholder="ex.: 500+300+120" style={inputStyle} /><PreviaConta txt={extra} /></div>
          <div style={{ flex: 1 }}><label style={labelStyle}>Bônus (aceita conta)</label><input type="text" value={bonus} onChange={e => setBonus(e.target.value)} placeholder="0" style={inputStyle} /><PreviaConta txt={bonus} /></div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <div style={{ flex: 1 }}><label style={labelStyle}>Patrimônio fim do ano</label><input type="text" value={pl} onChange={e => setPl(e.target.value)} placeholder="ex.: 80325" style={inputStyle} /><PreviaConta txt={pl} /></div>
          <div style={{ flex: 1 }}><label style={labelStyle}>Meta de patrimônio</label><input type="text" value={metaPL} onChange={e => setMetaPL(e.target.value)} placeholder="ex.: 400000" style={inputStyle} /><PreviaConta txt={metaPL} /></div>
        </div>
        {temContaInvalida && <p style={{ fontSize: 12, color: '#c0392b', margin: '12px 0 0', textAlign: 'center' }}>Tem uma conta escrita errado — corrija pra poder salvar.</p>}
        <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
          {editing && <button onClick={() => { life.deleteSalarioAno(editing.ano); onClose(); }} style={{ padding: '12px 16px', borderRadius: 11, border: '1px solid #f0c0c0', background: '#fff', color: '#d05050', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Apagar</button>}
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, padding: '12px 0', borderRadius: 11, border: 'none', background: podeSalvar ? '#111' : '#ccc', color: '#fff', fontSize: 14, fontWeight: 700, cursor: podeSalvar ? 'pointer' : 'default' }}>{editing ? 'Salvar' : 'Adicionar'}</button>
        </div>
      </div>
    </div>
  );
}

function TabelaGastos({ meses, cats, totalDe, valor }) {
  const cols = [...meses].reverse(); // mês mais recente primeiro
  const cell = { padding: '6px 8px', fontSize: 11.5, whiteSpace: 'nowrap', textAlign: 'right' };
  const stick = { position: 'sticky', left: 0, background: '#fff', textAlign: 'left' };
  return (
    <div style={{ overflowX: 'auto', marginTop: 4, border: '1px solid #f0f0f0', borderRadius: 10 }}>
      <table style={{ borderCollapse: 'collapse', fontSize: 11.5, minWidth: '100%' }}>
        <thead>
          <tr style={{ borderBottom: '1.5px solid #eee' }}>
            <th style={{ ...cell, ...stick, color: '#aaa', fontWeight: 600 }}>Categoria</th>
            {cols.map(m => <th key={m.mes} style={{ ...cell, color: '#aaa', fontWeight: 600, textTransform: 'capitalize' }}>{fmtMes(m.mes)}</th>)}
          </tr>
        </thead>
        <tbody>
          {cats.map(c => (
            <tr key={c} style={{ borderTop: '1px solid #f5f5f5' }}>
              <td style={{ ...cell, ...stick, color: '#333', fontWeight: 600 }}>{c}</td>
              {cols.map(m => { const v = valor(m, c); return <td key={m.mes} style={{ ...cell, color: v ? '#444' : '#ddd' }}><V>{v ? fmtBRLcurto(v) : '—'}</V></td>; })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr style={{ borderTop: '2px solid #eee', fontWeight: 700 }}>
            <td style={{ ...cell, ...stick, color: '#111' }}>Total</td>
            {cols.map(m => <td key={m.mes} style={{ ...cell, color: '#111' }}><V>{fmtBRLcurto(totalDe(m))}</V></td>)}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

// Gráfico de linhas por categoria. Começa VAZIO: a Mari não quer todas as linhas
// de uma vez, e sim ir escolhendo — uma de cada vez, podendo somar mais de uma pra
// comparar. `sels` é o conjunto de categorias escolhidas (multi-seleção).
function LinhasGastos({ meses, cats, valor }) {
  const [sels, setSels] = useState([]);
  const toggle = (c) => setSels(sels.includes(c) ? sels.filter(x => x !== c) : [...sels, c]);
  const oculto = useContext(PrivacyCtx);
  const blurTxt = oculto ? { filter: 'blur(3.5px)' } : null;
  const W = 320, H = 162, padTop = 12, padBot = 20, padLeft = 40, padRight = 10;
  const n = meses.length;
  const vals = (c) => meses.map(m => valor(m, c));
  const max = Math.max(...(sels.length ? sels.flatMap(c => vals(c)) : [0]), 1);
  // Eixo Y só em múltiplos de 500 (a Mari não quer valores quebrados no eixo). O
  // passo é o menor múltiplo de 500 que dá ~5 divisões; o topo é arredondado pra
  // cima até fechar num múltiplo de 500.
  const step = Math.max(500, Math.ceil(max / 5 / 500) * 500);
  const axisMax = Math.max(500, Math.ceil(max / step) * step);
  const x = (i) => n === 1 ? (padLeft + (W - padLeft - padRight) / 2) : padLeft + i * (W - padLeft - padRight) / (n - 1);
  const y = (v) => (H - padBot) - (v / axisMax) * (H - padTop - padBot);
  const pathFor = (c) => meses.map((m, i) => `${i ? 'L' : 'M'} ${x(i).toFixed(1)} ${y(valor(m, c)).toFixed(1)}`).join(' ');
  const corDe = (c) => FIN_PALETTE[cats.indexOf(c) % FIN_PALETTE.length];
  const ticks = []; for (let t = 0; t <= axisMax; t += step) ticks.push(t);
  return (
    <div style={{ marginTop: 4 }}>
      {/* Seletor ANTES do gráfico: a Mari escolhe as categorias e o gráfico
          aparece abaixo. */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {cats.map(c => { const on = sels.includes(c); return (
          <button key={c} onClick={() => toggle(c)} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '4px 9px', borderRadius: 20, fontSize: 11.5, fontWeight: 700, cursor: 'pointer', border: '1px solid ' + (on ? '#111' : '#e2e2e2'), background: on ? '#1111110d' : '#fff', color: on ? '#111' : '#888' }}>
            <span style={{ width: 9, height: 9, borderRadius: '50%', background: corDe(c), flexShrink: 0 }} />{c}
          </button>
        ); })}
      </div>
      <p style={{ fontSize: 11, color: '#aaa', margin: '8px 0 4px' }}>toque pra adicionar/remover categorias — dá pra comparar várias.</p>
      {sels.length === 0 ? (
        <p style={{ color: '#bbb', fontStyle: 'italic', fontSize: 13, textAlign: 'center', padding: '24px 0', lineHeight: 1.6 }}>Escolha uma ou mais categorias acima pra ver a evolução delas ao longo dos meses.</p>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto' }}>
          {ticks.map((t, i) => (
            <g key={'t' + i}>
              <line x1={padLeft} y1={y(t)} x2={W - padRight} y2={y(t)} stroke="#f0f0f0" strokeWidth="1" />
              <text x={padLeft - 4} y={y(t) + 3} textAnchor="end" fontSize="7.5" fill="#bbb" style={blurTxt}>{fmtBRLcurto(t)}</text>
            </g>
          ))}
          {meses.map((m, i) => (
            <g key={m.mes}>
              <line x1={x(i)} y1={padTop} x2={x(i)} y2={H - padBot} stroke="#f6f6f6" strokeWidth="1" />
              <text x={x(i)} y={H - 6} textAnchor="middle" fontSize="8" fill="#bbb">{fmtMes(m.mes)}</text>
            </g>
          ))}
          {sels.map(c => <path key={c} d={pathFor(c)} fill="none" stroke={corDe(c)} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />)}
          {/* Pontos e valores em TODAS as selecionadas, cada um na cor da sua linha
              (com várias, é o que distingue de quem é cada valor). */}
          {sels.map(c => meses.map((m, i) => {
            const v = valor(m, c);
            return (
              <g key={c + m.mes}>
                <circle cx={x(i)} cy={y(v)} r="2.6" fill={corDe(c)} />
                <text x={x(i)} y={Math.max(8, y(v) - 5)} textAnchor="middle" fontSize="7.5" fontWeight="700" fill={corDe(c)} style={blurTxt}>{fmtBRLcurto(v)}</text>
              </g>
            );
          }))}
        </svg>
      )}
    </div>
  );
}

function GastosVida({ oculto }) {
  const life = useLife();
  const [selMes, setSelMes] = useState(null);
  const [form, setForm] = useState(null);
  const [catExp, setCatExp] = useState(null); // categoria com itens abertos (drill-down)
  const [sub, setSub] = useState(null);        // null | 'anoano' | 'detalhados' (abas futuras)
  const meses = [...life.gastos].sort((a, b) => a.mes.localeCompare(b.mes));
  const totalDe = (m) => (m?.itens || []).reduce((s, i) => s + (Number(i.valor) || 0), 0);
  const atual = meses.find(m => m.mes === selMes) || meses[meses.length - 1] || null;
  const total = totalDe(atual);
  const valorMesCat = (m, c) => (m.itens || []).filter(x => x.categoria === c).reduce((s, x) => s + (Number(x.valor) || 0), 0); // soma TODOS os lançamentos da categoria no mês
  const addBtn = { display: 'block', background: 'none', border: '1px dashed #ccc', borderRadius: 10, padding: '11px 0', width: '100%', color: '#999', fontSize: 13, fontWeight: 600, cursor: 'pointer', marginTop: meses.length ? 12 : 16 };

  // Seletores separados de ano e mês (como na Carteira). Barras, tabela e linhas
  // acompanham o ANO selecionado.
  const anoSel = (atual?.mes || '').slice(0, 4);
  const anos = [...new Set(meses.map(m => m.mes.slice(0, 4)))].sort().reverse();
  const mesesDoAno = meses.filter(m => m.mes.slice(0, 4) === anoSel);
  const escolherAno = (a) => { const ult = meses.filter(m => m.mes.slice(0, 4) === a).pop(); if (ult) setSelMes(ult.mes); };
  const barras = mesesDoAno.map(m => ({ label: fmtMes(m.mes), full: fmtMesLongo(m.mes), valor: totalDe(m) }));

  // Totais por categoria do mês selecionado. A lista mostra só as 13 fixas com
  // gasto (esconde zeradas), na ordem definida. `extras` = qualquer categoria fora
  // das 13 com valor — não some, vira aviso pra Mari dizer onde encaixar.
  const totMes = {};
  (atual?.itens || []).forEach(i => { totMes[i.categoria] = (totMes[i.categoria] || 0) + (Number(i.valor) || 0); });
  const catsMes = GASTO_CATEGORIAS.filter(c => (totMes[c] || 0) !== 0);
  const extras = Object.keys(totMes).filter(c => !GASTO_CATEGORIAS.includes(c) && (totMes[c] || 0) !== 0);
  const maxCat = Math.max(...catsMes.map(c => totMes[c]), 1);
  // Tabela e linhas: as 13 (na ordem) que tiveram algum gasto no ano selecionado.
  const catsAno = GASTO_CATEGORIAS.filter(c => mesesDoAno.some(m => valorMesCat(m, c) > 0));

  if (meses.length === 0) {
    return (
      <div>
        <div style={{ marginTop: 12, padding: 24, borderRadius: 16, background: COR_FIN + '10', border: '1px dashed ' + COR_FIN + '55', textAlign: 'center' }}>
          <p style={{ fontFamily: "'Lora', serif", fontStyle: 'italic', fontSize: 16, color: '#555', margin: 0 }}>Nenhum mês ainda.</p>
        </div>
        <button onClick={() => setForm({ novo: true })} style={addBtn}>+ adicionar mês</button>
        {form && <GastoForm editing={form.editing} meses={meses} onClose={() => setForm(null)} />}
      </div>
    );
  }

  // Gastos detalhados: a tela nova (reusa o Gastos da Retrospectiva em modo 'vf').
  if (sub === 'detalhados') return <GastosDetalhado oculto={oculto} onBack={() => setSub(null)} />;
  // Ano a ano: placeholder até 2027 ter dados.
  if (sub === 'anoano') {
    return (
      <div>
        <button onClick={() => setSub(null)} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, margin: '0 0 14px', padding: 0 }}>&larr; Gastos</button>
        <div style={{ padding: 28, borderRadius: 16, background: COR_FIN + '10', border: '1px dashed ' + COR_FIN + '55', textAlign: 'center' }}>
          <p style={{ fontFamily: "'Lora', serif", fontStyle: 'italic', fontSize: 16, color: '#555', margin: 0 }}>Ano a ano — em construção.</p>
          <p style={{ fontSize: 13, color: '#999', marginTop: 8, lineHeight: 1.6 }}>Vamos montar quando 2027 tiver dados.</p>
        </div>
      </div>
    );
  }

  const secLabel = { fontSize: 11, color: '#aaa', textTransform: 'uppercase', letterSpacing: '0.5px', margin: '26px 0 6px', fontWeight: 600 };
  return (
    <div>
      {/* Dois cards → abas futuras. */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 18 }}>
        {[['anoano', '📅', 'Ano a ano'], ['detalhados', '🔍', 'Gastos detalhados']].map(([k, emoji, txt]) => (
          <button key={k} onClick={() => setSub(k)} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, textAlign: 'left', background: COR_FIN + '12', border: '1px solid ' + COR_FIN + '33', borderRadius: 14, padding: '12px 14px', cursor: 'pointer' }}>
            <span><span style={{ fontSize: 14 }}>{emoji}</span> <span style={{ fontFamily: "'Playfair Display', serif", fontSize: 13.5, fontWeight: 700, color: '#222' }}>{txt}</span></span>
            <span style={{ fontSize: 13, color: '#999' }}>›</span>
          </button>
        ))}
      </div>

      {/* Ano + mês + gasto no mês. */}
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, marginBottom: 14 }}>
        <div style={{ display: 'flex', gap: 8, flex: 1, minWidth: 0 }}>
          <MesDropdown options={anos.map(a => ({ key: a, label: a }))} selected={anoSel} onSelect={escolherAno} />
          <MesDropdown options={[...mesesDoAno].reverse().map(m => ({ key: m.mes, label: fmtMes(m.mes) }))} selected={atual.mes} onSelect={setSelMes} />
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{ fontSize: 10.5, color: '#aaa', textTransform: 'uppercase', letterSpacing: '0.5px' }}>gasto no mês</div>
          <V style={{ fontFamily: "'Playfair Display', serif", fontSize: 22, fontWeight: 700, color: '#111' }}>{fmtBRL(total)}</V>
        </div>
      </div>

      <p style={{ ...secLabel, marginTop: 0 }}>gastos por mês · {anoSel}</p>
      <BarrasSalario barras={barras} />

      <div style={{ marginTop: 18 }}>
        {extras.length > 0 && (
          <p style={{ fontSize: 12, color: '#b0752a', background: '#fdf6ec', border: '1px solid #f0dcc0', borderRadius: 9, padding: '8px 11px', margin: '0 0 10px', lineHeight: 1.5 }}>
            ⚠ Gasto em categoria fora das 13: <b>{extras.join(', ')}</b>. Me diga em qual das 13 isso deve entrar.
          </p>
        )}
        {catsMes.map(c => {
          const v = totMes[c] || 0;
          const itens = (life.gastosItens || []).filter(x => x.mes === atual.mes && x.categoria === c).sort((a, b) => (Number(b.valor) || 0) - (Number(a.valor) || 0));
          const aberto = catExp === c;
          // "outros" = quanto do total da categoria ainda NÃO foi detalhado em itens.
          // Toda categoria é expansível: sem nenhum item, expandir mostra "outros =
          // total inteiro"; conforme os itens são preenchidos (na aba Gastos
          // detalhados), o "outros" encolhe até zerar.
          const resto = Math.round((v - itens.reduce((s, it) => s + (Number(it.valor) || 0), 0)) * 100) / 100;
          return (
            <div key={c} style={{ padding: '8px 0', borderBottom: '1px solid #f3f3f3' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                <span onClick={() => setCatExp(aberto ? null : c)} style={{ fontSize: 13.5, color: '#222', fontWeight: 600, cursor: 'pointer' }}>
                  <span style={{ color: COR_FIN, fontWeight: 700, marginRight: 5, fontSize: 11 }}>{aberto ? '▾' : '▸'}</span>
                  {c}
                </span>
                <span style={{ fontSize: 13.5, color: '#333', whiteSpace: 'nowrap' }}><V>{fmtBRL(v)}</V> <span style={{ fontSize: 11.5, color: '#aaa' }}>{total ? (v / total * 100).toFixed(0) : 0}%</span></span>
              </div>
              <div style={{ height: 4, background: '#f0f0f0', borderRadius: 4, marginTop: 5, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: (v / maxCat * 100) + '%', background: '#111', borderRadius: 4 }} />
              </div>
              {aberto && (
                <div style={{ margin: '8px 0 2px', paddingLeft: 16 }}>
                  {itens.map((it, j) => (
                    <div key={it.id || j} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '3px 0', fontSize: 12.5, color: '#666' }}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.nome}</span>
                      <span style={{ whiteSpace: 'nowrap', color: '#444' }}><V>{fmtBRL(Number(it.valor) || 0)}</V></span>
                    </div>
                  ))}
                  {Math.abs(resto) > 0.01 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '3px 0', fontSize: 12.5, color: '#aaa', fontStyle: 'italic' }}>
                      <span>outros</span><span><V>{fmtBRL(resto)}</V></span>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12, paddingTop: 8, borderTop: '2px solid #eee', fontSize: 13.5, fontWeight: 700, color: '#111' }}>
          <span>Total do mês</span><V>{fmtBRL(total)}</V>
        </div>
      </div>

      <button onClick={() => setForm({ editing: atual })} style={{ marginTop: 16, background: 'none', border: '1px solid #ddd', borderRadius: 10, padding: '9px 14px', fontSize: 12.5, color: '#777', cursor: 'pointer' }}>Editar {fmtMesLongo(atual.mes)}</button>

      <p style={secLabel}>tabela · mês a mês · {anoSel}</p>
      <TabelaGastos meses={mesesDoAno} cats={catsAno} totalDe={totalDe} valor={valorMesCat} />

      <p style={secLabel}>evolução por categoria · {anoSel}</p>
      <LinhasGastos meses={mesesDoAno} cats={catsAno} valor={valorMesCat} />

      <button onClick={() => setForm({ novo: true })} style={addBtn}>+ adicionar mês</button>
      {form && <GastoForm editing={form.editing} meses={meses} onClose={() => setForm(null)} />}
    </div>
  );
}

function GastoForm({ editing, meses, onClose }) {
  const life = useLife();
  const hojeMes = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const novaRow = () => ({ categoria: '', valor: '' });
  const [mes, setMes] = useState(editing?.mes || hojeMes());
  // Mês novo já nasce com as 13 categorias fixas preenchidas (na ordem), pra a
  // Mari só digitar os valores. As que ela deixar em branco são descartadas ao
  // salvar (o `limpos` abaixo só guarda linha com valor > 0). Editando um mês que
  // já existe, mostra as categorias dele, como antes.
  const [rows, setRows] = useState(editing?.itens?.length
    ? editing.itens.map(i => ({ categoria: i.categoria, valor: String(i.valor) }))
    : GASTO_CATEGORIAS.map(c => ({ categoria: c, valor: '' })));
  const catsUsadas = [...new Set((meses || []).flatMap(m => (m.itens || []).map(i => i.categoria)))];
  const setRow = (i, k, v) => setRows(rows.map((r, j) => j === i ? { ...r, [k]: v } : r));
  const addRow = () => setRows([...rows, novaRow()]);
  const delRow = (i) => setRows(rows.filter((_, j) => j !== i));
  // Guarda TODA categoria com nome, mesmo sem valor: em branco vira 0 (a Mari quer
  // as 13 preservadas; a lista do mês esconde as zeradas depois). Só linha sem nome
  // de categoria é ignorada.
  const comNome = rows.filter(r => r.categoria.trim());
  const totalPrev = comNome.reduce((s, r) => s + (evalValor(r.valor) || 0), 0);
  // Conta escrita errada não pode salvar 0 por cima sem avisar (mesma trava dos Salários).
  const temContaInvalida = rows.some(r => contaInvalida(r.valor));
  const podeSalvar = mes && comNome.length > 0 && !temContaInvalida;
  const salvar = () => {
    if (!podeSalvar) return;
    life.saveGastoMes({ mes, itens: comNome.map(r => ({ categoria: r.categoria.trim(), valor: evalValor(r.valor) || 0 })) });
    onClose();
  };
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{editing ? 'Editar mês' : 'Novo mês'}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <label style={labelStyle}>Mês</label>
        <input type="month" value={mes} onChange={e => setMes(e.target.value)} style={inputStyle} />
        <label style={labelStyle}>Gastos por categoria (R$ · aceita conta)</label>
        <datalist id="gasto-cats">{catsUsadas.map(c => <option key={c} value={c} />)}</datalist>
        {rows.map((r, i) => (
          <div key={i} style={{ marginBottom: 6 }}>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input list="gasto-cats" value={r.categoria} onChange={e => setRow(i, 'categoria', e.target.value)} placeholder="categoria" style={{ ...inputStyle, flex: 1.4, minWidth: 0 }} />
              <input type="text" inputMode="text" value={r.valor} onChange={e => setRow(i, 'valor', e.target.value)} placeholder="valor (ex.: 500+300)" style={{ ...inputStyle, width: 96, flexShrink: 0 }} />
              <button onClick={() => delRow(i)} title="remover" style={{ background: 'none', border: 'none', color: '#ccc', fontSize: 20, cursor: 'pointer', flexShrink: 0, padding: '0 2px' }}>×</button>
            </div>
            <PreviaConta txt={r.valor} />
          </div>
        ))}
        <button onClick={addRow} style={{ background: 'none', border: '1px dashed #ccc', borderRadius: 9, padding: '8px 0', width: '100%', color: '#999', fontSize: 13, cursor: 'pointer', marginTop: 2 }}>+ categoria</button>
        {temContaInvalida && <p style={{ fontSize: 12, color: '#c0392b', margin: '10px 0 0', textAlign: 'center' }}>Tem uma conta escrita errado — corrija pra poder salvar.</p>}
        <div style={{ textAlign: 'right', marginTop: 12, fontSize: 13, color: '#777' }}>Total: <b style={{ color: '#111' }}>{fmtBRL(totalPrev)}</b></div>
        <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
          {editing && <button onClick={() => { life.deleteGastoMes(editing.mes); onClose(); }} style={{ padding: '12px 16px', borderRadius: 11, border: '1px solid #f0c0c0', background: '#fff', color: '#d05050', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Apagar</button>}
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, padding: '12px 0', borderRadius: 11, border: 'none', background: podeSalvar ? '#111' : '#ccc', color: '#fff', fontSize: 14, fontWeight: 700, cursor: podeSalvar ? 'pointer' : 'default' }}>{editing ? 'Salvar' : 'Adicionar'}</button>
        </div>
      </div>
    </div>
  );
}

// ---- Saúde ----
const COR_SAUDE = '#d96459';
const SAUDE_LOCAIS = ['Smart Fit Pinheiros', 'Smart Fit Teodoro', 'Smart Fit Itaim'];
const PERIODOS = [['manha', 'manhã'], ['tarde', 'tarde'], ['noite', 'noite']];
const PERIODO_LABEL = { manha: 'manhã', tarde: 'tarde', noite: 'noite' };
const normPeriodo = (p) => (p === 'dia' ? 'manha' : p); // pesagens antigas salvas como 'dia' viram manhã
const TREINOS = [['pre', 'pré treino'], ['pos', 'pós treino']];
const TREINO_LABEL = { pre: 'pré treino', pos: 'pós treino' };
const hojeKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// Janela do gráfico de peso: quantos meses pra trás (null = tudo). LTM = últimos 12.
const PESO_JANELAS = [['1M', 1], ['3M', 3], ['6M', 6], ['LTM', 12], ['All', null]];
const inicioJanela = (meses) => {
  if (!meses) return '';
  const d = new Date(); d.setMonth(d.getMonth() - meses);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function PesoLinha({ pontos }) {
  if (pontos.length < 2) return null;
  const W = 320, H = 152, padTop = 14, padBot = 46, padLeft = 36, padRight = 10;
  const n = pontos.length;
  const vs = pontos.map(p => p.valor);
  const min = Math.min(...vs), max = Math.max(...vs);
  const pad = Math.max(2, (max - min) * 0.8); // folga p/ a linha não exagerar a variação
  const lo = min - pad, hi = max + pad, span = (hi - lo) || 1;
  const x = (i) => n === 1 ? W / 2 : padLeft + i * (W - padLeft - padRight) / (n - 1);
  const y = (v) => (H - padBot) - ((v - lo) / span) * (H - padTop - padBot);
  const path = pontos.map((p, i) => `${i ? 'L' : 'M'} ${x(i).toFixed(1)} ${y(p.valor).toFixed(1)}`).join(' ');
  const yLbl = H - padBot + 6; // topo da coluna de datas (giradas 270°, descem daqui)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', marginBottom: 6 }}>
      <text x={padLeft - 4} y={y(max) + 3} textAnchor="end" fontSize="7.5" fill="#bbb">{max.toLocaleString('pt-BR')}</text>
      <text x={padLeft - 4} y={y(min) + 3} textAnchor="end" fontSize="7.5" fill="#bbb">{min.toLocaleString('pt-BR')}</text>
      <path d={path} fill="none" stroke="#111" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
      {pontos.map((p, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(p.valor)} r="2.4" fill="#111" stroke="#fafafa" strokeWidth="1" />
          <text x={x(i)} y={yLbl} textAnchor="end" fontSize="7" fill="#bbb" transform={`rotate(270 ${x(i)} ${yLbl})`}>{fmtData(p.data)}</text>
        </g>
      ))}
    </svg>
  );
}

// O retrato do ano: quantas sessões de terapia, quantas consultas e quantos
// exames — contados pelos eventos de categoria "saúde" do Calendário (terapia,
// psiquiatria e exames são reconhecidos pelo título). Tocar num número abre a
// lista. Estava na Retrospectiva; voltou junto com o resto da Saúde (set/2026).
const fmtDiaMesAbrev = (s) => { const [, m, d] = s.split('-'); return `${+d} ${MES_ABREV[+m - 1]}`; };
function SaudeAno() {
  const cal = useCalendar();
  const [tipoSel, setTipoSel] = useState(null);
  const anoAtual = String(new Date().getFullYear());
  const [anoSelRaw, setAnoSel] = useState(anoAtual);
  const eventos = (cal.data.events || []).filter(e => e.categoria === 'saude');
  const anos = [...new Set(eventos.map(e => (e.inicio || '').slice(0, 4)).filter(Boolean))].filter(a => a <= anoAtual).sort().reverse();
  const anoSel = anos.includes(anoSelRaw) ? anoSelRaw : (anos[0] || anoAtual);
  const classifica = (e) => { const t = (e.titulo || '').toLowerCase(); if (/terapia|psic[oó]|psiqui/.test(t)) return 'terapia'; if (/exame/.test(t)) return 'exame'; return 'consulta'; };
  const grupos = { terapia: [], consulta: [], exame: [] };
  eventos.filter(e => (e.inicio || '').slice(0, 4) === anoSel).forEach(e => grupos[classifica(e)].push(e));
  const cards = [['terapia', 'sessões de terapia'], ['consulta', 'consultas'], ['exame', 'exames']]
    .map(([k, label]) => ({ k, label, itens: grupos[k].sort((a, b) => (b.inicio || '').localeCompare(a.inicio || '')) }))
    .filter(c => c.itens.length);
  const sel = cards.find(c => c.k === tipoSel);
  if (cards.length === 0) return null;   // sem nada no ano, o bloco nem aparece
  return (
    <div style={{ marginBottom: 22 }}>
      <p style={{ fontSize: 12.5, color: '#999', margin: '0 0 12px' }}>o ano em consultas, terapia e exames (do Calendário)</p>
      {anos.length > 1 && (
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4, marginBottom: 14 }}>
          {anos.map(a => (
            <button key={a} onClick={() => { setAnoSel(a); setTipoSel(null); }} style={{
              whiteSpace: 'nowrap', padding: '6px 14px', borderRadius: 20, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', flexShrink: 0,
              border: '1px solid ' + (anoSel === a ? COR_SAUDE : '#e2e2e2'), background: anoSel === a ? COR_SAUDE + '1c' : '#fff', color: anoSel === a ? '#333' : '#999',
            }}>{a}</button>
          ))}
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
        {cards.map(c => (
          <div key={c.k} onClick={() => setTipoSel(tipoSel === c.k ? null : c.k)} style={{ background: tipoSel === c.k ? COR_SAUDE + '1c' : COR_SAUDE + '10', border: '1px solid ' + (tipoSel === c.k ? COR_SAUDE : COR_SAUDE + '28'), borderRadius: 14, padding: '14px 12px', cursor: 'pointer' }}>
            <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, fontWeight: 700, color: '#111', lineHeight: 1 }}>{c.itens.length}</div>
            <div style={{ fontSize: 11, color: '#777', marginTop: 5 }}>{c.label}<span style={{ color: COR_SAUDE, fontWeight: 700 }}> ›</span></div>
          </div>
        ))}
      </div>
      {sel && (
        <div style={{ marginTop: 10, background: '#fff', border: '1px solid #eee', borderRadius: 12, padding: '12px 14px' }}>
          {sel.itens.map((e, i) => (
            <div key={e.id || i} style={{ display: 'flex', gap: 10, padding: '6px 0', borderBottom: '1px solid #f4f4f4' }}>
              <span style={{ fontSize: 12, color: COR_SAUDE, fontWeight: 700, width: 46, flexShrink: 0 }}>{fmtDiaMesAbrev(e.inicio)}</span>
              <span style={{ flex: 1, fontSize: 13.5, color: '#222' }}>{e.titulo || '—'}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Saúde: voltou pra Life em set/2026 (é uma ABA dela). O `embutido` desliga o
// título e o "voltar" próprios — quem embute já tem os seus.
export function SaudeSection({ onBack, backLabel = 'Life', embutido = false }) {
  const life = useLife();
  const cal = useCalendar();
  const [form, setForm] = useState(null);
  const [exMes, setExMes] = useState(null);
  const [fLocal, setFLocal] = useState(null);
  const [fPeriodo, setFPeriodo] = useState(null);
  const [janelaPeso, setJanelaPeso] = useState(null); // meses do gráfico de peso; null = All
  const [pesosAberto, setPesosAberto] = useState(false); // lista de pesos anteriores expandida?
  const [verPassado, setVerPassado] = useState(false);
  const [metaEdit, setMetaEdit] = useState(null); // { id, valor } — edição de meta de tempo da prova
  const s = life.saude || {};
  const todosPesos = [...(s.pesos || [])].sort((a, b) => (a.data || '').localeCompare(b.data || ''));
  const locaisUsados = [...new Set(todosPesos.map(p => p.local).filter(Boolean))];
  const pesos = todosPesos.filter(p => (!fLocal || p.local === fLocal) && (!fPeriodo || normPeriodo(p.periodo) === fPeriodo));
  const pesosDesc = [...pesos].reverse();
  const chipF = (active, label, onClick) => <button key={label} onClick={onClick} style={{ padding: '4px 10px', borderRadius: 20, fontSize: 11.5, fontWeight: 700, cursor: 'pointer', border: '1px solid ' + (active ? COR_SAUDE : '#e2e2e2'), background: active ? COR_SAUDE + '18' : '#fff', color: active ? COR_SAUDE : '#999' }}>{label}</button>;
  const remedios = [...(s.remedios || [])].sort((a, b) => (b.ativo ? 1 : 0) - (a.ativo ? 1 : 0) || (b.inicio || '').localeCompare(a.inicio || ''));
  const vacinas = [...(s.vacinas || [])].sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  const menstr = [...(s.menstruacao || [])].sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  const hk = hojeKey();
  const eventosSaude = (cal.data.events || []).filter(e => e.categoria === 'saude');
  // Por evento, calcula a PRÓXIMA e a ÚLTIMA ocorrência reais (respeita recorrência e exclusões
  // de ocorrência via eventOccursOn). Assim, apagar "só esta" some, e recorrente mostra a próxima.
  const agora = new Date();
  const nowHM = `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`;
  const pad2s = (n) => String(n).padStart(2, '0');
  const ymdOf = (d) => `${d.getFullYear()}-${pad2s(d.getMonth() + 1)}-${pad2s(d.getDate())}`;
  const hojeMid = new Date(); hojeMid.setHours(0, 0, 0, 0);
  const jaPassou = (dia, horaInicio) => dia === hk && horaInicio && horaInicio < nowHM;
  const proxOcorrencia = (e) => {
    for (let i = 0; i <= 730; i++) {
      const d = new Date(hojeMid); d.setDate(d.getDate() + i);
      if (!eventOccursOn(e, d)) continue;
      const dia = ymdOf(d);
      if (jaPassou(dia, e.horaInicio)) continue; // hoje, horário já passou → não é "próxima"
      return dia;
    }
    return null;
  };
  const ultimaOcorrencia = (e) => {
    for (let i = 0; i <= 730; i++) {
      const d = new Date(hojeMid); d.setDate(d.getDate() - i);
      if (!eventOccursOn(e, d)) continue;
      const dia = ymdOf(d);
      if (dia === hk && !jaPassou(dia, e.horaInicio)) continue; // hoje ainda não passou → não é passado
      return dia;
    }
    return null;
  };
  const ocKey = (o) => o.dia + ' ' + (o.ev.horaInicio || '');
  const consProximas = eventosSaude.map(e => ({ ev: e, dia: proxOcorrencia(e) })).filter(o => o.dia)
    .sort((a, b) => ocKey(a).localeCompare(ocKey(b)));
  const consPassadas = eventosSaude.map(e => ({ ev: e, dia: ultimaOcorrencia(e) })).filter(o => o.dia)
    .sort((a, b) => ocKey(b).localeCompare(ocKey(a)));
  const consultas = verPassado ? consPassadas : consProximas;

  // Retrospectiva de exercícios (do calendário), por mês.
  const exercicios = cal.data.exercicios || [];
  const mesAtualKey = hk.slice(0, 7); // só meses atuais e passados (sem futuros)
  // chips: do mais novo p/ o mais antigo (desc). barras (barrasEx): do mais antigo p/ o novo (reverse).
  const exMeses = [...new Set(exercicios.map(x => (x.data || '').slice(0, 7)).filter(Boolean))]
    .filter(mm => mm <= mesAtualKey)
    .sort().reverse();
  const exAtualMes = (exMes && exMeses.includes(exMes)) ? exMes : exMeses[0];
  const exDoMes = exercicios.filter(x => (x.data || '').slice(0, 7) === exAtualMes);
  const kmMes = exDoMes.filter(x => EXERCICIO_BY_ID[x.subtipo]?.grupo === 'corrida').reduce((acc, x) => acc + (Number(x.distancia) || 0), 0);
  const muscMes = exDoMes.filter(x => EXERCICIO_BY_ID[x.subtipo]?.grupo === 'treino').length;
  const corrMes = exDoMes.filter(x => EXERCICIO_BY_ID[x.subtipo]?.grupo === 'corrida').length;
  const anoEx = (exAtualMes || '').slice(0, 4);
  const exAno = exercicios.filter(x => (x.data || '').startsWith(anoEx) && (x.data || '').slice(0, 7) <= mesAtualKey);
  // A quebra por tipo (Perna, Corrida rua…) é do ANO — o mês fica só no resumo de cima.
  // Conta pelo subtipo CANÔNICO: 'corrida' (nome antigo) e 'corrida_prova' são a
  // mesma coisa e têm que somar na mesma linha.
  const porTipo = {};
  exAno.forEach(x => { const k = subtipoCanon(x.subtipo); porTipo[k] = (porTipo[k] || 0) + 1; });
  const tiposOrd = Object.entries(porTipo)
    .map(([id, n]) => ({ id, n, label: EXERCICIO_BY_ID[id]?.label || id, cor: EXERCICIO_BY_ID[id]?.cor || '#999' }))
    .sort((a, b) => b.n - a.n);
  const maxN = Math.max(...tiposOrd.map(t => t.n), 1);
  const kmAno = exAno.filter(x => EXERCICIO_BY_ID[x.subtipo]?.grupo === 'corrida').reduce((a, x) => a + (Number(x.distancia) || 0), 0);
  // "treino" (grupo) = só musculação; corrida/trilha/outros são grupos próprios. Os
  // rótulos abaixo dizem sempre de que período é cada número — as barras e o resumo
  // são do MÊS escolhido nos chips, e a última linha é do ANO até hoje.
  const treinoAno = exAno.filter(x => EXERCICIO_BY_ID[x.subtipo]?.grupo === 'treino').length;
  const corrAno = exAno.filter(x => EXERCICIO_BY_ID[x.subtipo]?.grupo === 'corrida').length;
  const barrasEx = [...exMeses].reverse().map(mm => ({ label: fmtMes(mm), full: fmtMesLongo(mm), valor: exercicios.filter(x => (x.data || '').slice(0, 7) === mm && EXERCICIO_BY_ID[x.subtipo]?.grupo === 'treino').length }));

  // Próximas metas: provas (corrida prova) futuras, do calendário; meta de tempo editável.
  const COR_CORRIDA = EXERCICIO_BY_ID.corrida?.cor || '#ef6c4d';
  const provasFuturas = exercicios
    .filter(x => EXERCICIO_BY_ID[x.subtipo]?.grupo === 'corrida' && x.subtipo !== 'corrida_treino' && (x.data || '') >= hk)
    .sort((a, b) => (a.data || '').localeCompare(b.data || ''));
  const labelProva = (x) => [x.distancia ? fmtKm(x.distancia) + 'km' : null, x.titulo].filter(Boolean).join(' · ') || 'Corrida';
  const metaLabel = (m) => { if (m == null || m === '') return ''; const s = typeof m === 'number' ? m : parseTempo(m); return s ? fmtTempo(s) : ''; };
  const salvarMeta = (x, valor) => { cal.saveExercicio({ ...x, metaTempo: parseTempo(valor) || undefined }); setMetaEdit(null); };

  const editLink = { background: 'none', border: 'none', color: '#bbb', fontSize: 11.5, cursor: 'pointer', flexShrink: 0, padding: 0 };
  const bloco = (titulo, addTipo, conteudo, acao) => (
    <div style={{ marginTop: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 17, color: '#111', margin: 0 }}>{titulo}</h3>
        {acao || (addTipo && <button onClick={() => setForm({ tipo: addTipo })} style={{ background: COR_SAUDE + '18', color: COR_SAUDE, border: 'none', borderRadius: 9, width: 30, height: 30, fontSize: 20, lineHeight: 1, cursor: 'pointer' }}>+</button>)}
      </div>
      {conteudo}
    </div>
  );
  const linha = (children, key) => <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0', borderBottom: '1px solid #f3f3f3' }}>{children}</div>;
  const vazio = (t) => <p style={{ fontSize: 13, color: '#bbb', fontStyle: 'italic', padding: '4px 0', lineHeight: 1.5 }}>{t}</p>;

  return (
    <div style={embutido ? { padding: 0 } : { padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      {!embutido && <>
        <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 18, padding: 0 }}>&larr; {backLabel}</button>
        <div style={{ width: 36, height: 4, background: COR_SAUDE, borderRadius: 4, marginBottom: 12 }} />
        <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: '#111', margin: '0 0 4px' }}>Saúde</h2>
        <p style={{ fontSize: 12.5, color: '#999', margin: 0 }}>consultas, peso, remédios, vacinas, menstruação</p>
      </>}

      {bloco('Consultas e exames', null,
        consultas.length === 0
          ? vazio(verPassado ? 'Nenhuma consulta passada.' : 'Marque um evento com categoria Saúde no Calendário que ele aparece aqui.')
          : consultas.map(o => linha(<>
            <span style={{ fontSize: 12.5, color: verPassado ? '#bbb' : COR_SAUDE, fontWeight: 700, width: 46, flexShrink: 0 }}>{fmtData(o.dia)}</span>
            <span style={{ flex: 1, fontSize: 14, color: '#222' }}>{o.ev.titulo}</span>
            {o.ev.horaInicio && <span style={{ fontSize: 12, color: '#aaa' }}>{o.ev.horaInicio}</span>}
          </>, o.ev.id)),
        (verPassado || consPassadas.length > 0) && (
          <button onClick={() => setVerPassado(v => !v)} style={{ padding: '5px 11px', borderRadius: 20, fontSize: 11.5, fontWeight: 700, cursor: 'pointer', border: '1px solid ' + (verPassado ? COR_SAUDE : '#e2e2e2'), background: verPassado ? COR_SAUDE + '18' : '#fff', color: verPassado ? COR_SAUDE : '#999' }}>
            {verPassado ? '← Próximas' : `Passado${consPassadas.length ? ` (${consPassadas.length})` : ''}`}
          </button>
        ))}

      {bloco('Exercícios', null, <>
        {provasFuturas.length > 0 && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 11, color: COR_CORRIDA, letterSpacing: '0.5px', textTransform: 'uppercase', fontWeight: 700, marginBottom: 8 }}>Próximas metas</div>
            {provasFuturas.map(x => (
              <div key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#fff', border: '1px solid #eee', borderRadius: 10, padding: '9px 12px', marginBottom: 6 }}>
                <span style={{ fontSize: 12, color: COR_CORRIDA, fontWeight: 700, minWidth: 46, flexShrink: 0 }}>{fmtData(x.data)}</span>
                <span style={{ flex: 1, fontSize: 14, color: '#222' }}>{labelProva(x)}</span>
                {metaEdit?.id === x.id ? (
                  <input autoFocus value={metaEdit.valor} onChange={e => setMetaEdit({ id: x.id, valor: e.target.value })}
                    onKeyDown={e => { if (e.key === 'Enter') salvarMeta(x, metaEdit.valor); }}
                    onBlur={() => salvarMeta(x, metaEdit.valor)} placeholder="ex.: 50:00"
                    style={{ ...inputStyle, width: 96, flexShrink: 0, padding: '5px 8px', fontSize: 13 }} />
                ) : (
                  <span onClick={() => setMetaEdit({ id: x.id, valor: metaLabel(x.metaTempo) })} style={{ fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0, color: x.metaTempo ? COR_CORRIDA : '#ccc' }}>
                    {x.metaTempo ? '🎯 ' + metaLabel(x.metaTempo) : '+ meta de tempo'}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
        {exMeses.length === 0 ? vazio('Registre exercícios no Calendário que a retrospectiva do mês aparece aqui.') : <>
          <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4, marginBottom: 8 }}>
            {exMeses.map(mm => (
              <button key={mm} onClick={() => setExMes(mm)} style={{ whiteSpace: 'nowrap', padding: '6px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700, cursor: 'pointer', flexShrink: 0, border: '1px solid ' + (exAtualMes === mm ? COR_SAUDE : '#e2e2e2'), background: exAtualMes === mm ? COR_SAUDE + '18' : '#fff', color: exAtualMes === mm ? COR_SAUDE : '#888' }}>{fmtMes(mm)}</button>
            ))}
          </div>
          {exMeses.length > 1 && <>
            <div style={{ fontSize: 11, color: '#aaa', textTransform: 'uppercase', letterSpacing: '0.4px', fontWeight: 700, marginBottom: 4 }}>musculação por mês</div>
            <BarrasSalario barras={barrasEx} fmt={(v) => v + (v === 1 ? ' treino' : ' treinos')} />
          </>}
          <div style={{ fontSize: 11, color: '#aaa', textTransform: 'uppercase', letterSpacing: '0.4px', fontWeight: 700, margin: '14px 0 4px' }}>em {fmtMesLongo(exAtualMes)}</div>
          <div style={{ display: 'flex', gap: 20, margin: '0 0 6px' }}>
            <div><span style={{ fontFamily: "'Playfair Display', serif", fontSize: 20, fontWeight: 700, color: '#111' }}>{exDoMes.length}</span> <span style={{ fontSize: 12, color: '#999' }}>{exDoMes.length === 1 ? 'exercício' : 'exercícios'}</span></div>
            {kmMes > 0 && <div><span style={{ fontFamily: "'Playfair Display', serif", fontSize: 20, fontWeight: 700, color: '#111' }}>{fmtKm(kmMes)} km</span> <span style={{ fontSize: 12, color: '#999' }}>corridos</span></div>}
          </div>
          <div style={{ fontSize: 12, color: '#888', marginBottom: 8 }}>musculação <b style={{ color: '#555' }}>{muscMes}×</b> · corrida <b style={{ color: '#555' }}>{corrMes}×</b></div>
          <div style={{ fontSize: 11, color: '#aaa', textTransform: 'uppercase', letterSpacing: '0.4px', fontWeight: 700, margin: '18px 0 2px' }}>por tipo · no ano de {anoEx}</div>
          {tiposOrd.map(t => (
            <div key={t.id} style={{ padding: '7px 0', borderBottom: '1px solid #f3f3f3' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: t.cor, flexShrink: 0 }} />
                <span style={{ flex: 1, fontSize: 13.5, color: '#222' }}>{t.label}</span>
                <span style={{ fontSize: 13.5, color: '#333', fontWeight: 600 }}>{t.n}×</span>
              </div>
              <div style={{ height: 4, background: '#f0f0f0', borderRadius: 4, marginTop: 5, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: (t.n / maxN * 100) + '%', background: t.cor, borderRadius: 4 }} />
              </div>
            </div>
          ))}
          <p style={{ fontSize: 12, color: '#999', marginTop: 10, lineHeight: 1.6 }}>No ano de {anoEx}, até hoje: <b style={{ color: '#555' }}>{exAno.length}</b> {exAno.length === 1 ? 'exercício' : 'exercícios'} — {treinoAno} de musculação, {corrAno} de corrida{kmAno > 0 ? ` (${fmtKm(kmAno)} km)` : ''}</p>
        </>}</>)}

      {bloco('Peso', 'peso', <>
        {todosPesos.length > 0 && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10, alignItems: 'center' }}>
            {locaisUsados.map(l => chipF(fLocal === l, l.replace('Smart Fit ', ''), () => setFLocal(fLocal === l ? null : l)))}
            {locaisUsados.length > 0 && <span style={{ color: '#e2e2e2' }}>·</span>}
            {PERIODOS.map(([k, l]) => chipF(fPeriodo === k, l, () => setFPeriodo(fPeriodo === k ? null : k)))}
          </div>
        )}
        {pesos.length >= 2 && (
          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', marginBottom: 4 }}>
            {PESO_JANELAS.map(([l, m]) => chipF(janelaPeso === m, l, () => setJanelaPeso(m)))}
          </div>
        )}
        {(() => {
          const ini = inicioJanela(janelaPeso);
          const doGrafico = pesos.filter(p => (p.data || '') >= ini);
          if (pesos.length >= 2 && doGrafico.length < 2) return <p style={{ fontSize: 12, color: '#aaa', margin: '8px 0 14px' }}>Menos de duas pesagens nesse período.</p>;
          return doGrafico.length >= 2 && <PesoLinha pontos={doGrafico} />;
        })()}
        {pesosDesc.length === 0 ? vazio('Nenhuma pesagem ainda.') : (pesosAberto ? pesosDesc : pesosDesc.slice(0, 1)).map((p, idx) => linha(<>
          <span style={{ fontSize: 12.5, color: '#999', width: 46, flexShrink: 0 }}>{fmtData(p.data)}</span>
          <span style={{ fontSize: 14, color: '#222', fontWeight: 600, width: 72, flexShrink: 0 }}>{(Number(p.valor) || 0).toLocaleString('pt-BR')} kg</span>
          <span style={{ flex: 1, fontSize: 11.5, color: '#aaa' }}>{[TREINO_LABEL[p.treino], PERIODO_LABEL[normPeriodo(p.periodo)], p.local].filter(Boolean).join(' · ')}</span>
          <button onClick={() => setForm({ tipo: 'peso', editing: p })} style={editLink}>editar</button>
          {idx === 0 && pesosDesc.length > 1 && <span onClick={() => setPesosAberto(v => !v)} title="pesos anteriores" style={{ cursor: 'pointer', color: '#bbb', fontSize: 12.5, fontWeight: 700, flexShrink: 0, marginLeft: 2 }}>{pesosAberto ? '▾' : `▸ ${pesosDesc.length - 1}`}</span>}
        </>, p.id))}
      </>)}

      {bloco('Remédios', 'remedio',
        remedios.length === 0 ? vazio('Nenhum remédio cadastrado.') : remedios.map(r => linha(<>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: r.ativo ? '#54c08a' : '#ddd', flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14, color: '#222', fontWeight: 600, textDecoration: r.ativo ? 'none' : 'line-through', opacity: r.ativo ? 1 : 0.55 }}>{r.nome}</div>
            <div style={{ fontSize: 11.5, color: '#aaa' }}>{[r.dose, r.duracao && ('por ' + r.duracao), r.inicio && ('desde ' + fmtData(r.inicio))].filter(Boolean).join(' · ')}</div>
          </div>
          <button onClick={() => setForm({ tipo: 'remedio', editing: r })} style={editLink}>editar</button>
        </>, r.id)))}

      {bloco('Vacinas', 'vacina',
        vacinas.length === 0 ? vazio('Nenhuma vacina registrada.') : vacinas.map(v => linha(<>
          <span style={{ fontSize: 12.5, color: '#999', width: 46, flexShrink: 0 }}>{fmtData(v.data)}</span>
          <span style={{ flex: 1, fontSize: 14, color: '#222' }}>{v.nome}</span>
          <button onClick={() => setForm({ tipo: 'vacina', editing: v })} style={editLink}>editar</button>
        </>, v.id)))}

      {bloco('Menstruação', 'menstruacao', <>
        {(() => {
          // Previsão pela média dos ciclos que ela registrou (ver saudeCalc.js).
          const p = previsaoMenstruacao(menstr, hk);
          if (!p) return null;
          const quando = p.faltam > 1 ? `daqui a ${p.faltam} dias` : p.faltam === 1 ? 'amanhã' : p.faltam === 0 ? 'hoje' : `era há ${-p.faltam} ${p.faltam === -1 ? 'dia' : 'dias'}`;
          return (
            <div style={{ background: '#fdeef3', border: '1px solid #f5c6d6', borderRadius: 12, padding: '10px 13px', marginBottom: 10 }}>
              <div style={{ fontSize: 13.5, color: '#8a2a4c', fontWeight: 700 }}>Próxima: por volta de {fmtData(p.proxima)} · {quando}</div>
              <div style={{ fontSize: 11.5, color: '#b0708a', marginTop: 3, lineHeight: 1.45 }}>
                pela média dos seus últimos {p.amostra} {p.amostra === 1 ? 'ciclo' : 'ciclos'}: {p.ciclo} dias{p.duracao ? ` · costuma durar ${p.duracao} ${p.duracao === 1 ? 'dia' : 'dias'}` : ''}
              </div>
            </div>
          );
        })()}
        {menstr.length === 0 ? vazio('Nenhum registro ainda.') : menstr.map((m, i) => {
          const prev = menstr[i + 1];
          const ciclo = prev ? Math.round((new Date(m.data) - new Date(prev.data)) / 86400000) : null;
          const dur = m.fim ? Math.round((new Date(m.fim) - new Date(m.data)) / 86400000) + 1 : null;
          return linha(<>
            <span style={{ fontSize: 12.5, color: '#999', width: 46, flexShrink: 0 }}>{fmtData(m.data)}</span>
            <span style={{ flex: 1, fontSize: 13.5, color: '#222' }}>{m.fim ? `até ${fmtData(m.fim)}` : 'início'}{dur ? ` · ${dur} ${dur === 1 ? 'dia' : 'dias'}` : ''}</span>
            {ciclo != null && <span style={{ fontSize: 11.5, color: '#aaa' }}>ciclo de {ciclo} dias</span>}
            <button onClick={() => setForm({ tipo: 'menstruacao', editing: m })} style={editLink}>editar</button>
          </>, m.id);
        })}
      </>)}

      {form && <SaudeForm tipo={form.tipo} editing={form.editing} onClose={() => setForm(null)} />}
    </div>
  );
}

function SaudeForm({ tipo, editing, onClose }) {
  const life = useLife();
  const [data, setData] = useState(editing?.data || hojeKey());
  const [valor, setValor] = useState(editing?.valor != null ? String(editing.valor) : '');
  const [treino, setTreino] = useState(editing?.treino || 'pos');
  const [periodo, setPeriodo] = useState(editing?.periodo || '');
  const outroLocal = editing?.local && !SAUDE_LOCAIS.includes(editing.local);
  const [localSel, setLocalSel] = useState(outroLocal ? 'Outro' : (editing?.local || SAUDE_LOCAIS[0]));
  const [localOutro, setLocalOutro] = useState(outroLocal ? editing.local : '');
  const [nome, setNome] = useState(editing?.nome || '');
  const [dose, setDose] = useState(editing?.dose || '');
  const [duracao, setDuracao] = useState(editing?.duracao || '');
  const [inicio, setInicio] = useState(editing?.inicio || '');
  const [fim, setFim] = useState(editing?.fim || '');
  const [ativo, setAtivo] = useState(editing?.ativo != null ? editing.ativo : true);
  const titulos = { peso: 'pesagem', remedio: 'remédio', vacina: 'vacina', menstruacao: 'registro' };

  let podeSalvar = false;
  if (tipo === 'peso') podeSalvar = !!data && Number(valor.replace(',', '.')) > 0;
  else if (tipo === 'remedio') podeSalvar = nome.trim().length > 0;
  else if (tipo === 'vacina') podeSalvar = nome.trim().length > 0 && !!data;
  else podeSalvar = !!data;

  const salvar = () => {
    if (!podeSalvar) return;
    const base = { id: editing?.id };
    if (tipo === 'peso') life.saveSaudeItem('pesos', { ...base, data, valor: Number(valor.replace(',', '.')), treino: treino || undefined, periodo: periodo || undefined, local: localSel === 'Outro' ? (localOutro.trim() || undefined) : localSel });
    else if (tipo === 'remedio') life.saveSaudeItem('remedios', { ...base, nome: nome.trim(), dose: dose.trim() || undefined, duracao: duracao.trim() || undefined, inicio: inicio || undefined, ativo: !!ativo });
    else if (tipo === 'vacina') life.saveSaudeItem('vacinas', { ...base, nome: nome.trim(), data });
    else life.saveSaudeItem('menstruacao', { ...base, data, fim: fim || undefined });
    onClose();
  };
  const apagar = () => { const map = { peso: 'pesos', remedio: 'remedios', vacina: 'vacinas', menstruacao: 'menstruacao' }; life.deleteSaudeItem(map[tipo], editing.id); onClose(); };

  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{editing ? 'Editar' : 'Nova'} {titulos[tipo]}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>

        {tipo === 'peso' && <>
          <label style={labelStyle}>Data</label>
          <input type="date" value={data} onChange={e => setData(e.target.value)} style={inputStyle} />
          <label style={labelStyle}>Peso (kg)</label>
          <input type="text" inputMode="decimal" value={valor} onChange={e => setValor(e.target.value)} placeholder="ex.: 62,5" style={inputStyle} />
          <label style={labelStyle}>Pré / pós treino</label>
          <select value={treino} onChange={e => setTreino(e.target.value)} style={inputStyle}>
            {TREINOS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            <option value="">—</option>
          </select>
          <label style={labelStyle}>Período (opcional)</label>
          <select value={periodo} onChange={e => setPeriodo(e.target.value)} style={inputStyle}>
            <option value="">—</option>
            {PERIODOS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <label style={labelStyle}>Onde</label>
          <select value={localSel} onChange={e => setLocalSel(e.target.value)} style={inputStyle}>
            {SAUDE_LOCAIS.map(l => <option key={l} value={l}>{l}</option>)}
            <option value="Outro">Outro</option>
          </select>
          {localSel === 'Outro' && <input value={localOutro} onChange={e => setLocalOutro(e.target.value)} placeholder="onde?" style={{ ...inputStyle, marginTop: 6 }} />}
        </>}

        {tipo === 'remedio' && <>
          <label style={labelStyle}>Remédio</label>
          <input value={nome} onChange={e => setNome(e.target.value)} placeholder="ex.: Vitamina D" style={inputStyle} />
          <label style={labelStyle}>Dose (opcional)</label>
          <input value={dose} onChange={e => setDose(e.target.value)} placeholder="ex.: 1 comprimido" style={inputStyle} />
          <label style={labelStyle}>Por quanto tempo</label>
          <input value={duracao} onChange={e => setDuracao(e.target.value)} placeholder="ex.: 7 dias · uso contínuo" style={inputStyle} />
          <label style={labelStyle}>Início (opcional)</label>
          <input type="date" value={inicio} onChange={e => setInicio(e.target.value)} style={inputStyle} />
          <label style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 12, fontSize: 13, color: '#555', cursor: 'pointer' }}>
            <input type="checkbox" checked={ativo} onChange={e => setAtivo(e.target.checked)} style={{ width: 15, height: 15, accentColor: COR_SAUDE }} />
            tomando atualmente
          </label>
        </>}

        {tipo === 'vacina' && <>
          <label style={labelStyle}>Vacina</label>
          <input value={nome} onChange={e => setNome(e.target.value)} placeholder="ex.: Gripe · HPV · Febre amarela" style={inputStyle} />
          <label style={labelStyle}>Data</label>
          <input type="date" value={data} onChange={e => setData(e.target.value)} style={inputStyle} />
        </>}

        {tipo === 'menstruacao' && <>
          <label style={labelStyle}>Data de início</label>
          <input type="date" value={data} onChange={e => setData(e.target.value)} style={inputStyle} />
          <label style={labelStyle}>Data de fim (opcional)</label>
          <input type="date" value={fim} min={data} onChange={e => setFim(e.target.value)} style={inputStyle} />
        </>}

        <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
          {editing && <button onClick={apagar} style={{ padding: '12px 16px', borderRadius: 11, border: '1px solid #f0c0c0', background: '#fff', color: '#d05050', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Apagar</button>}
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, padding: '12px 0', borderRadius: 11, border: 'none', background: podeSalvar ? '#111' : '#ccc', color: '#fff', fontSize: 14, fontWeight: 700, cursor: podeSalvar ? 'pointer' : 'default' }}>{editing ? 'Salvar' : 'Adicionar'}</button>
        </div>
      </div>
    </div>
  );
}

// ---- Aprendizados (tópicos + notas) ----
const COR_APREND = '#c78a3a';

// Um "caderno" = tópicos + notas. Aprendizados e Estudos guardam o MESMO formato
// de dado e usam a MESMA UI (TopicoView/NotaCard/NotaForm) — muda só o slice do
// store, a cor e o rótulo do voltar. `cadAprend`/`cadEstudos` montam esse par.
// `quando` = campo LIVRE de "quando isso foi", em texto (a Mari pediu flexibilidade:
// num tema é o ano do acontecimento — "1547", "1917–1922", "séc. XVI" —, noutro pode
// ser "aula 3" ou nada). NÃO é um seletor de data de propósito: data de calendário não
// cabe em período histórico. `ordemManual` = a lista sai na ordem do array e ela
// reordena com ↑↓ (sem regra automática). `maxNivel` = o nível MAIS FUNDO que ainda
// recebe filhos: Aprendizados 0 (só a nota de topo aninha); Estudos 1 (anotação →
// tópico → subtópico, e para por aí).
const cadAprend = (life) => ({
  dados: life.aprendizados, cor: COR_APREND, voltar: 'Aprendizados', comQuando: false, ordemManual: false, maxNivel: 0,
  salvarNota: life.saveAprendNota, apagarNota: life.deleteAprendNota, apagarTopico: life.deleteAprendTopico,
});
const cadEstudos = (life) => ({
  dados: life.estudoTemas, cor: COR_ESTUDO, voltar: 'Temas', comQuando: true, ordemManual: true, maxNivel: 1,
  salvarNota: life.saveEstudoNota, apagarNota: life.deleteEstudoNota, apagarTopico: life.deleteEstudoTopico,
  moverNota: life.moveEstudoNota,
});

function NotaForm({ topicoId, paiId, editing, onClose, cad }) {
  const life = useLife();
  const c = cad || cadAprend(life);
  const [titulo, setTitulo] = useState(editing?.titulo || '');
  const [texto, setTexto] = useState((editing?.itens || []).join('\n'));
  const pai = editing ? editing.paiId : paiId;
  // "Quando" vale em qualquer nível (a guerra tem ano, o tópico dentro dela também
  // pode ter). Sempre opcional — em branco, o card simplesmente não mostra nada.
  const [quando, setQuando] = useState(editing?.quando || '');
  const podeSalvar = titulo.trim().length > 0;
  const salvar = () => {
    if (!podeSalvar) return;
    // Uma linha = um item, MAS a linha em branco entre parágrafos é preservada
    // (vira um respiro na leitura, sem bolinha) e o recuo do começo da linha
    // também — antes um `.trim()` + `.filter(Boolean)` comia os dois, e o texto
    // salvo saía todo grudado. Só o espaço do FIM da linha e as linhas vazias
    // das PONTAS são descartados.
    const linhas = texto.split('\n').map(l => l.replace(/\s+$/, ''));
    while (linhas.length && !linhas[0].trim()) linhas.shift();
    while (linhas.length && !linhas[linhas.length - 1].trim()) linhas.pop();
    c.salvarNota({ id: editing?.id, topicoId, paiId: pai || undefined, titulo: titulo.trim(), itens: linhas, ...(c.comQuando ? { quando: quando.trim() || undefined } : {}) });
    onClose();
  };
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{editing ? 'Editar' : (c.comQuando ? (pai ? 'Novo tópico' : 'Nova anotação') : 'Nova nota')}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <label style={labelStyle}>Título</label>
        <input value={titulo} onChange={e => setTitulo(e.target.value)} placeholder={c.comQuando ? (pai ? 'ex.: Cerco de Leningrado' : 'ex.: Segunda Guerra') : 'ex.: Receita clássica'} style={inputStyle} />
        {c.comQuando && (
          <>
            <label style={labelStyle}>Quando (opcional)</label>
            <input value={quando} onChange={e => setQuando(e.target.value)} placeholder="ex.: 1941–1944 · séc. XVI · anos 1930" style={inputStyle} />
            <p style={{ fontSize: 11, color: '#bbb', margin: '5px 2px 0', lineHeight: 1.5 }}>Escreva do jeito que fizer sentido pro tema — ano, período, século, ou nada.</p>
          </>
        )}
        <label style={labelStyle}>Itens (um por linha)</label>
        <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={8} placeholder={c.comQuando ? 'uma anotação por linha' : 'um aprendizado por linha'} style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5 }} />
        <p style={{ fontSize: 11, color: '#bbb', margin: '5px 2px 0', lineHeight: 1.6 }}>
          <b style={{ color: '#999' }}>*negrito*</b> · <b style={{ color: '#999' }}>_itálico_</b> · <b style={{ color: '#999' }}>~riscado~</b><br />
          Linha em branco vira um espaço entre os parágrafos.
        </p>
        <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
          {editing && <button onClick={() => { c.apagarNota(editing.id); onClose(); }} style={{ padding: '12px 16px', borderRadius: 11, border: '1px solid #f0c0c0', background: '#fff', color: '#d05050', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Apagar</button>}
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, padding: '12px 0', borderRadius: 11, border: 'none', background: podeSalvar ? '#111' : '#ccc', color: '#fff', fontSize: 14, fontWeight: 700, cursor: podeSalvar ? 'pointer' : 'default' }}>{editing ? 'Salvar' : 'Adicionar'}</button>
        </div>
      </div>
    </div>
  );
}

// Formulário de vinho (notas com tipo 'vinho' dentro de grupos grupoVinho).
function WineForm({ topicoId, paiId, editing, onClose }) {
  const life = useLife();
  const [nome, setNome] = useState(editing?.nome || editing?.titulo || '');
  const [pais, setPais] = useState(editing?.pais || '');
  const [regiao, setRegiao] = useState(editing?.regiao || '');
  const [uva, setUva] = useState(editing?.uva || '');
  const [info, setInfo] = useState(editing?.info || '');
  const [data, setData] = useState(editing?.data || '');
  const pai = editing ? editing.paiId : paiId;
  const podeSalvar = nome.trim().length > 0;
  const salvar = () => {
    if (!podeSalvar) return;
    life.saveAprendNota({
      id: editing?.id, topicoId, paiId: pai || undefined, tipo: 'vinho',
      titulo: nome.trim(), nome: nome.trim(),
      pais: pais.trim() || undefined, regiao: regiao.trim() || undefined,
      uva: uva.trim() || undefined, info: info.trim() || undefined, data: data.trim() || undefined,
      itens: [],
    });
    onClose();
  };
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{editing ? 'Editar' : 'Novo'} vinho</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <label style={labelStyle}>Nome</label>
        <input value={nome} onChange={e => setNome(e.target.value)} placeholder="ex.: El Enemigo" style={inputStyle} />
        <div style={{ display: 'flex', gap: 10 }}>
          <div style={{ flex: 1 }}><label style={labelStyle}>País</label><input value={pais} onChange={e => setPais(e.target.value)} placeholder="ex.: Argentina" style={inputStyle} /></div>
          <div style={{ flex: 1 }}><label style={labelStyle}>Região (opcional)</label><input value={regiao} onChange={e => setRegiao(e.target.value)} placeholder="ex.: Mendoza" style={inputStyle} /></div>
        </div>
        <label style={labelStyle}>Uva</label>
        <input value={uva} onChange={e => setUva(e.target.value)} placeholder="ex.: Chardonnay" style={inputStyle} />
        <label style={labelStyle}>Informações</label>
        <textarea value={info} onChange={e => setInfo(e.target.value)} rows={4} placeholder="como é o vinho, com o que combina, se recompraria…" style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5 }} />
        <label style={labelStyle}>Quando provou (opcional)</label>
        <input value={data} onChange={e => setData(e.target.value)} placeholder="ex.: dez/24" style={inputStyle} />
        <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
          {editing && <button onClick={() => { life.deleteAprendNota(editing.id); onClose(); }} style={{ padding: '12px 16px', borderRadius: 11, border: '1px solid #f0c0c0', background: '#fff', color: '#d05050', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Apagar</button>}
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, padding: '12px 0', borderRadius: 11, border: 'none', background: podeSalvar ? '#111' : '#ccc', color: '#fff', fontSize: 14, fontWeight: 700, cursor: podeSalvar ? 'pointer' : 'default' }}>{editing ? 'Salvar' : 'Adicionar'}</button>
        </div>
      </div>
    </div>
  );
}

const apLink = { background: 'none', border: 'none', color: COR_APREND, fontSize: 12, fontWeight: 700, cursor: 'pointer', padding: 0 };

// ---- As "setinhas" que fecham e abrem blocos (dias, subtópicos, cidades) ----
// Quem está fechado mora no APARELHO, não no documento dela: é preferência de
// visualização, não dado da viagem — não tem por que viajar pra nuvem nem entrar
// no backup. Sobrevive a sair da tela e a recarregar, que é o que importa.
// Uma peça só pros três usos; eram três cópias iguais, e cópia é como o bug dos
// campos de dinheiro entrou.
function useFechados(chave) {
  const [fechados, setFechados] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem(chave) || '[]')); } catch { return new Set(); }
  });
  const guardar = (s) => {
    const novo = new Set(s);
    setFechados(novo);
    try { localStorage.setItem(chave, JSON.stringify([...novo])); } catch { /* é só visualização */ }
  };
  const alternar = (id) => { const s = new Set(fechados); s.has(id) ? s.delete(id) : s.add(id); guardar(s); };
  return { fechados, alternar, guardar };
}

// Cabeçalho clicável de um bloco sanfonado: ▼ + título + um resumo à direita.
// `acoes` são os botõezinhos opcionais (✎ ×) que só os subtópicos criados por ela têm.
function CabecalhoSanfona({ fechado, onToggle, titulo, resumo, cor, acoes }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
      <div onClick={onToggle} title={fechado ? 'abrir' : 'fechar'} style={{ display: 'flex', alignItems: 'center', gap: 7, flex: 1, cursor: 'pointer', padding: '5px 0', userSelect: 'none' }}>
        <span style={{ fontSize: 11, color: cor, flexShrink: 0, transform: fechado ? 'rotate(-90deg)' : 'none', transition: 'transform 0.15s' }}>▼</span>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#111' }}>{titulo}</span>
        {resumo && <span style={{ fontSize: 11.5, color: '#aaa' }}>{resumo}</span>}
      </div>
      {acoes}
    </div>
  );
}

// Espelho ao vivo do checklist de um PLANO, pra usar dentro da viagem
// ("Coisas para fazer" vinculada a um plano). Mesmo dado da aba Planos: marcar,
// adicionar e apagar aqui reflete lá na hora. Irmão do `ComprasMirror`.
function PlanoMirror({ planoId, cor }) {
  const life = useLife();
  const [novo, setNovo] = useState('');
  const itens = (life.planos.itens || []).filter(i => i.planoId === planoId)
    .sort((a, b) => (a.feito === b.feito ? 0 : a.feito ? 1 : -1));
  const add = () => { const t = novo.trim(); if (!t) return; life.addPlanoCheck(planoId, t); setNovo(''); };
  return (
    <div>
      {itens.length === 0 && <p style={{ fontSize: 13, color: '#bbb', fontStyle: 'italic', margin: '2px 0 8px' }}>Checklist vazio.</p>}
      {itens.map(it => (
        <div key={it.id} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '6px 0', borderBottom: '1px solid #f4f4f4' }}>
          <span onClick={() => life.togglePlanoCheck(it.id)} style={{ fontSize: 18, color: it.feito ? '#54c08a' : '#ccc', cursor: 'pointer', flexShrink: 0 }}>{it.feito ? '☑' : '☐'}</span>
          <span style={{ flex: 1, fontSize: 14, color: '#222', textDecoration: it.feito ? 'line-through' : 'none', opacity: it.feito ? 0.5 : 1 }}>{it.texto}</span>
          <span onClick={() => life.deletePlanoCheck(it.id)} title="apagar" style={{ color: '#ccc', cursor: 'pointer', fontSize: 16, flexShrink: 0 }}>×</span>
        </div>
      ))}
      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        <input value={novo} onChange={e => setNovo(e.target.value)} onKeyDown={e => e.key === 'Enter' && add()} placeholder="adicionar item…" style={{ ...inputStyle, flex: 1 }} />
        <button onClick={add} style={{ padding: '0 16px', borderRadius: 10, border: 'none', background: '#111', color: '#fff', fontSize: 18, cursor: 'pointer', flexShrink: 0 }}>+</button>
      </div>
      <p style={{ fontSize: 11, color: '#bbb', marginTop: 8 }}>↔ é o mesmo checklist que está em <b style={{ color: cor }}>Life › Planos</b> — marcar aqui marca lá</p>
    </div>
  );
}

// Espelho ao vivo de uma lista de Compras dentro de uma nota (tipo 'compras').
// É o MESMO dado da aba Compras: marcar/adicionar/apagar aqui reflete lá.
function ComprasMirror({ listaId, grupo }) {
  const life = useLife();
  const [novo, setNovo] = useState('');
  const itens = (life.compras.itens || []).filter(i => i.listaId === listaId && (!grupo || i.grupo === grupo))
    .sort((a, b) => (a.comprado === b.comprado ? 0 : a.comprado ? 1 : -1));
  const add = () => { const t = novo.trim(); if (!t) return; life.addComprasItem({ titulo: t, listaId, grupo: grupo || undefined }); setNovo(''); };
  // O rodapé dizia "Maquiagem" fixo no código: nasceu junto com a nota de
  // maquiagem, que era a única que espelhava lista, e ficou mentindo em todas as
  // outras. Agora diz o nome da lista de verdade (e o subgrupo, quando há um).
  const nomeLista = [...LISTAS_FIXAS, ...(life.compras.listas || [])].find(l => l.id === listaId)?.nome;
  return (
    <div>
      {itens.length === 0 && <p style={{ fontSize: 13, color: '#bbb', fontStyle: 'italic', margin: '2px 0 8px' }}>Lista vazia.</p>}
      {itens.map(it => (
        <div key={it.id} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '6px 0', borderBottom: '1px solid #f4f4f4' }}>
          <span onClick={() => life.toggleComprado(it.id)} style={{ fontSize: 18, color: it.comprado ? '#54c08a' : '#ccc', cursor: 'pointer' }}>{it.comprado ? '☑' : '☐'}</span>
          <span style={{ flex: 1, fontSize: 14, color: '#222', textDecoration: it.comprado ? 'line-through' : 'none', opacity: it.comprado ? 0.5 : 1 }}>{it.titulo}</span>
          <span onClick={() => life.deleteComprasItem(it.id)} style={{ color: '#ccc', cursor: 'pointer', fontSize: 16 }}>×</span>
        </div>
      ))}
      <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
        <input value={novo} onChange={e => setNovo(e.target.value)} onKeyDown={e => e.key === 'Enter' && add()} placeholder="adicionar item" style={inputStyle} />
        <button onClick={add} style={{ border: 'none', borderRadius: 10, background: '#111', color: '#fff', cursor: 'pointer', padding: '0 16px', fontSize: 18 }}>+</button>
      </div>
      <p style={{ fontSize: 11, color: '#bbb', marginTop: 8 }}>
        {nomeLista
          ? <>↔ sincroniza com a lista <b style={{ color: COR_APREND }}>{nomeLista}</b>{grupo ? <> · <b style={{ color: COR_APREND }}>{grupo}</b></> : null} em Compras</>
          : <>↔ esta lista não existe mais em Compras</>}
      </p>
    </div>
  );
}

// Formatação simples dentro do item de uma nota: *negrito*, _itálico_ e ~riscado~
// — UMA marca de cada lado (preferência da Mari). A forma dobrada (**, __, ~~)
// continua valendo em silêncio, pra não quebrar o que ela já escreveu; por isso a
// alternância testa o par duplo ANTES do simples.
// Parser próprio (nada de lib nem de innerHTML — o texto é dela, mas injetar HTML
// aqui abriria a porta pra qualquer coisa colada de fora): varre a linha, corta no
// primeiro par de marcas e recursa no que está dentro, então *negrito com _itálico_*
// funciona. Marca sem par não fecha nada e fica literal ("5 * 2" segue texto).
const MARCA_RE = /(\*\*|__|~~|\*|_|~)(.+?)\1/;
function formatarInline(txt) {
  const out = [];
  let resto = String(txt == null ? '' : txt);
  let i = 0;
  while (resto) {
    const m = resto.match(MARCA_RE);
    if (!m) { out.push(resto); break; }
    if (m.index > 0) out.push(resto.slice(0, m.index));
    const dentro = formatarInline(m[2]);
    const k = 'f' + (i++);
    // olha só o CARACTERE da marca (`*`, `_` ou `~`), então tanto faz uma ou duas
    const marca = m[1][0];
    if (marca === '*') out.push(<strong key={k}>{dentro}</strong>);
    else if (marca === '_') out.push(<em key={k}>{dentro}</em>);
    else out.push(<s key={k} style={{ color: '#999' }}>{dentro}</s>);
    resto = resto.slice(m.index + m[0].length);
  }
  return out;
}

// Card de nota; renderiza recursivamente as sub-notas (1 nível = grupo → itens).
// Notas tipo 'vinho' têm layout próprio (país/região/uva/data + informações).
function NotaCard({ nota, filhos, aberta, toggle, onEdit, onAddSub, nivel, cor = COR_APREND, maxNivel = 0, ordenando, onMove, primeiro, ultimo }) {
  const open = !!aberta[nota.id];
  const subs = filhos(nota.id);
  const isVinho = nota.tipo === 'vinho';
  const isCompras = nota.tipo === 'compras';
  const meta = isVinho ? [nota.regiao, nota.uva, nota.data].filter(Boolean).join('  ·  ') : '';
  return (
    <div style={{ background: '#fff', border: '1px solid ' + (nivel ? '#f0f0f0' : '#eee'), borderRadius: 10, marginBottom: 8, overflow: 'hidden' }}>
      <div onClick={() => toggle(nota.id)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: nivel ? '10px 12px' : '12px 14px', cursor: 'pointer' }}>
        {nota.quando && <span style={{ fontSize: 11.5, fontWeight: 700, color: cor, flexShrink: 0 }}>{nota.quando}</span>}
        <span style={{ flex: 1, fontFamily: "'Playfair Display', serif", fontSize: nivel ? 14 : 15, fontWeight: 700, color: '#222' }}>{nota.titulo}{nota.temas ? <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: 12, fontWeight: 700, color: cor }}>{'  ·  ' + nota.temas}</span> : null}</span>
        {isVinho && nota.pais && <span style={{ fontSize: 10, fontWeight: 700, color: cor, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{nota.pais}</span>}
        {!isVinho && subs.length > 0 && <span style={{ fontSize: 11, color: cor, fontWeight: 700, background: cor + '18', borderRadius: 10, padding: '1px 7px' }}>{subs.length}</span>}
        {ordenando && (
          <span style={{ display: 'flex', gap: 4, flexShrink: 0 }} onClick={e => e.stopPropagation()}>
            <button onClick={() => onMove(nota.id, -1)} disabled={primeiro} title="subir" style={{ border: '1px solid #e2e2e2', borderRadius: 7, background: '#fff', color: primeiro ? '#ddd' : '#777', cursor: primeiro ? 'default' : 'pointer', width: 26, height: 26, fontSize: 13, padding: 0 }}>↑</button>
            <button onClick={() => onMove(nota.id, 1)} disabled={ultimo} title="descer" style={{ border: '1px solid #e2e2e2', borderRadius: 7, background: '#fff', color: ultimo ? '#ddd' : '#777', cursor: ultimo ? 'default' : 'pointer', width: 26, height: 26, fontSize: 13, padding: 0 }}>↓</button>
          </span>
        )}
        {/* o ▸ FICA mesmo ordenando: é abrindo a anotação que se chega nas setas
            dos tópicos de dentro — sem ele, parecia que só a lista de fora ordenava */}
        <span style={{ color: '#bbb', fontSize: 13, flexShrink: 0 }}>{open ? '▾' : '▸'}</span>
      </div>
      {open && (
        <div style={{ padding: nivel ? '0 12px 12px' : '0 14px 14px' }}>
          {isCompras ? (
            <ComprasMirror listaId={nota.listaId} grupo={nota.grupo} />
          ) : isVinho ? (
            <>
              {meta && <div style={{ fontSize: 12, color: '#999', marginBottom: nota.info ? 6 : 0 }}>{meta}</div>}
              {nota.info && <p style={{ fontFamily: "'Lora', serif", fontSize: 14, lineHeight: 1.65, color: '#333', margin: 0 }}>{nota.info}</p>}
            </>
          ) : (
            <>
              {nota.itens.length > 0 && (
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {/* linha em branco = respiro entre parágrafos: mantém o espaço e NÃO ganha
                      bolinha. `pre-wrap` preserva o recuo/os espaços que ela digitou. */}
                  {nota.itens.map((it, i) => it.trim()
                    ? <li key={i} style={{ fontFamily: "'Lora', serif", fontSize: 14, lineHeight: 1.65, color: '#333', marginBottom: 4, whiteSpace: 'pre-wrap' }}>{formatarInline(it)}</li>
                    : <li key={i} aria-hidden="true" style={{ listStyle: 'none', height: 9 }} />)}
                </ul>
              )}
              {subs.length > 0 && (
                <div style={{ marginTop: nota.itens.length ? 12 : 0 }}>
                  {subs.map((s, i) => <NotaCard key={s.id} nota={s} filhos={filhos} aberta={aberta} toggle={toggle} onEdit={onEdit} onAddSub={onAddSub} nivel={nivel + 1} cor={cor} maxNivel={maxNivel}
                    ordenando={ordenando} onMove={onMove} primeiro={i === 0} ultimo={i === subs.length - 1} />)}
                </div>
              )}
            </>
          )}
          {!isCompras && (
            <div style={{ display: 'flex', gap: 16, marginTop: 10 }}>
              <button onClick={() => onEdit(nota)} style={apLink}>editar</button>
              {nivel <= maxNivel && <button onClick={() => onAddSub(nota)} style={apLink}>{nota.grupoVinho ? '+ adicionar vinho' : (nivel === 0 ? '+ adicionar dentro' : '+ subtópico')}</button>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// `cad` (caderno) diz de qual slice vêm as notas — Aprendizados por padrão,
// Estudos quando aberto pelo hub de Estudos.
function TopicoView({ topico, onBack, cad }) {
  const life = useLife();
  const c = cad || cadAprend(life);
  const [notaForm, setNotaForm] = useState(null);
  const [wineForm, setWineForm] = useState(null);
  const [aberta, setAberta] = useState({});
  const [ordenando, setOrdenando] = useState(false);
  const todas = c.dados.notas.filter(n => n.topicoId === topico.id);
  // Ordem MANUAL (Estudos): sai na ordem do array, do jeito que ela arrumou com ↑↓.
  // Sem ordem manual (Aprendizados): segue como era, mais novas primeiro por criadoEm
  // — as antigas/sem data ficam na ordem original abaixo.
  const topo = c.ordemManual
    ? todas.filter(n => !n.paiId)
    : todas.filter(n => !n.paiId).sort((a, b) => (b.criadoEm || 0) - (a.criadoEm || 0));
  const filhos = (id) => todas.filter(n => n.paiId === id);
  const toggle = (id) => setAberta(a => ({ ...a, [id]: !a[id] }));
  return (
    <div style={{ padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 18, padding: 0 }}>&larr; {c.voltar}</button>
      <div style={{ width: 36, height: 4, background: c.cor, borderRadius: 4, marginBottom: 12 }} />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
        <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: '#111', margin: 0 }}>{topico.nome}</h2>
        {c.ordemManual && todas.length > 1 && (
          <button onClick={() => setOrdenando(v => !v)} title="mudar a ordem das anotações" style={{ flexShrink: 0, border: '1px solid ' + (ordenando ? c.cor : '#e2e2e2'), borderRadius: 20, background: ordenando ? c.cor + '15' : '#fff', color: ordenando ? c.cor : '#999', cursor: 'pointer', padding: '6px 12px', fontSize: 12, fontWeight: 700 }}>{ordenando ? 'pronto' : '⇅ ordenar'}</button>
        )}
      </div>

      {topo.length === 0 && <p style={{ color: '#bbb', fontSize: 13, fontStyle: 'italic', padding: '20px 0' }}>{c.comQuando ? 'Sem anotações ainda.' : 'Sem notas ainda.'}</p>}
      {ordenando && <p style={{ fontSize: 12, color: c.cor, margin: '0 0 10px', lineHeight: 1.5 }}>Use ↑ ↓ pra arrumar a ordem. Pra mexer nos <b>tópicos de dentro</b>, toque no ▸ e abra a anotação — cada nível ordena entre os seus.</p>}
      {topo.map((nota, i) => (
        <NotaCard key={nota.id} nota={nota} filhos={filhos} aberta={aberta} toggle={toggle} cor={c.cor} maxNivel={c.maxNivel || 0}
          ordenando={ordenando} onMove={c.moverNota} primeiro={i === 0} ultimo={i === topo.length - 1}
          onEdit={(nt) => nt.tipo === 'vinho' ? setWineForm({ editing: nt }) : setNotaForm({ editing: nt })}
          onAddSub={(parent) => parent.grupoVinho ? setWineForm({ paiId: parent.id }) : setNotaForm({ paiId: parent.id })} nivel={0} />
      ))}
      <button onClick={() => setNotaForm({})} style={{ width: '100%', marginTop: 8, padding: '11px 0', borderRadius: 11, border: '1px dashed #bbb', background: '#fff', color: '#555', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>{c.comQuando ? '+ anotação' : '+ nota'}</button>

      <button onClick={() => { if (window.confirm(`Apagar o tópico "${topico.nome}" e todas as suas notas?`)) { c.apagarTopico(topico.id); onBack(); } }} style={{ display: 'block', margin: '20px auto 0', background: 'none', border: 'none', color: '#ccc', fontSize: 12, cursor: 'pointer' }}>apagar tópico</button>

      {notaForm && <NotaForm topicoId={topico.id} paiId={notaForm.paiId} editing={notaForm.editing} cad={c} onClose={() => setNotaForm(null)} />}
      {wineForm && <WineForm topicoId={topico.id} paiId={wineForm.paiId} editing={wineForm.editing} onClose={() => setWineForm(null)} />}
    </div>
  );
}

function AprendizadosSection({ onBack }) {
  const life = useLife();
  const [topicoSel, setTopicoSel] = useState(null);
  const [novo, setNovo] = useState('');
  const [adicionando, setAdicionando] = useState(false);
  const [gerenciar, setGerenciar] = useState(false);
  const topicos = life.aprendizados.topicos;
  const topico = topicos.find(t => t.id === topicoSel);
  if (topico) return <TopicoView topico={topico} onBack={() => setTopicoSel(null)} />;
  const addTopico = () => { const nome = novo.trim(); if (!nome) return; const id = life.addAprendTopico(nome); setNovo(''); setAdicionando(false); setTopicoSel(id); };
  const countNotas = (id) => life.aprendizados.notas.filter(n => n.topicoId === id && !n.paiId).length;
  return (
    <div style={{ padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 18, padding: 0 }}>&larr; Life</button>
      <div style={{ width: 36, height: 4, background: COR_APREND, borderRadius: 4, marginBottom: 12 }} />
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: '#111', margin: '0 0 4px' }}>Aprendizados</h2>
          <p style={{ fontSize: 12.5, color: '#999', margin: '0 0 18px' }}>o que você aprendeu, por assunto</p>
        </div>
        {topicos.length > 0 && <button onClick={() => setGerenciar(true)} title="reordenar / gerenciar tópicos" style={{ flexShrink: 0, border: '1px solid #e2e2e2', borderRadius: 20, background: '#fff', color: '#999', cursor: 'pointer', padding: '7px 11px', fontSize: 14 }}>⚙</button>}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        {life.aprendizados.topicos.map(t => {
          const n = countNotas(t.id);
          return (
            <button key={t.id} onClick={() => setTopicoSel(t.id)} style={{ background: COR_APREND + '12', border: '1px solid ' + COR_APREND + '33', borderRadius: 16, padding: '18px 16px', cursor: 'pointer', textAlign: 'left' }}>
              <div style={{ width: 24, height: 4, background: COR_APREND, borderRadius: 4, marginBottom: 12 }} />
              <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 15, color: '#222', fontWeight: 700, lineHeight: 1.2 }}>{t.nome}</div>
              <div style={{ fontSize: 11.5, color: '#999', marginTop: 3 }}>{n} {n === 1 ? 'nota' : 'notas'}</div>
            </button>
          );
        })}
      </div>

      {adicionando ? (
        <div style={{ display: 'flex', gap: 6, marginTop: 12 }}>
          <input value={novo} autoFocus onChange={e => setNovo(e.target.value)} onKeyDown={e => e.key === 'Enter' && addTopico()} placeholder="novo tópico (ex.: Vinho)" style={inputStyle} />
          <button onClick={addTopico} style={{ border: 'none', borderRadius: 10, background: '#111', color: '#fff', cursor: 'pointer', padding: '0 16px', fontSize: 18 }}>+</button>
        </div>
      ) : (
        <button onClick={() => setAdicionando(true)} style={{ width: '100%', marginTop: 12, padding: '11px 0', borderRadius: 11, border: '1px dashed #bbb', background: '#fff', color: '#555', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>+ novo tópico</button>
      )}

      {gerenciar && (
        <div onClick={() => setGerenciar(false)} style={overlay}>
          <div onClick={e => e.stopPropagation()} style={sheet}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>Gerenciar tópicos</h3>
              <button onClick={() => setGerenciar(false)} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
            </div>
            {topicos.map((t, idx) => (
              <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 0', borderBottom: '1px solid #f3f3f3' }}>
                <span style={{ flex: 1, fontSize: 14, color: '#222', fontWeight: 600 }}>{t.nome}</span>
                <button onClick={() => life.moveAprendTopico(t.id, -1)} disabled={idx === 0} style={{ border: '1px solid #e2e2e2', borderRadius: 8, background: '#fff', color: idx === 0 ? '#ddd' : '#777', cursor: idx === 0 ? 'default' : 'pointer', width: 30, height: 30, fontSize: 14 }}>↑</button>
                <button onClick={() => life.moveAprendTopico(t.id, 1)} disabled={idx === topicos.length - 1} style={{ border: '1px solid #e2e2e2', borderRadius: 8, background: '#fff', color: idx === topicos.length - 1 ? '#ddd' : '#777', cursor: idx === topicos.length - 1 ? 'default' : 'pointer', width: 30, height: 30, fontSize: 14 }}>↓</button>
                <button onClick={() => { if (window.confirm(`Apagar o tópico "${t.nome}" e todas as suas notas?`)) life.deleteAprendTopico(t.id); }} style={{ border: '1px solid #f0c0c0', borderRadius: 8, background: '#fff', color: '#d05050', cursor: 'pointer', padding: '0 10px', height: 30, fontSize: 12, fontWeight: 700 }}>Apagar</button>
              </div>
            ))}
            <p style={{ fontSize: 11.5, color: '#aaa', marginTop: 12, lineHeight: 1.5 }}>Use ↑ ↓ para reordenar os tópicos. Apagar remove o tópico e todas as suas notas.</p>
          </div>
        </div>
      )}
    </div>
  );
}

// ---- Viagens (futuras + em curso): card por viagem; alimenta o Modo Viagem ----
const COR_VIAGEM = '#19b3a6';
const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DIAS_LONGOS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const vgHoje = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const fmtDiaMesAno = (s) => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${+d} de ${MESES_LONGOS[+m - 1]} de ${y}`; };
function fmtIntervalo(ini, fim) {
  if (!ini) return 'sem data';
  if (!fim || ini === fim) return fmtDiaMesAno(ini);
  const [yi, mi, di] = ini.split('-'), [yf, mf, df] = fim.split('-');
  if (yi === yf && mi === mf) return `${+di}–${+df} de ${MESES_LONGOS[+mi - 1]} de ${yi}`;
  if (yi === yf) return `${+di} de ${MESES_LONGOS[+mi - 1]} a ${+df} de ${MESES_LONGOS[+mf - 1]} de ${yf}`;
  return `${fmtDiaMesAno(ini)} a ${fmtDiaMesAno(fim)}`;
}
const diasEntre = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
function statusViagem(v) {
  const hoje = vgHoje();
  if (!v.inicio) return { label: 'sem data', cor: '#aaa', ativa: false };
  if (v.fim && hoje > v.fim) return { label: 'terminou', cor: '#bbb', ativa: false };
  if (hoje >= v.inicio && v.fim && hoje <= v.fim) return { label: 'rolando agora', cor: COR_VIAGEM, ativa: true };
  const d = diasEntre(hoje, v.inicio);
  if (d === 0) return { label: 'começa hoje', cor: COR_VIAGEM, ativa: true };
  if (d === 1) return { label: 'é amanhã', cor: COR_VIAGEM, ativa: true };
  return { label: `faltam ${d} dias`, cor: '#888', ativa: false };
}
// Viagem que já acabou (tem fim e ele passou) — vai pro bloco "Passado" no fim da lista.
const viagemTerminou = (v) => !!(v.fim && vgHoje() > v.fim);

function ViagensSection({ onBack, viagemInicial, onConsumeViagem }) {
  const life = useLife();
  const nav = useNav();
  const [selId, setSelId] = useState(viagemInicial || null);
  useEffect(() => {
    if (viagemInicial) { setSelId(viagemInicial); onConsumeViagem && onConsumeViagem(); }
  }, [viagemInicial]); // eslint-disable-line
  const [form, setForm] = useState(null);
  const [verQuero, setVerQuero] = useState(false);
  const [verPlanos, setVerPlanos] = useState(false);
  const trips = (life.viagensFuturas || []).slice().sort((a, b) => (a.inicio || '9999').localeCompare(b.inicio || '9999'));
  const sel = selId ? trips.find(t => t.id === selId) : null;
  if (sel) return <ViagemDetail trip={sel} onBack={() => setSelId(null)} />;
  if (verPlanos) return <PlanosViagemView onBack={() => setVerPlanos(false)} />;
  if (verQuero) return <QueroViajarView onBack={() => setVerQuero(false)} />;
  const totalQuero = (life.viagensQuero || []).reduce((s, g) => s + (g.itens || []).length, 0);
  const totalFeitas = (life.viagens || []).length;
  return (
    <div style={{ padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 18, padding: 0 }}>&larr; Life</button>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <div style={{ flex: 1 }}>
          <div style={{ width: 36, height: 4, background: COR_VIAGEM, borderRadius: 4, marginBottom: 10 }} />
          <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: '#111', margin: 0 }}>Viagens</h2>
          <p style={{ fontSize: 12.5, color: '#999', margin: '4px 0 0' }}>pra onde e quando — o Modo Viagem liga sozinho na época</p>
        </div>
        <button onClick={() => setForm({})} title="nova viagem" style={{ width: 42, height: 42, borderRadius: 12, border: 'none', background: '#111', color: '#fff', fontSize: 24, cursor: 'pointer', lineHeight: 1, flexShrink: 0 }}>+</button>
      </div>

      <button onClick={() => setVerPlanos(true)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', textAlign: 'left', background: COR_VIAGEM + '12', border: '1px solid ' + COR_VIAGEM + '33', borderRadius: 14, padding: '13px 16px', marginBottom: 10, cursor: 'pointer' }}>
        <span><span style={{ fontSize: 15 }}>📝</span> <span style={{ fontFamily: "'Playfair Display', serif", fontSize: 15, fontWeight: 700, color: '#222' }}>Planos próximos</span></span>
        <span style={{ fontSize: 12, color: '#999' }}>{'2026 · 2027 ›'}</span>
      </button>

      <button onClick={() => setVerQuero(true)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', textAlign: 'left', background: COR_VIAGEM + '12', border: '1px solid ' + COR_VIAGEM + '33', borderRadius: 14, padding: '13px 16px', marginBottom: 10, cursor: 'pointer' }}>
        <span><span style={{ fontSize: 15 }}>🗺️</span> <span style={{ fontFamily: "'Playfair Display', serif", fontSize: 15, fontWeight: 700, color: '#222' }}>Viagens que quero fazer</span></span>
        <span style={{ fontSize: 12, color: '#999' }}>{totalQuero ? `${totalQuero} destinos ›` : '›'}</span>
      </button>

      <button onClick={() => nav.goRetro('viagens')} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', textAlign: 'left', background: COR_VIAGEM + '12', border: '1px solid ' + COR_VIAGEM + '33', borderRadius: 14, padding: '13px 16px', marginBottom: 16, cursor: 'pointer' }}>
        <span><span style={{ fontSize: 15 }}>🧳</span> <span style={{ fontFamily: "'Playfair Display', serif", fontSize: 15, fontWeight: 700, color: '#222' }}>Viagens que já fiz</span></span>
        <span style={{ fontSize: 12, color: '#999' }}>{totalFeitas ? `${totalFeitas} viagens ›` : '›'}</span>
      </button>

      {trips.length === 0 ? (
        <p style={{ textAlign: 'center', color: '#bbb', fontSize: 13, padding: '30px 0', fontStyle: 'italic' }}>Nenhuma viagem ainda. Toque no + pra cadastrar uma.</p>
      ) : (() => {
        const renderTrip = (t) => {
          const st = statusViagem(t);
          return (
            <button key={t.id} onClick={() => setSelId(t.id)} style={{ display: 'block', width: '100%', textAlign: 'left', background: '#fff', border: '1px solid ' + (st.ativa ? COR_VIAGEM + '66' : '#eee'), borderRadius: 14, padding: '15px 16px', marginBottom: 10, cursor: 'pointer' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span style={{ flex: 1, fontFamily: "'Playfair Display', serif", fontSize: 19, fontWeight: 700, color: '#111' }}>{t.titulo}</span>
                <span style={{ fontSize: 11, fontWeight: 700, color: st.cor, flexShrink: 0 }}>{st.label}</span>
              </div>
              <div style={{ fontSize: 12.5, color: '#888', marginTop: 4 }}>{[t.cidade, fmtIntervalo(t.inicio, t.fim)].filter(Boolean).join(' · ')}</div>
            </button>
          );
        };
        const atuais = trips.filter(t => !viagemTerminou(t));                                  // futuras/rolando (por início asc)
        const passadas = trips.filter(viagemTerminou).sort((a, b) => (b.fim || '').localeCompare(a.fim || '')); // mais recente primeiro
        return (
          <>
            {atuais.map(renderTrip)}
            {passadas.length > 0 && (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: atuais.length ? 20 : 4, marginBottom: 10, color: '#999', fontSize: 12.5, fontWeight: 700 }}>
                  <span style={{ textTransform: 'uppercase', letterSpacing: '0.5px' }}>Passado</span>
                  <span style={{ flex: 1, height: 1, background: '#eee' }} />
                </div>
                {passadas.map(renderTrip)}
              </>
            )}
          </>
        );
      })()}

      {form && <ViagemForm editing={form.editing} onClose={() => setForm(null)} onDeleted={() => { setForm(null); }} />}
    </div>
  );
}

// Planos próximos — seções editáveis (2026, 2027, ideias…) dentro da aba Viagens.
function PlanosViagemView({ onBack }) {
  const life = useLife();
  const grupos = life.planosViagem || [];
  const [novos, setNovos] = useState({});
  const [editId, setEditId] = useState(null);
  const [editTxt, setEditTxt] = useState('');
  const [novoGrupo, setNovoGrupo] = useState('');
  const [addingGrupo, setAddingGrupo] = useState(false);
  const [gerenciar, setGerenciar] = useState(false);

  const setNovo = (gid, v) => setNovos(n => ({ ...n, [gid]: v }));
  const addItem = (gid) => { const t = (novos[gid] || '').trim(); if (!t) return; life.addPVItem(gid, t); setNovo(gid, ''); };
  const startEdit = (it) => { setEditId(it.id); setEditTxt(it.texto); };
  const commitEdit = (gid) => { const t = editTxt.trim(); if (t) life.savePVItemTexto(gid, editId, t); setEditId(null); setEditTxt(''); };
  const addGrupo = () => { const nome = novoGrupo.trim(); if (!nome) return; life.addPVGrupo(nome); setNovoGrupo(''); setAddingGrupo(false); };

  return (
    <div style={{ padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 16, padding: 0 }}>&larr; Viagens</button>
      <div style={{ width: 36, height: 4, background: COR_VIAGEM, borderRadius: 4, marginBottom: 12 }} />
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 25, color: '#111', margin: '0 0 4px' }}>Planos próximos</h2>
          <p style={{ fontSize: 12.5, color: '#999', margin: '0 0 16px' }}>o que você está planejando — toque pra editar</p>
        </div>
        {grupos.length > 0 && <button onClick={() => setGerenciar(true)} title="renomear / reordenar seções" style={{ flexShrink: 0, border: '1px solid #e2e2e2', borderRadius: 20, background: '#fff', color: '#999', cursor: 'pointer', padding: '7px 11px', fontSize: 14 }}>⚙</button>}
      </div>

      {grupos.map(g => {
        const itens = g.itens || [];
        return (
          <div key={g.id} style={{ marginBottom: 24 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#444', letterSpacing: '0.5px', textTransform: 'uppercase', borderBottom: '2px solid ' + COR_VIAGEM + '33', paddingBottom: 6, marginBottom: 6 }}>{g.nome}</div>
            {itens.map(it => (
              <div key={it.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', borderBottom: '1px solid #f5f5f5' }}>
                <span style={{ color: COR_VIAGEM, flexShrink: 0, fontSize: 13 }}>•</span>
                {editId === it.id ? (
                  <input value={editTxt} autoFocus onChange={e => setEditTxt(e.target.value)} onBlur={() => commitEdit(g.id)} onKeyDown={e => { if (e.key === 'Enter') commitEdit(g.id); if (e.key === 'Escape') { setEditId(null); setEditTxt(''); } }} style={{ ...inputStyle, flex: 1, padding: '6px 9px' }} />
                ) : (
                  <span onClick={() => startEdit(it)} style={{ flex: 1, fontSize: 14, color: '#333', lineHeight: 1.45, cursor: 'text' }}>{it.texto}</span>
                )}
                <button onClick={() => life.deletePVItem(g.id, it.id)} title="apagar" style={{ background: 'none', border: 'none', color: '#ccc', cursor: 'pointer', fontSize: 16, flexShrink: 0 }}>×</button>
              </div>
            ))}
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <input value={novos[g.id] || ''} onChange={e => setNovo(g.id, e.target.value)} onKeyDown={e => e.key === 'Enter' && addItem(g.id)} placeholder="adicionar plano…" style={{ ...inputStyle, flex: 1, padding: '8px 10px' }} />
              <button onClick={() => addItem(g.id)} style={{ padding: '0 15px', borderRadius: 10, border: 'none', background: '#111', color: '#fff', fontSize: 18, cursor: 'pointer', flexShrink: 0 }}>+</button>
            </div>
          </div>
        );
      })}

      {addingGrupo ? (
        <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
          <input value={novoGrupo} autoFocus onChange={e => setNovoGrupo(e.target.value)} onKeyDown={e => e.key === 'Enter' && addGrupo()} placeholder="nova seção (ex.: 2028)" style={inputStyle} />
          <button onClick={addGrupo} style={{ border: 'none', borderRadius: 10, background: '#111', color: '#fff', cursor: 'pointer', padding: '0 16px', fontSize: 18 }}>+</button>
        </div>
      ) : (
        <button onClick={() => setAddingGrupo(true)} style={{ width: '100%', marginTop: 8, padding: '11px 0', borderRadius: 11, border: '1px dashed #bbb', background: '#fff', color: '#555', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>+ nova seção</button>
      )}

      {gerenciar && (
        <div onClick={() => setGerenciar(false)} style={overlay}>
          <div onClick={e => e.stopPropagation()} style={sheet}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>Gerenciar seções</h3>
              <button onClick={() => setGerenciar(false)} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
            </div>
            {grupos.map((g, idx) => (
              <div key={g.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 0', borderBottom: '1px solid #f3f3f3' }}>
                <input value={g.nome} onChange={e => life.renamePVGrupo(g.id, e.target.value)} style={{ ...inputStyle, flex: 1, padding: '8px 10px' }} />
                <button onClick={() => life.movePVGrupo(g.id, -1)} disabled={idx === 0} style={{ border: '1px solid #e2e2e2', borderRadius: 8, background: '#fff', color: idx === 0 ? '#ddd' : '#777', cursor: idx === 0 ? 'default' : 'pointer', width: 30, height: 30, fontSize: 14 }}>↑</button>
                <button onClick={() => life.movePVGrupo(g.id, 1)} disabled={idx === grupos.length - 1} style={{ border: '1px solid #e2e2e2', borderRadius: 8, background: '#fff', color: idx === grupos.length - 1 ? '#ddd' : '#777', cursor: idx === grupos.length - 1 ? 'default' : 'pointer', width: 30, height: 30, fontSize: 14 }}>↓</button>
                <button onClick={() => { if (window.confirm(`Apagar a seção "${g.nome}" e seus planos?`)) life.deletePVGrupo(g.id); }} style={{ border: '1px solid #f0c0c0', borderRadius: 8, background: '#fff', color: '#d05050', cursor: 'pointer', padding: '0 10px', height: 30, fontSize: 12, fontWeight: 700 }}>Apagar</button>
              </div>
            ))}
            <p style={{ fontSize: 11.5, color: '#aaa', marginTop: 12, lineHeight: 1.5 }}>Edite o nome no campo · ↑ ↓ reordena · Apagar remove a seção e seus planos.</p>
          </div>
        </div>
      )}
    </div>
  );
}

// Wishlist "Viagens que quero fazer" — lista por região, dentro da aba Viagens.
function QueroViajarView({ onBack }) {
  const life = useLife();
  const grupos = life.viagensQuero || [];
  const [novos, setNovos] = useState({});       // texto do "+ destino" por grupo
  const [editId, setEditId] = useState(null);   // item em edição inline (renomear)
  const [editTxt, setEditTxt] = useState('');
  const [expandedId, setExpandedId] = useState(null); // destino aberto (notas)
  const [notaInputs, setNotaInputs] = useState({});   // texto da nova nota por destino
  const [editNotaId, setEditNotaId] = useState(null); // nota em edição inline
  const [editNotaTxt, setEditNotaTxt] = useState('');
  const [novoGrupo, setNovoGrupo] = useState('');
  const [addingGrupo, setAddingGrupo] = useState(false);
  const [gerenciar, setGerenciar] = useState(false);

  const setNovo = (gid, v) => setNovos(n => ({ ...n, [gid]: v }));
  const addItem = (gid) => { const t = (novos[gid] || '').trim(); if (!t) return; life.addQueroItem(gid, t); setNovo(gid, ''); };
  const startEdit = (it) => { setEditId(it.id); setEditTxt(it.texto); };
  const commitEdit = (gid) => { const t = editTxt.trim(); if (t && t !== '') life.saveQueroItemTexto(gid, editId, t); setEditId(null); setEditTxt(''); };
  const addGrupo = () => { const nome = novoGrupo.trim(); if (!nome) return; life.addQueroGrupo(nome); setNovoGrupo(''); setAddingGrupo(false); };
  const setNotaInput = (iid, v) => setNotaInputs(n => ({ ...n, [iid]: v }));
  const addNota = (gid, iid) => { const t = (notaInputs[iid] || '').trim(); if (!t) return; life.addQueroNota(gid, iid, t); setNotaInput(iid, ''); };
  const startEditNota = (n) => { setEditNotaId(n.id); setEditNotaTxt(n.texto); };
  const commitNota = (gid, iid) => { const t = editNotaTxt.trim(); if (t) life.saveQueroNotaTexto(gid, iid, editNotaId, t); setEditNotaId(null); setEditNotaTxt(''); };

  const total = grupos.reduce((s, g) => s + (g.itens || []).length, 0);

  return (
    <div style={{ padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 16, padding: 0 }}>&larr; Viagens</button>
      <div style={{ width: 36, height: 4, background: COR_VIAGEM, borderRadius: 4, marginBottom: 12 }} />
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 25, color: '#111', margin: '0 0 4px' }}>Viagens que quero fazer</h2>
          <p style={{ fontSize: 12.5, color: '#999', margin: '0 0 16px' }}>{total} destinos · toque num destino pra anotar · ✎ renomeia</p>
        </div>
        {grupos.length > 0 && <button onClick={() => setGerenciar(true)} title="renomear / reordenar regiões" style={{ flexShrink: 0, border: '1px solid #e2e2e2', borderRadius: 20, background: '#fff', color: '#999', cursor: 'pointer', padding: '7px 11px', fontSize: 14 }}>⚙</button>}
      </div>

      {grupos.map(g => {
        const itens = g.itens || [];
        return (
          <div key={g.id} style={{ marginBottom: 24 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, borderBottom: '2px solid ' + COR_VIAGEM + '33', paddingBottom: 6, marginBottom: 6 }}>
              <span style={{ flex: 1, fontSize: 13, fontWeight: 700, color: '#444', letterSpacing: '0.5px', textTransform: 'uppercase' }}>{g.nome}</span>
              <span style={{ fontSize: 11, color: '#bbb' }}>{itens.length}</span>
            </div>
            {itens.map(it => {
              const notas = it.notas || [];
              const aberto = expandedId === it.id;
              return (
                <div key={it.id} style={{ borderBottom: '1px solid #f5f5f5' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0' }}>
                    <span style={{ color: COR_VIAGEM, flexShrink: 0, fontSize: 13 }}>{aberto ? '▾' : '▸'}</span>
                    {editId === it.id ? (
                      <input value={editTxt} autoFocus onChange={e => setEditTxt(e.target.value)} onBlur={() => commitEdit(g.id)} onKeyDown={e => { if (e.key === 'Enter') commitEdit(g.id); if (e.key === 'Escape') { setEditId(null); setEditTxt(''); } }} style={{ ...inputStyle, flex: 1, padding: '6px 9px' }} />
                    ) : (
                      <span onClick={() => setExpandedId(aberto ? null : it.id)} style={{ flex: 1, fontSize: 14, color: '#333', lineHeight: 1.45, cursor: 'pointer' }}>
                        {it.texto}
                        {notas.length > 0 && <span style={{ marginLeft: 8, fontSize: 11, color: COR_VIAGEM, background: COR_VIAGEM + '15', borderRadius: 6, padding: '1px 7px' }}>{notas.length} nota{notas.length === 1 ? '' : 's'}</span>}
                      </span>
                    )}
                    <button onClick={() => startEdit(it)} title="renomear" style={{ background: 'none', border: 'none', color: '#bbb', cursor: 'pointer', fontSize: 13, flexShrink: 0 }}>✎</button>
                    <button onClick={() => { if (window.confirm(`Apagar "${it.texto}"${notas.length ? ' e suas notas' : ''}?`)) life.deleteQueroItem(g.id, it.id); }} title="apagar" style={{ background: 'none', border: 'none', color: '#ccc', cursor: 'pointer', fontSize: 16, flexShrink: 0 }}>×</button>
                  </div>
                  {aberto && (
                    <div style={{ paddingLeft: 21, paddingBottom: 12 }}>
                      {notas.length === 0 && <div style={{ fontSize: 12, color: '#bbb', fontStyle: 'italic', padding: '2px 0 8px' }}>Sem notas ainda — escreva abaixo.</div>}
                      {notas.map(n => (
                        <div key={n.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '4px 0' }}>
                          <span style={{ color: '#ccc', flexShrink: 0, fontSize: 13, lineHeight: 1.5 }}>–</span>
                          {editNotaId === n.id ? (
                            <textarea value={editNotaTxt} autoFocus rows={2} onChange={e => setEditNotaTxt(e.target.value)} onBlur={() => commitNota(g.id, it.id)} onKeyDown={e => { if (e.key === 'Escape') { setEditNotaId(null); setEditNotaTxt(''); } }} style={{ ...inputStyle, flex: 1, padding: '6px 9px', fontSize: 13, resize: 'vertical', lineHeight: 1.5 }} />
                          ) : (
                            <span onClick={() => startEditNota(n)} title="tocar pra editar" style={{ flex: 1, fontSize: 13, color: '#555', lineHeight: 1.5, whiteSpace: 'pre-wrap', cursor: 'pointer' }}>{n.texto}</span>
                          )}
                          <button onClick={() => life.deleteQueroNota(g.id, it.id, n.id)} title="apagar nota" style={{ background: 'none', border: 'none', color: '#ddd', cursor: 'pointer', fontSize: 14, flexShrink: 0 }}>×</button>
                        </div>
                      ))}
                      <div style={{ display: 'flex', gap: 8, marginTop: 7 }}>
                        <input value={notaInputs[it.id] || ''} onChange={e => setNotaInput(it.id, e.target.value)} onKeyDown={e => e.key === 'Enter' && addNota(g.id, it.id)} placeholder="adicionar nota…" style={{ ...inputStyle, flex: 1, padding: '7px 10px', fontSize: 13 }} />
                        <button onClick={() => addNota(g.id, it.id)} style={{ padding: '0 13px', borderRadius: 10, border: 'none', background: '#111', color: '#fff', fontSize: 16, cursor: 'pointer', flexShrink: 0 }}>+</button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <input value={novos[g.id] || ''} onChange={e => setNovo(g.id, e.target.value)} onKeyDown={e => e.key === 'Enter' && addItem(g.id)} placeholder="adicionar destino…" style={{ ...inputStyle, flex: 1, padding: '8px 10px' }} />
              <button onClick={() => addItem(g.id)} style={{ padding: '0 15px', borderRadius: 10, border: 'none', background: '#111', color: '#fff', fontSize: 18, cursor: 'pointer', flexShrink: 0 }}>+</button>
            </div>
          </div>
        );
      })}

      {addingGrupo ? (
        <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
          <input value={novoGrupo} autoFocus onChange={e => setNovoGrupo(e.target.value)} onKeyDown={e => e.key === 'Enter' && addGrupo()} placeholder="nova região (ex.: Oceania)" style={inputStyle} />
          <button onClick={addGrupo} style={{ border: 'none', borderRadius: 10, background: '#111', color: '#fff', cursor: 'pointer', padding: '0 16px', fontSize: 18 }}>+</button>
        </div>
      ) : (
        <button onClick={() => setAddingGrupo(true)} style={{ width: '100%', marginTop: 8, padding: '11px 0', borderRadius: 11, border: '1px dashed #bbb', background: '#fff', color: '#555', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>+ nova região</button>
      )}

      {gerenciar && (
        <div onClick={() => setGerenciar(false)} style={overlay}>
          <div onClick={e => e.stopPropagation()} style={sheet}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>Gerenciar regiões</h3>
              <button onClick={() => setGerenciar(false)} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
            </div>
            {grupos.map((g, idx) => (
              <div key={g.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 0', borderBottom: '1px solid #f3f3f3' }}>
                <input value={g.nome} onChange={e => life.renameQueroGrupo(g.id, e.target.value)} style={{ ...inputStyle, flex: 1, padding: '8px 10px' }} />
                <button onClick={() => life.moveQueroGrupo(g.id, -1)} disabled={idx === 0} style={{ border: '1px solid #e2e2e2', borderRadius: 8, background: '#fff', color: idx === 0 ? '#ddd' : '#777', cursor: idx === 0 ? 'default' : 'pointer', width: 30, height: 30, fontSize: 14 }}>↑</button>
                <button onClick={() => life.moveQueroGrupo(g.id, 1)} disabled={idx === grupos.length - 1} style={{ border: '1px solid #e2e2e2', borderRadius: 8, background: '#fff', color: idx === grupos.length - 1 ? '#ddd' : '#777', cursor: idx === grupos.length - 1 ? 'default' : 'pointer', width: 30, height: 30, fontSize: 14 }}>↓</button>
                <button onClick={() => { if (window.confirm(`Apagar a região "${g.nome}" e todos os seus destinos?`)) life.deleteQueroGrupo(g.id); }} style={{ border: '1px solid #f0c0c0', borderRadius: 8, background: '#fff', color: '#d05050', cursor: 'pointer', padding: '0 10px', height: 30, fontSize: 12, fontWeight: 700 }}>Apagar</button>
              </div>
            ))}
            <p style={{ fontSize: 11.5, color: '#aaa', marginTop: 12, lineHeight: 1.5 }}>Edite o nome no campo · ↑ ↓ reordena · Apagar remove a região e seus destinos.</p>
          </div>
        </div>
      )}
    </div>
  );
}

// Minutos desde a meia-noite p/ ordenar a programação por horário ("9h30" → 570).
// Usa horaMin quando existe (seed da paralela); senão parseia a string "hora".
function flipHoraMin(m) {
  if (typeof m.horaMin === 'number') return m.horaMin;
  // Aceita os DOIS formatos: "9h30" (digitado, seed da FLIP) e "19:00" (que é o
  // que o campo de hora do formulário grava). Antes só o primeiro entrava, então
  // qualquer viagem cujos horários viessem do seletor ficava SEM ordenação por
  // hora — os itens saíam na ordem em que foram criados.
  const s = (m.hora || '').trim();
  const x = /(\d{1,2})\s*[h:]\s*(\d{2})?/.exec(s);
  return x ? (+x[1]) * 60 + (x[2] ? +x[2] : 0) : 9999;
}

// Endereços úteis da viagem: como ela classifica cada lugar.
// As 5 categorias que a Mari definiu (ago/2026). Os `id` dos quatro antigos foram
// MANTIDOS de propósito — endereços que ela já classificou continuam certos; só os
// rótulos de 'restaurante' mudaram (agora inclui bar) e 'museu' é novo.
const TIPOS_END = [
  { id: 'turistico', label: 'Ponto turístico', emoji: '🗺️' },
  { id: 'museu', label: 'Museu/Teatro', emoji: '🏛️' },
  { id: 'restaurante', label: 'Restaurante/Bar', emoji: '🍽️' },
  { id: 'loja', label: 'Loja', emoji: '🛍️' },
  { id: 'hospedagem', label: 'Hospedagem', emoji: '🏨' },
];
const tipoEnd = (id) => TIPOS_END.find(t => t.id === id) || null;
// Link do Maps: o que ela colou, ou uma busca pelo nome + endereço.
const mapsUrlEnd = (e) => e.maps || ('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([e.nome, e.endereco].filter(Boolean).join(' ')));
// Tópicos livres antigos (sem `local`) moram dentro de Listas, que é onde estavam.
const localSecao = (s) => s.local || 'listas';
// As quatro listas fixas da viagem, na ordem em que aparecem no card "Listas".
const CAMPOS_LISTA = [['levar', 'O que levar'], ['comprar', 'Comprar pra viagem'], ['comprasViagem', 'Comprar na viagem'], ['fazer', 'Coisas para fazer']];

function ViagemDetail({ trip, onBack }) {
  const life = useLife();
  const nav = useNav();
  const [form, setForm] = useState(null);     // editar a viagem
  const [mesaForm, setMesaForm] = useState(null); // {mesa} editar link da mesa
  const [progForm, setProgForm] = useState(null); // null | {} novo | {item} editar item da programação
  const [secaoForm, setSecaoForm] = useState(null); // null | { local } criar tópico livre
  const [orcForm, setOrcForm] = useState(false);  // moeda + câmbio do orçamento
  const [catForm, setCatForm] = useState(null);   // null | {} nova categoria | {cat} editar
  const [novoLevar, setNovoLevar] = useState('');
  const [novoComprar, setNovoComprar] = useState('');
  const [novoComprasV, setNovoComprasV] = useState('');
  const [novoFazer, setNovoFazer] = useState('');
  const [ordProg, setOrdProg] = useState(false);   // modo "⇅ mudar a ordem" da programação
  // Programação em três seções (pedido da Mari, ago/2026): antes eram três blocos
  // empilhados numa rolagem só, e durante a viagem ela ia parar no fim da página
  // pra ver o que tinha ficado pra trás. Agora são três botões no topo.
  const [abaProg, setAbaProg] = useState('dias');  // dias | depois | lojas
  const [notaForm, setNotaForm] = useState(null);  // null | {} nova nota | {nota} editar
  // Capa da viagem = hospedagem/passagens + os cards. `aba` diz qual card está aberto
  // (null = capa; 'sec:<id>' = um card livre criado por ela).
  const [aba, setAba] = useState(null);
  const [endForm, setEndForm] = useState(null);   // null | {} novo | {end} editar
  const [fEndTipo, setFEndTipo] = useState('todos');
  const [fEndFav, setFEndFav] = useState(false);
  const [editItem, setEditItem] = useState(null); // { campo, id } item de lista (levar/comprar) em edição
  const [editItemTxt, setEditItemTxt] = useState('');
  const [novoSecItem, setNovoSecItem] = useState({}); // texto do "adicionar" por seção (chave = id da seção)
  // Filtros da programação (só aparecem quando há programação paralela, ex.: FLIP).
  const [fTipo, setFTipo] = useState('todas'); // todas | principal | paralela
  const [fCasa, setFCasa] = useState('');       // '' = todas as casas
  const [fDia, setFDia] = useState('');         // '' = todos os dias (senão data ISO)
  const [fPeriodo, setFPeriodo] = useState('todos'); // todos | manha | tarde | noite
  const [fFav, setFFav] = useState(false);      // true = só favoritos (★)
  const [fBusca, setFBusca] = useState('');
  const st = statusViagem(trip);
  const salvar = (patch) => life.saveViagemFutura({ ...trip, ...patch });
  useEffect(() => { window.scrollTo(0, 0); }, [aba]);   // abrir/fechar um card volta pro topo
  // ---- Endereços úteis: lugares com endereço, link do Maps, tipo e ★ favorito ----
  const enderecos = trip.enderecos || [];
  const saveEndereco = (e) => salvar({ enderecos: e.id && enderecos.some(x => x.id === e.id)
    ? enderecos.map(x => x.id === e.id ? { ...x, ...e } : x)
    : [...enderecos, { ...e, id: 'end' + Date.now().toString(36) }] });
  const delEndereco = (id) => salvar({ enderecos: enderecos.filter(x => x.id !== id) });
  const toggleEndFav = (id) => salvar({ enderecos: enderecos.map(x => x.id === id ? { ...x, favorito: !x.favorito } : x) });
  const addItem = (campo, texto, limpar) => { const t = texto.trim(); if (!t) return; salvar({ [campo]: [...(trip[campo] || []), { id: 'ck' + Date.now().toString(36), texto: t, feito: false }] }); limpar(''); };
  const toggleItem = (campo, id) => salvar({ [campo]: (trip[campo] || []).map(c => c.id === id ? { ...c, feito: !c.feito } : c) });
  const delItem = (campo, id) => salvar({ [campo]: (trip[campo] || []).filter(c => c.id !== id) });
  // Edição inline de item de checklist — serve tanto as listas fixas (levar/comprar, kind 'lista')
  // quanto os itens dos tópicos livres (kind 'sec', por secId).
  const abrirEditLista = (campo, c) => { setEditItem({ kind: 'lista', campo, id: c.id }); setEditItemTxt(c.texto); };
  const abrirEditSec = (secId, c) => { setEditItem({ kind: 'sec', secId, id: c.id }); setEditItemTxt(c.texto); };
  const cancelEditItem = () => { setEditItem(null); setEditItemTxt(''); };
  const emEdicaoLista = (campo, id) => !!editItem && editItem.kind === 'lista' && editItem.campo === campo && editItem.id === id;
  const emEdicaoSec = (secId, id) => !!editItem && editItem.kind === 'sec' && editItem.secId === secId && editItem.id === id;
  const salvarEditItem = () => {
    if (!editItem) return;
    const t = editItemTxt.trim();
    if (t) {
      if (editItem.kind === 'lista') salvar({ [editItem.campo]: (trip[editItem.campo] || []).map(c => c.id === editItem.id ? { ...c, texto: t } : c) });
      else setSecoes(ss => ss.map(s => s.id === editItem.secId ? { ...s, itens: (s.itens || []).map(c => c.id === editItem.id ? { ...c, texto: t } : c) } : s));
    }
    cancelEditItem();
  };
  // Marca/desmarca um lugar da programação como visitado (☑ do roteiro).
  const toggleVisitado = (id) => salvar({ mesas: (trip.mesas || []).map(m => m.id === id ? { ...m, visitado: !m.visitado } : m) });
  // Ordem MANUAL dentro de um dia (ou do bloco de lojas): troca o item de lugar
  // com o vizinho e carimba `ordem` em TODOS do bloco, pra a posição virar
  // definitiva. Enquanto ninguém mexe, o dia continua ordenado por horário.
  // ---- Notas da viagem: várias, em vez de um texto só ----
  // O campo antigo (`trip.notas`, texto único) NÃO é apagado nem convertido por
  // conta própria: ele aparece como a primeira nota, com o id especial `_texto`.
  // Só quando a Mari EDITAR essa nota é que o texto migra pra lista — decisão
  // dela, não minha. Depois disso o campo antigo fica vazio e some.
  const notasViagem = [
    ...((trip.notas || '').trim() ? [{ id: '_texto', texto: trip.notas }] : []),
    ...(trip.notasLista || []),
  ];
  const salvarNota = (nota) => {
    const lista = trip.notasLista || [];
    if (nota.id === '_texto') {
      // migra o texto antigo pra lista, com o conteúdo que ela acabou de salvar
      salvar({ notas: '', notasLista: [{ id: 'nv' + Date.now().toString(36), texto: nota.texto }, ...lista] });
    } else if (nota.id && lista.some(n => n.id === nota.id)) {
      salvar({ notasLista: lista.map(n => (n.id === nota.id ? { ...n, texto: nota.texto } : n)) });
    } else {
      salvar({ notasLista: [...lista, { id: 'nv' + Date.now().toString(36), texto: nota.texto }] });
    }
  };
  const apagarNota = (id) => {
    if (id === '_texto') salvar({ notas: '' });
    else salvar({ notasLista: (trip.notasLista || []).filter(n => n.id !== id) });
  };

  const moverMesa = (lista, id, dir) => {
    const i = lista.findIndex(m => m.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= lista.length) return;
    const nova = [...lista];
    [nova[i], nova[j]] = [nova[j], nova[i]];
    const pos = {};
    nova.forEach((m, k) => { pos[m.id] = k; });
    salvar({ mesas: (trip.mesas || []).map(m => (m.id in pos ? { ...m, ordem: pos[m.id] } : m)) });
  };
  // Favorita/desfavorita uma sessão (★). Alimenta o filtro "só favoritos".
  const toggleFavorito = (id) => salvar({ mesas: (trip.mesas || []).map(m => m.id === id ? { ...m, favorito: !m.favorito } : m) });
  // ---- Tópicos livres (secoes): cada um é "nota" (texto solto) ou "lista" (checklist) ----
  const setSecoes = (fn) => salvar({ secoes: fn(trip.secoes || []) });
  const delSecao = (id) => setSecoes(ss => ss.filter(s => s.id !== id));
  const renameSecao = (id, titulo) => setSecoes(ss => ss.map(s => s.id === id ? { ...s, titulo } : s));
  const setSecaoTexto = (id, texto) => setSecoes(ss => ss.map(s => s.id === id ? { ...s, texto } : s));
  const secaoAddItem = (id) => { const t = (novoSecItem[id] || '').trim(); if (!t) return; setSecoes(ss => ss.map(s => s.id === id ? { ...s, itens: [...(s.itens || []), { id: 'sk' + Date.now().toString(36), texto: t, feito: false }] } : s)); setNovoSecItem(v => ({ ...v, [id]: '' })); };
  const secaoToggle = (id, itemId) => setSecoes(ss => ss.map(s => s.id === id ? { ...s, itens: (s.itens || []).map(c => c.id === itemId ? { ...c, feito: !c.feito } : c) } : s));
  const secaoDel = (id, itemId) => setSecoes(ss => ss.map(s => s.id === id ? { ...s, itens: (s.itens || []).filter(c => c.id !== itemId) } : s));

  const bloco = (titulo, conteudo) => (
    <div style={{ marginTop: 22 }}>
      <div style={{ fontSize: 11, color: COR_VIAGEM, letterSpacing: '0.4px', textTransform: 'uppercase', fontWeight: 700, marginBottom: 8 }}>{titulo}</div>
      {conteudo}
    </div>
  );
  const anotavel = (txt) => txt
    ? <div style={{ fontSize: 13.5, color: '#333', whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>{txt}</div>
    : <div style={{ fontSize: 13, color: '#bbb', fontStyle: 'italic' }}>vazio — toque em ✎ Editar pra anotar.</div>;

  // ---- Orçamento: as categorias, os limites e a moeda da viagem ficam AQUI. É daqui
  // que sai o "Posso gastar em <cidade>" da Tela Hoje — lá só se lançam os gastos,
  // na moeda do lugar e no dia em que aconteceram.
  const oc = getOrcamentoViagem(trip);
  const fmtOc = (v) => simboloMoeda(oc.moeda) + ' ' + (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const gastoDaCat = (c) => (c.gastos || []).reduce((s, g) => s + (Number(g.valor) || 0), 0);
  const btnPontilhado = { width: '100%', padding: '10px 0', borderRadius: 11, border: '1px dashed ' + COR_VIAGEM + '77', background: '#fff', color: COR_VIAGEM, fontSize: 13, fontWeight: 700, cursor: 'pointer' };
  const blocoOrcamento = () => {
    if (!trip.orcamento && oc.categorias.length === 0) {
      return (
        <div>
          <p style={{ fontSize: 13, color: '#999', lineHeight: 1.55, margin: '0 0 10px' }}>
            Crie as categorias da viagem (hotel, comida, roupas…) com o limite de cada uma e a moeda do lugar.
            Enquanto a viagem estiver rolando, elas viram o “Posso gastar em {trip.cidade || trip.titulo}” da Tela Hoje, onde você lança os gastos.
          </p>
          <button onClick={() => setOrcForm(true)} style={btnPontilhado}>definir orçamento</button>
        </div>
      );
    }
    const limiteTotal = oc.categorias.reduce((s, c) => s + (Number(c.limite) || 0), 0);
    const gastoTotal = oc.categorias.reduce((s, c) => s + gastoDaCat(c), 0);
    return (
      <div>
        <div style={{ fontSize: 12, color: '#999', marginBottom: 10 }}>
          moeda <b style={{ color: '#555' }}>{simboloMoeda(oc.moeda)}</b>
          {oc.cambio > 0 && <> · câmbio R$ {oc.cambio.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} por {simboloMoeda(oc.moeda)} 1</>}
          <b onClick={() => setOrcForm(true)} style={{ color: COR_VIAGEM, cursor: 'pointer', marginLeft: 6 }}>✎</b>
        </div>
        {oc.categorias.map(c => {
          const g = gastoDaCat(c);
          const limite = Number(c.limite) || 0;
          const pct = limite > 0 ? Math.min(100, (g / limite) * 100) : 0;
          const estourou = g > limite && limite > 0;
          return (
            <div key={c.id} onClick={() => setCatForm({ cat: c })} title="tocar pra editar" style={{ background: '#fff', border: '1px solid #eee', borderRadius: 12, padding: '11px 13px', marginBottom: 8, cursor: 'pointer' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                <span style={{ fontSize: 14, fontWeight: 700, color: '#222' }}>{c.nome}</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: '#555', flexShrink: 0 }}>{fmtOc(limite)}</span>
              </div>
              <div style={{ height: 6, background: '#f0f0f0', borderRadius: 4, margin: '7px 0 5px' }}>
                <div style={{ width: pct + '%', height: '100%', background: estourou ? '#c0392b' : COR_VIAGEM, borderRadius: 4 }} />
              </div>
              <div style={{ fontSize: 11.5, color: '#999' }}>gastou {fmtOc(g)} · {estourou ? <b style={{ color: '#c0392b' }}>passou {fmtOc(g - limite)}</b> : <>resta {fmtOc(limite - g)}</>}</div>
            </div>
          );
        })}
        <button onClick={() => setCatForm({})} style={{ ...btnPontilhado, marginTop: 4 }}>+ categoria</button>
        {oc.categorias.length > 0 && (
          <div style={{ fontSize: 12, color: '#999', marginTop: 10, display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <span>total: <b style={{ color: '#555' }}>{fmtOc(limiteTotal)}</b> · gastou {fmtOc(gastoTotal)}</span>
            {oc.cambio > 0 && <span>≈ R$ {(limiteTotal * oc.cambio).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>}
          </div>
        )}
      </div>
    );
  };
  // Uma linha da lista (o ☐ + texto + ✎ + ×). Extraída pra servir tanto a lista
  // solta quanto os subtópicos do "O que levar".
  const linhaLista = (campo, c) => (
    <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', borderBottom: '1px solid #f3f3f3' }}>
      <span onClick={() => toggleItem(campo, c.id)} style={{ fontSize: 18, color: c.feito ? '#54c08a' : '#ccc', cursor: 'pointer', flexShrink: 0 }}>{c.feito ? '☑' : '☐'}</span>
      {emEdicaoLista(campo, c.id) ? (
        <>
          <input autoFocus value={editItemTxt} onChange={e => setEditItemTxt(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') salvarEditItem(); if (e.key === 'Escape') cancelEditItem(); }} style={{ ...inputStyle, flex: 1 }} />
          <button onClick={salvarEditItem} style={{ padding: '0 12px', borderRadius: 9, border: 'none', background: COR_VIAGEM, color: '#fff', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}>ok</button>
        </>
      ) : (
        <>
          <span onClick={() => abrirEditLista(campo, c)} title="tocar pra editar" style={{ flex: 1, fontSize: 14, color: '#333', textDecoration: c.feito ? 'line-through' : 'none', opacity: c.feito ? 0.5 : 1, cursor: 'text' }}>{c.texto}</span>
          <button onClick={() => abrirEditLista(campo, c)} title="editar" style={{ background: 'none', border: 'none', color: '#bbb', cursor: 'pointer', fontSize: 13, flexShrink: 0 }}>✎</button>
          <button onClick={() => delItem(campo, c.id)} title="apagar" style={{ background: 'none', border: 'none', color: '#ccc', cursor: 'pointer', fontSize: 16, flexShrink: 0 }}>×</button>
        </>
      )}
    </div>
  );

  // ---- "O que levar" com SUBTÓPICOS (roupas, utilidades…) ----
  // Ela pediu pra digitar o nome do subtópico UMA vez e depois só ir jogando item
  // dentro — por isso cada subtópico tem o seu próprio campo de adicionar, em vez
  // de um campo geral onde ela teria que escolher o grupo a cada item.
  //
  // Nada foi migrado: o subtópico é um campo NOVO e opcional (`grupoId`) no item,
  // e a lista de subtópicos mora em `trip.levarGrupos`. Item de antes não tem
  // grupo e continua aparecendo em cima, solto. Apagar um subtópico NÃO apaga os
  // itens dele — eles voltam pro solto.
  const levarGrupos = trip.levarGrupos || [];
  const { fechados: gruposFechados, alternar: alternarGrupo } = useFechados('diagonal_levar_fechados_' + trip.id);
  const [novoPorGrupo, setNovoPorGrupo] = useState({});   // texto do campo de cada subtópico
  const addNoGrupo = (grupoId) => {
    const t = (novoPorGrupo[grupoId] || '').trim();
    if (!t) return;
    salvar({ levar: [...(trip.levar || []), { id: 'ck' + Date.now().toString(36), texto: t, feito: false, grupoId }] });
    setNovoPorGrupo(v => ({ ...v, [grupoId]: '' }));
  };
  const addGrupoLevar = () => {
    const nome = window.prompt('Nome do subtópico (ex.: Roupas, Utilidades):');
    if (!nome || !nome.trim()) return;
    salvar({ levarGrupos: [...levarGrupos, { id: 'lg' + Date.now().toString(36), nome: nome.trim() }] });
  };
  const renomearGrupoLevar = (g) => {
    const nome = window.prompt('Renomear subtópico:', g.nome);
    if (!nome || !nome.trim()) return;
    salvar({ levarGrupos: levarGrupos.map(x => x.id === g.id ? { ...x, nome: nome.trim() } : x) });
  };
  const apagarGrupoLevar = (g) => {
    const dentro = (trip.levar || []).filter(i => i.grupoId === g.id).length;
    if (!window.confirm(`Apagar o subtópico "${g.nome}"?` + (dentro ? `\n\n${dentro === 1 ? 'O item dele NÃO é apagado — volta' : `Os ${dentro} itens dele NÃO são apagados — voltam`} pra lista solta.` : ''))) return;
    salvar({
      levarGrupos: levarGrupos.filter(x => x.id !== g.id),
      levar: (trip.levar || []).map(i => i.grupoId === g.id ? { ...i, grupoId: undefined } : i),
    });
  };

  const listaLevar = () => {
    const todos = trip.levar || [];
    const soltos = todos.filter(i => !i.grupoId || !levarGrupos.some(g => g.id === i.grupoId));
    return (
      <div>
        {soltos.map(c => linhaLista('levar', c))}
        {soltos.length > 0 && (
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <input value={novoLevar} onChange={e => setNovoLevar(e.target.value)} onKeyDown={e => e.key === 'Enter' && addItem('levar', novoLevar, setNovoLevar)} placeholder="adicionar item…" style={{ ...inputStyle, flex: 1 }} />
            <button onClick={() => addItem('levar', novoLevar, setNovoLevar)} style={{ padding: '0 16px', borderRadius: 10, border: 'none', background: '#111', color: '#fff', fontSize: 18, cursor: 'pointer', flexShrink: 0 }}>+</button>
          </div>
        )}
        {levarGrupos.map(g => {
          const dentro = todos.filter(i => i.grupoId === g.id);
          const fechado = gruposFechados.has(g.id);
          const feitos = dentro.filter(i => i.feito).length;
          return (
            <div key={g.id} style={{ marginTop: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <div onClick={() => alternarGrupo(g.id)} title={fechado ? 'abrir' : 'fechar'} style={{ display: 'flex', alignItems: 'center', gap: 7, flex: 1, cursor: 'pointer', padding: '4px 0', userSelect: 'none' }}>
                  <span style={{ fontSize: 11, color: COR_VIAGEM, flexShrink: 0, transform: fechado ? 'rotate(-90deg)' : 'none', transition: 'transform 0.15s' }}>▼</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#222' }}>{g.nome}</span>
                  <span style={{ fontSize: 11.5, color: '#aaa' }}>{dentro.length}{feitos > 0 ? ` · ${feitos} ✓` : ''}</span>
                </div>
                <button onClick={() => renomearGrupoLevar(g)} title="renomear" style={{ background: 'none', border: 'none', color: '#bbb', cursor: 'pointer', fontSize: 13, flexShrink: 0 }}>✎</button>
                <button onClick={() => apagarGrupoLevar(g)} title="apagar subtópico" style={{ background: 'none', border: 'none', color: '#ccc', cursor: 'pointer', fontSize: 16, flexShrink: 0 }}>×</button>
              </div>
              {!fechado && <>
                {dentro.map(c => linhaLista('levar', c))}
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <input value={novoPorGrupo[g.id] || ''} onChange={e => setNovoPorGrupo(v => ({ ...v, [g.id]: e.target.value }))} onKeyDown={e => e.key === 'Enter' && addNoGrupo(g.id)} placeholder={`adicionar em ${g.nome.toLowerCase()}…`} style={{ ...inputStyle, flex: 1 }} />
                  <button onClick={() => addNoGrupo(g.id)} style={{ padding: '0 16px', borderRadius: 10, border: 'none', background: '#111', color: '#fff', fontSize: 18, cursor: 'pointer', flexShrink: 0 }}>+</button>
                </div>
              </>}
            </div>
          );
        })}
        {soltos.length === 0 && levarGrupos.length === 0 && (
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <input value={novoLevar} onChange={e => setNovoLevar(e.target.value)} onKeyDown={e => e.key === 'Enter' && addItem('levar', novoLevar, setNovoLevar)} placeholder="adicionar item…" style={{ ...inputStyle, flex: 1 }} />
            <button onClick={() => addItem('levar', novoLevar, setNovoLevar)} style={{ padding: '0 16px', borderRadius: 10, border: 'none', background: '#111', color: '#fff', fontSize: 18, cursor: 'pointer', flexShrink: 0 }}>+</button>
          </div>
        )}
        <button onClick={addGrupoLevar} style={{ marginTop: 14, background: 'none', border: 'none', color: COR_VIAGEM, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', padding: 0 }}>+ criar subtópico</button>
      </div>
    );
  };

  const listaCheck = (campo, novo, setNovo) => {
    const itens = trip[campo] || [];
    return (
      <div>
        {itens.map(c => (
          <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', borderBottom: '1px solid #f3f3f3' }}>
            <span onClick={() => toggleItem(campo, c.id)} style={{ fontSize: 18, color: c.feito ? '#54c08a' : '#ccc', cursor: 'pointer', flexShrink: 0 }}>{c.feito ? '☑' : '☐'}</span>
            {emEdicaoLista(campo, c.id) ? (
              <>
                <input autoFocus value={editItemTxt} onChange={e => setEditItemTxt(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') salvarEditItem(); if (e.key === 'Escape') cancelEditItem(); }} style={{ ...inputStyle, flex: 1 }} />
                <button onClick={salvarEditItem} style={{ padding: '0 12px', borderRadius: 9, border: 'none', background: COR_VIAGEM, color: '#fff', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}>ok</button>
              </>
            ) : (
              <>
                <span onClick={() => abrirEditLista(campo, c)} title="tocar pra editar" style={{ flex: 1, fontSize: 14, color: '#333', textDecoration: c.feito ? 'line-through' : 'none', opacity: c.feito ? 0.5 : 1, cursor: 'text' }}>{c.texto}</span>
                <button onClick={() => abrirEditLista(campo, c)} title="editar" style={{ background: 'none', border: 'none', color: '#bbb', cursor: 'pointer', fontSize: 13, flexShrink: 0 }}>✎</button>
                <button onClick={() => delItem(campo, c.id)} title="apagar" style={{ background: 'none', border: 'none', color: '#ccc', cursor: 'pointer', fontSize: 16, flexShrink: 0 }}>×</button>
              </>
            )}
          </div>
        ))}
        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          <input value={novo} onChange={e => setNovo(e.target.value)} onKeyDown={e => e.key === 'Enter' && addItem(campo, novo, setNovo)} placeholder="adicionar item…" style={{ ...inputStyle, flex: 1 }} />
          <button onClick={() => addItem(campo, novo, setNovo)} style={{ padding: '0 16px', borderRadius: 10, border: 'none', background: '#111', color: '#fff', fontSize: 18, cursor: 'pointer', flexShrink: 0 }}>+</button>
        </div>
      </div>
    );
  };

  // ---- Programação: filtros por tipo (principal/paralela), casa, dia, período e busca ----
  const todasMesas = trip.mesas || [];
  const temParalela = todasMesas.some(m => m.tipo === 'paralela');
  const casasList = [...new Set(todasMesas.map(m => m.casa).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt'));
  // Dias disponíveis (p/ o seletor de dia), com rótulo curto "Qui, 23/07".
  const diasDisp = [...new Set(todasMesas.map(m => m.dia).filter(Boolean))].sort();
  const rotuloDia = (iso) => { const dt = new Date(iso + 'T00:00:00'); return `${DIAS_SEM[dt.getDay()]}, ${iso.split('-')[2]}/${iso.split('-')[1]}`; };
  // Período do dia pelo horário: manhã (<12h), tarde (12h–18h), noite (≥18h).
  const periodoDe = (m) => { const h = flipHoraMin(m); return h < 720 ? 'manha' : h < 1080 ? 'tarde' : 'noite'; };
  const normf = (s) => (s || '').toString().toLowerCase();
  const qBusca = normf(fBusca.trim());
  const mesasFiltradas = todasMesas.filter(m => {
    if (fTipo !== 'todas' && (m.tipo || 'principal') !== fTipo) return false;
    if (fCasa && m.casa !== fCasa) return false;
    if (fDia && m.dia !== fDia) return false;
    if (fPeriodo !== 'todos' && periodoDe(m) !== fPeriodo) return false;
    if (fFav && !m.favorito) return false;
    if (qBusca && !normf(m.titulo).includes(qBusca) && !normf(m.autores).includes(qBusca) && !normf(m.casa).includes(qBusca)) return false;
    return true;
  });
  // ---- O DIA NÃO ESVAZIA MAIS SOZINHO (decisão dela, 13/ago/2026) ----
  // Antes existia um bloco "ficou para depois": item de um dia JÁ PASSADO que ela
  // não tinha marcado DESCIA pra lá sozinho. A ideia era limpar o dia; na prática
  // ela quer o contrário. Motivo dela, que é melhor que o meu: durante a viagem ela
  // remaneja os dias pela temperatura, e um item que muda de lugar sozinho bagunça
  // esse remanejamento. Agora o item FICA na data dele, marcado ou não — quem move
  // é ela, trocando a data. NÃO "consertar" isto de volta.
  // Sobrou um único bloco fora da linha do tempo: "Lojas para passar" (`bucket:'lojas'`),
  // que nunca teve dia, e os "sem data".
  // Ordem de exibição: se ela arrumou o bloco à mão (`ordem`), manda a mão dela;
  // senão, horário e depois a ordem em que o item foi criado.
  const ordenarProg = (arr) => arr.slice().sort((a, b) =>
    ((a.ordem == null ? 9999 : a.ordem) - (b.ordem == null ? 9999 : b.ordem))
    || (flipHoraMin(a) - flipHoraMin(b)) || ((a.n || 0) - (b.n || 0)));
  const hojeProg = vgHoje();
  const lojasProg = ordenarProg(mesasFiltradas.filter(m => m.bucket === 'lojas'));
  // Lugar SEM DATA ainda. Antes isto era um buraco: item sem `bucket` e sem `dia`
  // não caía em bloco nenhum e simplesmente não aparecia na tela — existia no
  // documento e era invisível. Agora tem lugar próprio (a 2ª seção).
  const semDataProg = ordenarProg(mesasFiltradas.filter(m => m.bucket === 'semdata' || (!m.bucket && !m.dia)));
  const noRoteiro = mesasFiltradas.filter(m => !m.bucket && m.dia);
  const dias = [...new Set(noRoteiro.map(m => m.dia))].sort();
  const totalFav = todasMesas.filter(m => m.favorito).length;

  // ---- Dias que ela fechou (a setinha ao lado da data) ----
  // Guardado no APARELHO, não no documento dela: é preferência de visualização
  // desta tela, não dado da viagem — não tem por que viajar pra nuvem nem aparecer
  // no backup. Sobrevive a sair da tela e a recarregar, que é o que importa.
  // Vazio = tudo aberto. Ela abre quantos quiser ao mesmo tempo (não é sanfona).
  const { fechados: diasFechados, alternar: alternarDia, guardar: guardarFechados } = useFechados('diagonal_dias_fechados_' + trip.id);

  // ---- CIDADES na seção "Sem data" ----
  // Viagem com mais de uma cidade (NY · Filadélfia · Chicago): o que ainda não tem
  // dia fica separado por cidade, cada uma com a sua setinha. A cidade é um campo
  // NOVO e opcional no item (`cidadeId`), e a lista mora em `trip.cidades` — nada
  // foi migrado, item de antes simplesmente não tem cidade e aparece solto em cima.
  // Apagar uma cidade NÃO apaga os lugares dela: eles voltam pro solto.
  const cidades = trip.cidades || [];
  const { fechados: cidadesFechadas, alternar: alternarCidade } = useFechados('diagonal_cidades_fechadas_' + trip.id);
  const addCidade = () => {
    const nome = window.prompt('Nome da cidade (ex.: Nova York, Filadélfia, Chicago):');
    if (!nome || !nome.trim()) return;
    salvar({ cidades: [...cidades, { id: 'cd' + Date.now().toString(36), nome: nome.trim() }] });
  };
  const renomearCidade = (c) => {
    const nome = window.prompt('Renomear cidade:', c.nome);
    if (!nome || !nome.trim()) return;
    salvar({ cidades: cidades.map(x => x.id === c.id ? { ...x, nome: nome.trim() } : x) });
  };
  const apagarCidade = (c) => {
    const dentro = (trip.mesas || []).filter(m => m.cidadeId === c.id).length;
    if (!window.confirm(`Apagar a cidade "${c.nome}"?` + (dentro ? `\n\n${dentro === 1 ? 'O lugar dela NÃO é apagado — volta' : `Os ${dentro} lugares dela NÃO são apagados — voltam`} pra lista sem cidade.` : ''))) return;
    salvar({
      cidades: cidades.filter(x => x.id !== c.id),
      mesas: (trip.mesas || []).map(m => m.cidadeId === c.id ? { ...m, cidadeId: undefined } : m),
    });
  };
  // Adição rápida dentro de uma cidade: cria o lugar só com o nome (e a cidade já
  // preenchida). Os detalhes — descrição, horário, preço, mapa — ela põe depois,
  // tocando no cartão. É o mesmo "digita uma vez e vai jogando dentro" do levar.
  const todosFechados = dias.length > 0 && dias.every(d => diasFechados.has(d));

  // O cartão de um item da programação — mesmo desenho nos três blocos (dia,
  // lojas e outras experiências). `diaAtras` põe a data original no canto, pra
  // ela lembrar de quando o item era.
  // `lista` = os itens do bloco em que este cartão está, na ordem exibida. Só é
  // passada quando dá pra reordenar; com o modo "⇅ ordenar" ligado, aparecem as setas.
  const cardProg = (m, lista) => (
    <div key={m.id} style={{ display: 'flex', gap: 10, background: '#fff', border: '1px solid ' + (m.visitado ? '#54c08a55' : '#eee'), borderRadius: 10, padding: '10px 12px', marginBottom: 6 }}>
      <span onClick={(e) => { e.stopPropagation(); toggleVisitado(m.id); }} title={m.visitado ? 'visitado — toque pra desmarcar' : 'marcar como visitado'} style={{ fontSize: 19, color: m.visitado ? '#54c08a' : '#ccc', cursor: 'pointer', flexShrink: 0, lineHeight: 1.15 }}>{m.visitado ? '☑' : '☐'}</span>
      <div onClick={() => setProgForm({ item: m })} style={{ flex: 1, cursor: 'pointer', opacity: m.visitado ? 0.55 : 1 }}>
        {temParalela && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 9, fontWeight: 800, letterSpacing: '0.5px', textTransform: 'uppercase', padding: '2px 7px', borderRadius: 20, ...(m.tipo === 'paralela' ? { background: '#f0ecf7', color: '#8a6fb0' } : { background: COR_VIAGEM, color: '#fff' }) }}>{m.tipo === 'paralela' ? 'paralela' : 'principal'}</span>
            {m.casa && <span style={{ fontSize: 11.5, color: '#888', fontWeight: 600 }}>{m.casa}</span>}
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          {m.hora && <span style={{ fontSize: 12.5, fontWeight: 700, color: COR_VIAGEM, flexShrink: 0 }}>{m.hora}</span>}
          <span style={{ flex: 1, fontSize: 13.5, color: '#222', fontStyle: 'italic', textDecoration: m.visitado ? 'line-through' : 'none' }}>{m.titulo}</span>
          {m.maps && <a href={m.maps} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} title="abrir no Google Maps" style={{ textDecoration: 'none', fontSize: 15, flexShrink: 0 }}>📍</a>}
          {m.link && <a href={m.link} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} title="site oficial" style={{ color: COR_VIAGEM, fontWeight: 700, textDecoration: 'none', fontSize: 15, flexShrink: 0 }}>↗</a>}
        </div>
        {m.autores && <div style={{ fontSize: 12, color: '#999', marginTop: 3 }}>{m.autores}</div>}
        {/* `pre-wrap`: respeita as quebras de linha e a LINHA EM BRANCO entre
            parágrafos. Sem isso o texto era exibido tudo junto, mesmo tendo
            sido salvo com os espaços. */}
        {m.desc && <div style={{ fontSize: 12.5, color: '#666', marginTop: 6, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{m.desc}</div>}
        {(m.abertura || m.preco) && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', marginTop: 7 }}>
            {m.abertura && <span style={{ fontSize: 11.5, color: '#888' }}>🕒 {m.abertura}</span>}
            {m.preco && <span style={{ fontSize: 11.5, color: '#888' }}>💲 {m.preco}</span>}
          </div>
        )}
      </div>
      {ordProg && lista ? (
        <span style={{ display: 'flex', flexDirection: 'column', gap: 3, flexShrink: 0 }} onClick={e => e.stopPropagation()}>
          <button onClick={() => moverMesa(lista, m.id, -1)} disabled={lista[0]?.id === m.id} title="subir" style={{ border: '1px solid #e2e2e2', borderRadius: 7, background: '#fff', color: lista[0]?.id === m.id ? '#ddd' : '#777', cursor: lista[0]?.id === m.id ? 'default' : 'pointer', width: 26, height: 24, fontSize: 12, padding: 0 }}>↑</button>
          <button onClick={() => moverMesa(lista, m.id, 1)} disabled={lista[lista.length - 1]?.id === m.id} title="descer" style={{ border: '1px solid #e2e2e2', borderRadius: 7, background: '#fff', color: lista[lista.length - 1]?.id === m.id ? '#ddd' : '#777', cursor: lista[lista.length - 1]?.id === m.id ? 'default' : 'pointer', width: 26, height: 24, fontSize: 12, padding: 0 }}>↓</button>
        </span>
      ) : (
        <span onClick={(e) => { e.stopPropagation(); toggleFavorito(m.id); }} title={m.favorito ? 'favorito — toque pra remover' : 'favoritar'} style={{ fontSize: 18, color: m.favorito ? '#f0b400' : '#d5d5d5', cursor: 'pointer', flexShrink: 0, lineHeight: 1.15, alignSelf: 'flex-start' }}>{m.favorito ? '★' : '☆'}</span>
      )}
    </div>
  );
  const filtroAtivo = fTipo !== 'todas' || !!fCasa || !!fDia || fPeriodo !== 'todos' || fFav || !!qBusca;

  // ---- Telas internas: a capa mostra hospedagem/passagens + os cards; cada card
  // abre a sua tela. Os formulários (modais) ficam disponíveis em todas elas.
  const modais = (
    <>
      {form && <ViagemForm editing={form.editing} onClose={() => setForm(null)} onDeleted={onBack} />}
      {mesaForm && <MesaLinkForm trip={trip} mesa={mesaForm.mesa} onClose={() => setMesaForm(null)} />}
      {progForm && <ProgItemForm trip={trip} item={progForm.item} cidadeInicial={progForm.cidadeInicial} mostrarTipo={temParalela} casasList={casasList} onSave={salvar} onClose={() => setProgForm(null)} />}
      {secaoForm && <SecaoForm localInicial={secaoForm.local} onSave={(sec) => { setSecoes(ss => [...ss, sec]); if (sec.local === 'card') setAba('sec:' + sec.id); }} onClose={() => setSecaoForm(null)} />}
      {orcForm && <OrcamentoViagemForm trip={trip} oc={oc} onClose={() => setOrcForm(false)} />}
      {catForm && <CategoriaOrcForm trip={trip} cat={catForm.cat} moeda={oc.moeda} onClose={() => setCatForm(null)} />}
      {endForm && <EnderecoForm end={endForm.end} onSave={saveEndereco} onDelete={delEndereco} onClose={() => setEndForm(null)} />}
      {notaForm && <NotaViagemForm nota={notaForm.nota} onSave={salvarNota} onDelete={apagarNota} onClose={() => setNotaForm(null)} />}
    </>
  );
  const btnVoltar = { background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 16, padding: 0 };
  const tela = (titulo, sub, conteudo) => (
    <div style={{ padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={() => setAba(null)} style={btnVoltar}>&larr; {trip.titulo}</button>
      <div style={{ width: 36, height: 4, background: COR_VIAGEM, borderRadius: 4, marginBottom: 10 }} />
      <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: '#111', margin: '0 0 4px' }}>{titulo}</h2>
      {sub && <p style={{ fontSize: 12.5, color: '#999', margin: '0 0 18px' }}>{sub}</p>}
      {conteudo}
      {modais}
    </div>
  );

  // ---- Endereços úteis ----
  const endsFiltrados = enderecos.filter(e => (fEndTipo === 'todos' || e.tipo === fEndTipo) && (!fEndFav || e.favorito));
  const endFavs = enderecos.filter(e => e.favorito).length;
  const chipEnd = (ativo) => ({ padding: '6px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: '1px solid ' + (ativo ? COR_VIAGEM : '#e2e2e2'), background: ativo ? COR_VIAGEM + '1c' : '#fff', color: ativo ? '#1a7a6e' : '#888' });
  const viewEnderecos = () => (
    <div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
        {[['todos', 'Todos'], ...TIPOS_END.map(t => [t.id, t.label])].map(([v, lbl]) => (
          <button key={v} onClick={() => setFEndTipo(v)} style={chipEnd(fEndTipo === v)}>{lbl}</button>
        ))}
      </div>
      {endFavs > 0 && (
        <button onClick={() => setFEndFav(v => !v)} style={{ marginBottom: 12, padding: '7px 12px', borderRadius: 9, border: '1px solid ' + (fEndFav ? '#f0b400' : '#e2e2e2'), background: fEndFav ? '#fff8e6' : '#fff', color: fEndFav ? '#b58100' : '#666', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>{fEndFav ? '★ mostrando favoritos' : `☆ Só favoritos (${endFavs})`}</button>
      )}
      {endsFiltrados.length === 0 ? (
        <p style={{ fontSize: 13, color: '#bbb', fontStyle: 'italic', padding: '10px 0', lineHeight: 1.6 }}>
          {enderecos.length === 0 ? 'Nenhum endereço ainda. Toque em + endereço pra guardar os lugares da viagem — com link do Google Maps, tipo e ★.' : 'Nenhum endereço com esse filtro.'}
        </p>
      ) : endsFiltrados.map(e => {
        const t = tipoEnd(e.tipo);
        return (
          <div key={e.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, background: '#fff', border: '1px solid #eee', borderRadius: 12, padding: '11px 13px', marginBottom: 8 }}>
            <div onClick={() => setEndForm({ end: e })} title="tocar pra editar" style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 7, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 14, fontWeight: 700, color: '#222' }}>{e.nome}</span>
                {t && <span style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '0.4px', textTransform: 'uppercase', padding: '2px 7px', borderRadius: 20, background: COR_VIAGEM + '18', color: '#1a7a6e' }}>{t.emoji} {t.label}</span>}
              </div>
              {e.endereco && <div style={{ fontSize: 12.5, color: '#888', marginTop: 4, lineHeight: 1.45 }}>{e.endereco}</div>}
            </div>
            <a href={mapsUrlEnd(e)} target="_blank" rel="noopener noreferrer" title="abrir no Google Maps" style={{ textDecoration: 'none', fontSize: 17, flexShrink: 0, lineHeight: 1.1 }}>📍</a>
            <span onClick={() => toggleEndFav(e.id)} title={e.favorito ? 'favorito — toque pra remover' : 'favoritar'} style={{ fontSize: 18, color: e.favorito ? '#f0b400' : '#d5d5d5', cursor: 'pointer', flexShrink: 0, lineHeight: 1.1 }}>{e.favorito ? '★' : '☆'}</span>
          </div>
        );
      })}
      <button onClick={() => setEndForm({})} style={{ ...btnPontilhado, marginTop: 6 }}>+ endereço</button>
    </div>
  );

  // ---- Programação (o roteiro por dia; na FLIP, as sessões com filtros) ----
  const viewProgramacao = () => (
    <div>
      {/* As três seções. O número do lado é o que tem dentro — durante a viagem,
          "Ficou para depois" enche sozinho, e ela vê isso sem precisar rolar. */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
        {[['dias', 'Dias', dias.length], ['depois', 'Sem data', semDataProg.length], ['lojas', '🛍️ Lojas', lojasProg.length]].map(([v, lbl, n]) => {
          const on = abaProg === v;
          return (
            <button key={v} onClick={() => setAbaProg(v)} style={{
              flex: 1, padding: '9px 4px', borderRadius: 10, cursor: 'pointer',
              border: '1px solid ' + (on ? COR_VIAGEM : '#e2e2e2'),
              background: on ? COR_VIAGEM : '#fff', color: on ? '#fff' : '#777',
              fontSize: 12.5, fontWeight: 700, fontFamily: 'inherit',
            }}>{lbl}{n > 0 ? <span style={{ opacity: on ? 0.75 : 0.5 }}> {n}</span> : ''}</button>
          );
        })}
      </div>
      {temParalela && (
        <div style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
            {[['todas', 'Todas'], ['principal', 'Principais'], ['paralela', 'Paralelas']].map(([v, lbl]) => (
              <button key={v} onClick={() => setFTipo(v)} style={{ flex: 1, padding: '7px 0', borderRadius: 9, border: '1px solid ' + (fTipo === v ? COR_VIAGEM : '#e2e2e2'), background: fTipo === v ? COR_VIAGEM : '#fff', color: fTipo === v ? '#fff' : '#666', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>{lbl}</button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
            {[['todos', 'Dia todo'], ['manha', 'Manhã'], ['tarde', 'Tarde'], ['noite', 'Noite']].map(([v, lbl]) => (
              <button key={v} onClick={() => setFPeriodo(v)} style={{ flex: 1, padding: '7px 0', borderRadius: 9, border: '1px solid ' + (fPeriodo === v ? COR_VIAGEM : '#e2e2e2'), background: fPeriodo === v ? COR_VIAGEM : '#fff', color: fPeriodo === v ? '#fff' : '#666', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>{lbl}</button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <select value={fDia} onChange={e => setFDia(e.target.value)} style={{ ...inputStyle, width: 128, marginBottom: 0 }}>
              <option value="">Todos os dias</option>
              {diasDisp.map(d => <option key={d} value={d}>{rotuloDia(d)}</option>)}
            </select>
            <select value={fCasa} onChange={e => setFCasa(e.target.value)} style={{ ...inputStyle, flex: 1, marginBottom: 0 }}>
              <option value="">Todas as casas ({casasList.length})</option>
              {casasList.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <input value={fBusca} onChange={e => setFBusca(e.target.value)} placeholder="buscar por título, autor ou casa…" style={{ ...inputStyle, marginTop: 8, marginBottom: 0 }} />
          <button onClick={() => setFFav(v => !v)} style={{ width: '100%', marginTop: 8, padding: '8px 0', borderRadius: 9, border: '1px solid ' + (fFav ? '#f0b400' : '#e2e2e2'), background: fFav ? '#fff8e6' : '#fff', color: fFav ? '#b58100' : '#666', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>{fFav ? '★' : '☆'} Só favoritos{totalFav > 0 ? ` (${totalFav})` : ''}</button>
          <div style={{ fontSize: 11.5, color: '#999', marginTop: 8 }}>
            {mesasFiltradas.length} {mesasFiltradas.length === 1 ? 'sessão' : 'sessões'}{filtroAtivo && <button onClick={() => { setFTipo('todas'); setFCasa(''); setFDia(''); setFPeriodo('todos'); setFFav(false); setFBusca(''); }} style={{ marginLeft: 8, background: 'none', border: 'none', color: COR_VIAGEM, fontWeight: 700, fontSize: 11.5, cursor: 'pointer', padding: 0 }}>limpar filtros</button>}
          </div>
        </div>
      )}
      {!temParalela && totalFav > 0 && (
        <button onClick={() => setFFav(v => !v)} style={{ marginBottom: 12, padding: '7px 12px', borderRadius: 9, border: '1px solid ' + (fFav ? '#f0b400' : '#e2e2e2'), background: fFav ? '#fff8e6' : '#fff', color: fFav ? '#b58100' : '#666', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>{fFav ? '★ mostrando favoritos' : `☆ Só favoritos (${totalFav})`}</button>
      )}
      <button onClick={() => setOrdProg(v => !v)} title="mudar a ordem dos lugares dentro de cada dia" style={{ marginBottom: 12, padding: '7px 12px', borderRadius: 9, border: '1px solid ' + (ordProg ? COR_VIAGEM : '#e2e2e2'), background: ordProg ? COR_VIAGEM + '15' : '#fff', color: ordProg ? '#1a7a6e' : '#666', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
        {ordProg ? 'pronto' : '⇅ mudar a ordem'}
      </button>
      {ordProg && <p style={{ fontSize: 11.5, color: COR_VIAGEM, margin: '0 0 10px', lineHeight: 1.5 }}>Use ↑ ↓ pra arrumar os lugares dentro de cada dia. A ordem que você deixar passa a valer no lugar do horário.</p>}
      {abaProg === 'dias' && <>
      {dias.length > 1 && (
        <div style={{ marginBottom: 4 }}>
          <button onClick={() => guardarFechados(todosFechados ? [] : dias)} style={{ background: 'none', border: 'none', color: COR_VIAGEM, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', padding: 0 }}>
            {todosFechados ? 'abrir todos os dias' : 'fechar todos os dias'}
          </button>
        </div>
      )}
      {/* Um dia pode ter ROTEIROS ALTERNATIVOS (item com `opcao`): aí ele aparece
          repetido, um bloco por opção, como se fossem dois dias — foi o que a Mari
          pediu pro 17/09 (Filadélfia OU outlet). Sem `opcao`, nada muda.
          A setinha fecha/abre o DIA inteiro (todos os blocos dele). */}
      {dias.flatMap(dia => {
        const dt = new Date(dia + 'T00:00:00');
        const wd = DIAS_LONGOS[dt.getDay()];
        const cab = `${wd.charAt(0).toUpperCase() + wd.slice(1)}, ${+dia.split('-')[2]} de ${MESES_LONGOS[+dia.split('-')[1] - 1]}`;
        const doDia = ordenarProg(noRoteiro.filter(m => m.dia === dia));
        const fechado = diasFechados.has(dia);
        const feitos = doDia.filter(m => m.visitado).length;
        const opcoes = [...new Set(doDia.map(m => m.opcao).filter(Boolean))];
        const blocos = opcoes.length
          ? opcoes.map(op => ({ chave: dia + '#' + op, sub: op, ms: doDia.filter(m => m.opcao === op) }))
          : [{ chave: dia, sub: null, ms: doDia }];
        // Cabeçalho do dia (com a setinha) só uma vez, mesmo com roteiros alternativos.
        return [
          <div key={dia + '-cab'} onClick={() => alternarDia(dia)} title={fechado ? 'abrir este dia' : 'fechar este dia'}
            style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer', padding: '5px 0', marginTop: 4, userSelect: 'none' }}>
            <span style={{ fontSize: 11, color: COR_VIAGEM, flexShrink: 0, transform: fechado ? 'rotate(-90deg)' : 'none', transition: 'transform 0.15s' }}>▼</span>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: '#111' }}>{cab}</span>
            <span style={{ fontSize: 11.5, color: '#aaa' }}>
              {doDia.length} {doDia.length === 1 ? 'lugar' : 'lugares'}{feitos > 0 ? ` · ${feitos} ✓` : ''}
            </span>
          </div>,
          ...(fechado ? [] : blocos.map(({ chave, sub, ms }) => (
            <div key={chave} style={{ marginBottom: 14 }}>
              {sub && <div style={{ fontSize: 11.5, fontWeight: 700, color: COR_VIAGEM, textTransform: 'uppercase', letterSpacing: '0.5px', margin: '2px 0 6px' }}>{sub}</div>}
              {ms.map(m => cardProg(m, ms))}
            </div>
          ))),
        ];
      })}
      {dias.length === 0 && <div style={{ fontSize: 13, color: '#bbb', fontStyle: 'italic', marginBottom: 10 }}>{filtroAtivo ? 'nenhuma sessão com esses filtros — toque em “limpar filtros”.' : 'nenhum lugar marcado num dia ainda.'}</div>}
      </>}

      {/* 2ª seção — só o que ainda NÃO tem dia. O grupo "ficou para depois" saiu
          em 13/ago/2026: item de dia passado agora FICA na data dele, marcado ou
          não (ver o comentário lá em cima — é decisão dela, não descuido). */}
      {abaProg === 'depois' && (() => {
        const semCidade = semDataProg.filter(m => !m.cidadeId || !cidades.some(c => c.id === m.cidadeId));
        const vazio = semDataProg.length === 0 && cidades.length === 0;
        return (
          <div>
            {!vazio && (
              <div style={{ fontSize: 11.5, color: '#9aa3b5', marginBottom: 10, lineHeight: 1.5 }}>
                lugares que você quer ir e ainda não encaixou num dia — quando decidir, abra e escolha "Num dia"
              </div>
            )}
            {/* Sem seletor de cidade no cartão: pra guardar um lugar numa cidade ela
                toca nele e usa o campo Cidade do formulário, que já existe. Havia um
                "guardar em:" aqui e ela pediu pra tirar — dois caminhos pra mesma
                coisa é a bagunça que a gente vem desfazendo. */}
            {semCidade.map(m => cardProg(m, semCidade))}
            {cidades.map(c => {
              const dentro = ordenarProg(semDataProg.filter(m => m.cidadeId === c.id));
              const fechada = cidadesFechadas.has(c.id);
              return (
                <div key={c.id} style={{ marginTop: 16 }}>
                  <CabecalhoSanfona
                    fechado={fechada}
                    onToggle={() => alternarCidade(c.id)}
                    titulo={c.nome}
                    resumo={`${dentro.length} ${dentro.length === 1 ? 'lugar' : 'lugares'}`}
                    cor={COR_VIAGEM}
                    acoes={<>
                      <button onClick={() => renomearCidade(c)} title="renomear" style={{ background: 'none', border: 'none', color: '#bbb', cursor: 'pointer', fontSize: 13, flexShrink: 0 }}>✎</button>
                      <button onClick={() => apagarCidade(c)} title="apagar cidade" style={{ background: 'none', border: 'none', color: '#ccc', cursor: 'pointer', fontSize: 16, flexShrink: 0 }}>×</button>
                    </>}
                  />
                  {!fechada && <>
                    {dentro.map(m => cardProg(m, dentro))}
                    {/* Abre o formulário COMPLETO já com a cidade preenchida. Antes aqui
                        havia um campo de texto que criava o lugar só com o nome, e o
                        resultado era uma lista de checkboxes em vez dos cartões com
                        descrição, horário, preço e mapa — que é o que ela quer aqui. */}
                    <button onClick={() => setProgForm({ cidadeInicial: c.id })} style={{ width: '100%', marginTop: 8, padding: '10px 0', borderRadius: 11, border: '1px dashed ' + COR_VIAGEM + '77', background: '#fff', color: COR_VIAGEM, fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
                      + adicionar lugar em {c.nome}
                    </button>
                  </>}
                </div>
              );
            })}
            {vazio && (
              <div style={{ fontSize: 13, color: '#bbb', fontStyle: 'italic', margin: '0 0 12px', lineHeight: 1.6 }}>
                Nada por aqui — tudo que você quer ver já está num dia.
              </div>
            )}
            <button onClick={addCidade} style={{ marginTop: 14, background: 'none', border: 'none', color: COR_VIAGEM, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', padding: 0 }}>+ criar cidade</button>
          </div>
        );
      })()}

      {/* 3ª seção — lojas: lista de passagem, não compromisso. Nunca tem dia. */}
      {abaProg === 'lojas' && <>
        {lojasProg.length > 0 ? <>
          <div style={{ fontSize: 11, color: '#bb9066', marginBottom: 8 }}>sem dia marcado — vá marcando conforme passar</div>
          {lojasProg.map(m => cardProg(m, lojasProg))}
        </> : (
          <div style={{ fontSize: 13, color: '#bbb', fontStyle: 'italic', marginBottom: 10 }}>Nenhuma loja na lista ainda.</div>
        )}
      </>}

      <button onClick={() => setProgForm({})} style={{ marginTop: 8, padding: '9px 14px', borderRadius: 10, border: '1px dashed ' + COR_VIAGEM, background: '#fff', color: COR_VIAGEM, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>+ adicionar à programação</button>
    </div>
  );

  // ---- Um tópico livre (lista com ☑ ou nota solta) ----
  const conteudoSecao = (s) => s.tipo === 'lista' ? (
    <div>
      {(s.itens || []).map(c => (
        <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', borderBottom: '1px solid #f3f3f3' }}>
          <span onClick={() => secaoToggle(s.id, c.id)} style={{ fontSize: 18, color: c.feito ? '#54c08a' : '#ccc', cursor: 'pointer', flexShrink: 0 }}>{c.feito ? '☑' : '☐'}</span>
          {emEdicaoSec(s.id, c.id) ? (
            <>
              <input autoFocus value={editItemTxt} onChange={e => setEditItemTxt(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') salvarEditItem(); if (e.key === 'Escape') cancelEditItem(); }} style={{ ...inputStyle, flex: 1 }} />
              <button onClick={salvarEditItem} style={{ padding: '0 12px', borderRadius: 9, border: 'none', background: COR_VIAGEM, color: '#fff', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}>ok</button>
            </>
          ) : (
            <>
              <span onClick={() => abrirEditSec(s.id, c)} title="tocar pra editar" style={{ flex: 1, fontSize: 14, color: '#333', textDecoration: c.feito ? 'line-through' : 'none', opacity: c.feito ? 0.5 : 1, cursor: 'text' }}>{c.texto}</span>
              <button onClick={() => abrirEditSec(s.id, c)} title="editar" style={{ background: 'none', border: 'none', color: '#bbb', cursor: 'pointer', fontSize: 13, flexShrink: 0 }}>✎</button>
              <button onClick={() => secaoDel(s.id, c.id)} title="apagar" style={{ background: 'none', border: 'none', color: '#ccc', cursor: 'pointer', fontSize: 16, flexShrink: 0 }}>×</button>
            </>
          )}
        </div>
      ))}
      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        <input value={novoSecItem[s.id] || ''} onChange={e => setNovoSecItem(v => ({ ...v, [s.id]: e.target.value }))} onKeyDown={e => e.key === 'Enter' && secaoAddItem(s.id)} placeholder="adicionar item…" style={{ ...inputStyle, flex: 1 }} />
        <button onClick={() => secaoAddItem(s.id)} style={{ padding: '0 16px', borderRadius: 10, border: 'none', background: '#111', color: '#fff', fontSize: 18, cursor: 'pointer', flexShrink: 0 }}>+</button>
      </div>
    </div>
  ) : (
    <textarea value={s.texto || ''} onChange={e => setSecaoTexto(s.id, e.target.value)} rows={4} placeholder="escreva aqui…" style={{ ...inputStyle, resize: 'vertical', width: '100%' }} />
  );
  // Renomear/apagar o tópico — ao apagar um card livre, volta pra capa.
  const acoesSecao = (s, aoApagar) => (
    <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
      <button onClick={() => { const t = window.prompt('Renomear tópico:', s.titulo); if (t && t.trim()) renameSecao(s.id, t.trim()); }} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 12.5, fontWeight: 700, padding: 0 }}>✎ renomear</button>
      <button onClick={() => { if (window.confirm(`Apagar o tópico "${s.titulo}"?`)) { delSecao(s.id); aoApagar && aoApagar(); } }} style={{ background: 'none', border: 'none', color: '#c0392b', cursor: 'pointer', fontSize: 12.5, fontWeight: 700, padding: 0 }}>apagar tópico</button>
    </div>
  );

  // ---- Listas: as quatro fixas, uma embaixo da outra, + os tópicos dela ----
  const secoesListas = (trip.secoes || []).filter(s => localSecao(s) === 'listas');
  const viewListas = () => (
    <div>
      {bloco('O que levar', listaLevar())}
      {bloco('Comprar pra viagem', listaCheck('comprar', novoComprar, setNovoComprar))}
      {bloco('Comprar na viagem', trip.comprasLinkId ? (() => {
        const nome = [...LISTAS_FIXAS, ...(life.compras.listas || [])].find(l => l.id === trip.comprasLinkId)?.nome || 'lista';
        const its = (life.compras.itens || []).filter(i => i.listaId === trip.comprasLinkId);
        const feitos = its.filter(i => i.comprado).length;
        return (
          <div>
            <button onClick={() => nav.goCompras(trip.comprasLinkId)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', textAlign: 'left', gap: 8, background: COR_VIAGEM + '12', border: '1px solid ' + COR_VIAGEM + '33', borderRadius: 12, padding: '13px 15px', cursor: 'pointer' }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: '#222' }}>🔗 {nome}</span>
              <span style={{ fontSize: 12.5, color: '#888', flexShrink: 0 }}>{its.length ? `${feitos}/${its.length} comprados ›` : 'abrir ›'}</span>
            </button>
            <div style={{ marginTop: 8, fontSize: 12 }}><span onClick={() => salvar({ comprasLinkId: undefined })} style={{ color: '#c0392b', cursor: 'pointer', fontWeight: 700 }}>desvincular</span></div>
          </div>
        );
      })() : (
        <div>
          {listaCheck('comprasViagem', novoComprasV, setNovoComprasV)}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, color: '#999' }}>ou vincular a uma lista de Compras:</span>
            <select value="" onChange={e => { if (e.target.value) salvar({ comprasLinkId: e.target.value }); }} style={{ ...inputStyle, width: 'auto', flex: '0 1 auto', padding: '6px 8px', cursor: 'pointer' }}>
              <option value="">escolher…</option>
              {[...LISTAS_FIXAS, ...(life.compras.listas || [])].map(l => <option key={l.id} value={l.id}>{l.nome}</option>)}
            </select>
          </div>
        </div>
      ))}
      {/* "Coisas para fazer" pode virar o espelho de um checklist de Planos — ela já
          tinha um checklist da viagem lá e não quer manter duas listas iguais.
          Mesmo desenho do vínculo de Compras logo acima. Desvincular não apaga
          nada: a lista solta daqui volta a aparecer, intacta. */}
      {bloco('Coisas para fazer', trip.planoLinkId ? (() => {
        const plano = (life.planos.lista || []).find(p => p.id === trip.planoLinkId);
        if (!plano) return (
          <div style={{ fontSize: 13, color: '#c0392b', lineHeight: 1.6 }}>
            O plano vinculado não existe mais.
            <span onClick={() => salvar({ planoLinkId: undefined })} style={{ color: COR_VIAGEM, cursor: 'pointer', fontWeight: 700, marginLeft: 6 }}>desvincular</span>
          </div>
        );
        const its = (life.planos.itens || []).filter(i => i.planoId === plano.id);
        const feitos = its.filter(i => i.feito).length;
        return (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, background: COR_VIAGEM + '12', border: '1px solid ' + COR_VIAGEM + '33', borderRadius: 12, padding: '11px 14px', marginBottom: 10 }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: '#222' }}>🔗 {plano.nome}</span>
              <span style={{ fontSize: 12.5, color: '#888', flexShrink: 0 }}>{its.length ? `${feitos}/${its.length} feitos` : 'vazio'}</span>
            </div>
            <PlanoMirror planoId={plano.id} cor={COR_VIAGEM} />
            <div style={{ marginTop: 10, fontSize: 12 }}><span onClick={() => salvar({ planoLinkId: undefined })} style={{ color: '#c0392b', cursor: 'pointer', fontWeight: 700 }}>desvincular</span></div>
          </div>
        );
      })() : (
        <div>
          {listaCheck('fazer', novoFazer, setNovoFazer)}
          {(life.planos.lista || []).length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, color: '#999' }}>ou vincular a um checklist de Planos:</span>
              <select value="" onChange={e => { if (e.target.value) salvar({ planoLinkId: e.target.value }); }} style={{ ...inputStyle, width: 'auto', flex: '0 1 auto', padding: '6px 8px', cursor: 'pointer' }}>
                <option value="">escolher…</option>
                {(life.planos.lista || []).map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </select>
            </div>
          )}
        </div>
      ))}

      {/* Tópicos livres que ela criou aqui dentro */}
      {secoesListas.map(s => (
        <div key={s.id} style={{ marginTop: 22 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <div style={{ flex: 1, fontSize: 11, color: COR_VIAGEM, letterSpacing: '0.4px', textTransform: 'uppercase', fontWeight: 700 }}>{s.titulo}</div>
            <button onClick={() => { const t = window.prompt('Renomear tópico:', s.titulo); if (t && t.trim()) renameSecao(s.id, t.trim()); }} title="renomear" style={{ background: 'none', border: 'none', color: '#bbb', cursor: 'pointer', fontSize: 13 }}>✎</button>
            <button onClick={() => { if (window.confirm(`Apagar o tópico "${s.titulo}"?`)) delSecao(s.id); }} title="apagar" style={{ background: 'none', border: 'none', color: '#ccc', cursor: 'pointer', fontSize: 16 }}>×</button>
          </div>
          {conteudoSecao(s)}
        </div>
      ))}
      <div style={{ marginTop: 24 }}>
        <button onClick={() => setSecaoForm({ local: 'listas' })} style={{ width: '100%', padding: '11px 0', borderRadius: 11, border: '1px dashed #ccc', background: '#fff', color: '#777', fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}>+ novo tópico aqui</button>
      </div>
    </div>
  );

  if (aba === 'enderecos') return tela('Endereços úteis', `os lugares de ${trip.cidade || trip.titulo}`, viewEnderecos());
  if (aba === 'programacao') return tela('Programação', 'o roteiro por dia', viewProgramacao());
  if (aba === 'orcamento') return tela('Orçamento', 'categorias e limites da viagem', blocoOrcamento());
  if (aba === 'listas') return tela('Listas', 'levar, comprar e fazer', viewListas());
  const secAberta = (aba || '').startsWith('sec:') ? (trip.secoes || []).find(s => s.id === aba.slice(4)) : null;
  if (secAberta) return tela(secAberta.titulo, null, <>{conteudoSecao(secAberta)}{acoesSecao(secAberta, () => setAba(null))}</>);

  // ---- Capa da viagem ----
  const cardsLivres = (trip.secoes || []).filter(s => localSecao(s) === 'card');
  const cardBotao = (emoji, titulo, direita, onClick) => (
    <button key={titulo} onClick={onClick} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', textAlign: 'left', gap: 8, background: COR_VIAGEM + '12', border: '1px solid ' + COR_VIAGEM + '33', borderRadius: 14, padding: '13px 16px', marginBottom: 10, cursor: 'pointer' }}>
      <span><span style={{ fontSize: 15 }}>{emoji}</span> <span style={{ fontFamily: "'Playfair Display', serif", fontSize: 15, fontWeight: 700, color: '#222' }}>{titulo}</span></span>
      <span style={{ fontSize: 12, color: '#999', flexShrink: 0 }}>{direita}</span>
    </button>
  );
  const nEnd = enderecos.length;
  const nProg = todasMesas.length;
  const itensListas = CAMPOS_LISTA.reduce((s, [campo]) => s + (trip[campo] || []).length, 0);
  const feitosListas = CAMPOS_LISTA.reduce((s, [campo]) => s + (trip[campo] || []).filter(i => i.feito).length, 0);

  return (
    <div style={{ padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={onBack} style={btnVoltar}>&larr; Viagens</button>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
        <div style={{ flex: 1 }}>
          <div style={{ width: 36, height: 4, background: COR_VIAGEM, borderRadius: 4, marginBottom: 10 }} />
          <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 27, color: '#111', margin: 0 }}>{trip.titulo}</h2>
          <div style={{ fontSize: 13, color: '#888', marginTop: 5 }}>{[trip.cidade, fmtIntervalo(trip.inicio, trip.fim)].filter(Boolean).join(' · ')}</div>
          <div style={{ display: 'inline-block', marginTop: 8, fontSize: 11, fontWeight: 700, color: '#fff', background: st.cor, borderRadius: 12, padding: '3px 10px' }}>{st.label}</div>
        </div>
        <button onClick={() => setForm({ editing: trip })} title="editar" style={{ flexShrink: 0, background: '#fff', border: '1px solid #e2e2e2', borderRadius: 10, padding: '8px 12px', fontSize: 13, fontWeight: 700, color: '#555', cursor: 'pointer' }}>✎ Editar</button>
      </div>

      {trip.link && <div style={{ marginTop: 14 }}><a href={trip.link} target="_blank" rel="noopener noreferrer" style={{ color: COR_VIAGEM, fontWeight: 700, fontSize: 13, textDecoration: 'none' }}>site oficial ↗</a></div>}

      {bloco('Hospedagem', anotavel(trip.hospedagem))}
      {bloco('Passagens', anotavel(trip.passagens))}
      {/* Notas: uma ou várias. Cada uma é um cartão — toque pra editar ou apagar.
          O texto respeita quebra de linha e linha em branco entre parágrafos. */}
      {bloco('Notas', (
        <div>
          {notasViagem.map(n => (
            <div key={n.id} onClick={() => setNotaForm({ nota: n })} title="tocar pra editar" style={{ background: '#fff', border: '1px solid #eee', borderRadius: 10, padding: '10px 12px', marginBottom: 6, cursor: 'pointer', fontSize: 13.5, color: '#333', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>
              {n.texto}
            </div>
          ))}
          {notasViagem.length === 0 && <div style={{ fontSize: 13, color: '#bbb', fontStyle: 'italic', marginBottom: 6 }}>nenhuma nota ainda.</div>}
          <button onClick={() => setNotaForm({})} style={btnPontilhado}>+ nota</button>
        </div>
      ))}

      {trip.homenageada && bloco('Autora homenageada', (
        <div style={{ background: '#fff', border: '1px solid #eee', borderRadius: 12, padding: '13px 15px' }}>
          <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 18, fontWeight: 700, color: '#111' }}>{trip.homenageada.nome}</div>
          {trip.homenageada.texto && <div style={{ fontSize: 13, color: '#444', lineHeight: 1.6, marginTop: 6 }}>{trip.homenageada.texto}</div>}
          {trip.homenageada.link && <a href={trip.homenageada.link} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-block', marginTop: 8, color: COR_VIAGEM, fontWeight: 700, fontSize: 13, textDecoration: 'none' }}>saiba mais ↗</a>}
        </div>
      ))}

      <div style={{ marginTop: 26 }}>
        {cardBotao('📍', 'Endereços úteis', nEnd ? `${nEnd} ${nEnd === 1 ? 'endereço' : 'endereços'} ›` : '›', () => setAba('enderecos'))}
        {cardBotao('🗓️', 'Programação', nProg ? `${nProg} ${temParalela ? 'sessões' : (nProg === 1 ? 'lugar' : 'lugares')} ›` : '›', () => setAba('programacao'))}
        {cardBotao('💰', 'Orçamento', oc.categorias.length ? `${oc.categorias.length} ${oc.categorias.length === 1 ? 'categoria' : 'categorias'} ›` : 'definir ›', () => setAba('orcamento'))}
        {cardBotao('📋', 'Listas', itensListas ? `${feitosListas}/${itensListas} ›` : '›', () => setAba('listas'))}
        {cardsLivres.map(s => cardBotao('✷', s.titulo, s.tipo === 'lista' ? `${(s.itens || []).filter(i => i.feito).length}/${(s.itens || []).length} ›` : '›', () => setAba('sec:' + s.id)))}
      </div>

      <div style={{ marginTop: 14 }}>
        <button onClick={() => setSecaoForm({ local: 'card' })} style={{ width: '100%', padding: '11px 0', borderRadius: 11, border: '1px dashed #ccc', background: '#fff', color: '#777', fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}>+ novo tópico</button>
      </div>

      {modais}
    </div>
  );
}

// Item da programação (roteiro por dia = um lugar): dia + hora + lugar + descrição +
// abertura (dias/horário) + entrada (preço) + Google Maps + site oficial. Trocar o "Dia"
// já reagenda o lugar pra outra data da viagem (fica dentro do intervalo início–fim).
function ProgItemForm({ trip, item, cidadeInicial, mostrarTipo, casasList = [], onSave, onClose }) {
  const [dia, setDia] = useState(item?.dia || trip.inicio || '');
  // As três seções da Programação: 'dia' = entra no roteiro daquela data ·
  // 'semdata' = quer ir, ainda não sabe quando · 'lojas' = lista de passagem
  // (não é compromisso). As duas últimas nunca têm data.
  // `cidadeInicial` = veio do botão "+ adicionar lugar em <cidade>": já nasce em
  // "Sem data", naquela cidade.
  const [onde, setOnde] = useState(cidadeInicial ? 'semdata' : (item?.bucket === 'lojas' ? 'lojas' : (item?.bucket === 'semdata' || (item && !item.dia) ? 'semdata' : 'dia')));
  const [cidadeId, setCidadeId] = useState(item?.cidadeId || cidadeInicial || '');   // só usada na seção "Sem data"
  const [hora, setHora] = useState(item?.hora || '');
  const [titulo, setTitulo] = useState(item?.titulo || '');
  const [tipo, setTipo] = useState(item?.tipo || (mostrarTipo ? 'paralela' : ''));
  const [casa, setCasa] = useState(item?.casa || '');
  const [desc, setDesc] = useState(item?.desc || '');
  const [abertura, setAbertura] = useState(item?.abertura || '');
  const [preco, setPreco] = useState(item?.preco || '');
  const [maps, setMaps] = useState(item?.maps || '');
  const [link, setLink] = useState(item?.link || '');
  const ehLoja = onde === 'lojas';
  const semDia = onde !== 'dia';              // lojas e "ainda sem data" não têm dia
  const podeSalvar = titulo.trim().length > 0 && (semDia || !!dia);
  const salvar = () => {
    if (!podeSalvar) return;
    // horaMin recalculado a partir da hora digitada, p/ manter a ordenação por horário.
    const hx = /(\d{1,2})\s*h\s*(\d{2})?/.exec(hora.trim()) || /(\d{1,2}):(\d{2})/.exec(hora.trim());
    const obj = { ...(item || {}), id: item?.id || 'pg' + Date.now().toString(36), dia: semDia ? '' : dia, bucket: ehLoja ? 'lojas' : (onde === 'semdata' ? 'semdata' : undefined), cidadeId: onde === 'semdata' ? (cidadeId || undefined) : undefined, hora: semDia ? undefined : (hora.trim() || undefined), titulo: titulo.trim(), desc: desc.trim() || undefined, abertura: abertura.trim() || undefined, preco: preco.trim() || undefined, maps: maps.trim() || undefined, link: link.trim() || undefined };
    if (mostrarTipo) {
      obj.tipo = tipo || 'paralela';
      obj.casa = casa.trim() || undefined;
      obj.horaMin = hx ? (+hx[1]) * 60 + (hx[2] ? +hx[2] : 0) : 9999;
    }
    const mesas = trip.mesas || [];
    onSave({ mesas: item ? mesas.map(x => x.id === item.id ? obj : x) : [...mesas, obj] });
    onClose();
  };
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{item ? 'Editar lugar' : 'Novo lugar'}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <label style={labelStyle}>Onde entra</label>
        <div style={{ display: 'flex', gap: 6 }}>
          {[['dia', 'Num dia'], ['semdata', 'Ainda sem data'], ['lojas', '🛍️ Lojas']].map(([v, lbl]) => (
            <button key={v} onClick={() => setOnde(v)} style={{ flex: 1, padding: '8px 6px', borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: '1px solid ' + (onde === v ? COR_VIAGEM : '#e2e2e2'), background: onde === v ? COR_VIAGEM + '1c' : '#fff', color: onde === v ? '#1a7a6e' : '#888' }}>{lbl}</button>
          ))}
        </div>
        {semDia ? (
          <>
            <p style={{ fontSize: 11.5, color: '#aaa', margin: '6px 2px 0', lineHeight: 1.5 }}>
              {ehLoja ? 'Vai pra seção 🛍️ Lojas, sem data — você marca conforme passar.'
                : 'Vai pra seção "Sem data". Quando decidir o dia, é só abrir o lugar e escolher "Num dia".'}
            </p>
            {/* Cidade só aparece quando a viagem tem cidades criadas e o lugar está
                em "Sem data" — é lá que a separação por cidade acontece. */}
            {onde === 'semdata' && (trip.cidades || []).length > 0 && (
              <>
                <label style={labelStyle}>Cidade</label>
                <select value={cidadeId} onChange={e => setCidadeId(e.target.value)} style={inputStyle}>
                  <option value="">sem cidade</option>
                  {(trip.cidades || []).map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </>
            )}
          </>
        ) : (
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 1 }}><label style={labelStyle}>Dia da visita</label><input type="date" value={dia} min={trip.inicio || undefined} max={trip.fim || undefined} onChange={e => setDia(e.target.value)} style={inputStyle} /></div>
            <div style={{ width: 120 }}><label style={labelStyle}>Hora (opcional)</label>{mostrarTipo ? <input value={hora} onChange={e => setHora(e.target.value)} placeholder="ex.: 16h" style={inputStyle} /> : <input type="time" value={hora} onChange={e => setHora(e.target.value)} style={inputStyle} />}</div>
          </div>
        )}
        {mostrarTipo && (
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ width: 140 }}><label style={labelStyle}>Tipo</label>
              <select value={tipo} onChange={e => setTipo(e.target.value)} style={inputStyle}>
                <option value="paralela">Paralela</option>
                <option value="principal">Principal</option>
              </select>
            </div>
            <div style={{ flex: 1 }}><label style={labelStyle}>Casa / local</label>
              <input value={casa} onChange={e => setCasa(e.target.value)} placeholder="ex.: Casa Sesc" list="flip-casas" style={inputStyle} />
              <datalist id="flip-casas">{casasList.map(c => <option key={c} value={c} />)}</datalist>
            </div>
          </div>
        )}
        <label style={labelStyle}>{mostrarTipo ? 'Título da sessão' : 'Lugar / atividade'}</label>
        <input value={titulo} onChange={e => setTitulo(e.target.value)} placeholder={mostrarTipo ? 'ex.: Lançamento: …' : 'ex.: The Met · Top of the Rock'} style={inputStyle} />
        <label style={labelStyle}>Descrição (o que é)</label>
        <textarea value={desc} onChange={e => setDesc(e.target.value)} rows={6} placeholder={'o que ver, o que saber…\n\nDeixe uma linha em branco pra separar parágrafos — ela é mantida.'} style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5 }} />
        <div style={{ display: 'flex', gap: 10 }}>
          <div style={{ flex: 1 }}><label style={labelStyle}>Abertura (dias/horário)</label><input value={abertura} onChange={e => setAbertura(e.target.value)} placeholder="ex.: Ter–Dom, 10h–17h" style={inputStyle} /></div>
          <div style={{ flex: 1 }}><label style={labelStyle}>Entrada (preço)</label><input value={preco} onChange={e => setPreco(e.target.value)} placeholder="ex.: US$ 30 · grátis" style={inputStyle} /></div>
        </div>
        <label style={labelStyle}>Google Maps (link p/ chegar)</label>
        <input value={maps} onChange={e => setMaps(e.target.value)} placeholder="https://maps.google.com/…" style={inputStyle} />
        <label style={labelStyle}>Site oficial (opcional)</label>
        <input value={link} onChange={e => setLink(e.target.value)} placeholder="https://…" style={inputStyle} />
        <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
          {item && <button onClick={() => { onSave({ mesas: (trip.mesas || []).filter(x => x.id !== item.id) }); onClose(); }} style={{ padding: '12px 16px', borderRadius: 11, border: '1px solid #f0c0c0', background: '#fff', color: '#d05050', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Apagar</button>}
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, padding: '12px 0', borderRadius: 11, border: 'none', background: podeSalvar ? '#111' : '#ccc', color: '#fff', fontSize: 14, fontWeight: 700, cursor: podeSalvar ? 'pointer' : 'default' }}>{item ? 'Salvar' : 'Adicionar'}</button>
        </div>
      </div>
    </div>
  );
}

// Tópico livre novo: título + tipo (lista de itens OU nota livre).
// Moeda e câmbio da viagem. A moeda vale pro orçamento inteiro (limites e gastos);
// o câmbio é só pra ver o equivalente em reais — deixar vazio esconde a conversão.
function OrcamentoViagemForm({ trip, oc, onClose }) {
  const life = useLife();
  const [moeda, setMoeda] = useState(oc.moeda || 'BRL');
  const [cambio, setCambio] = useState(oc.cambio ? String(oc.cambio) : '');
  const nCambio = Number(String(cambio).replace(',', '.')) || 0;
  const salvar = () => {
    life.setViagemOrcamento(trip.id, { moeda, cambio: moeda === 'BRL' ? 0 : nCambio });
    onClose();
  };
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>Orçamento da viagem</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <p style={{ fontSize: 12.5, color: '#999', lineHeight: 1.5, margin: '4px 0 0' }}>Os limites e os gastos ficam todos nesta moeda.</p>
        <label style={labelStyle}>Moeda do lugar</label>
        <select value={moeda} onChange={e => setMoeda(e.target.value)} style={inputStyle}>
          {MOEDAS.map(m => <option key={m.id} value={m.id}>{m.simbolo} — {m.id}</option>)}
        </select>
        {moeda !== 'BRL' && (
          <>
            <label style={labelStyle}>Câmbio (opcional)</label>
            <input type="text" inputMode="decimal" value={cambio} onChange={e => setCambio(e.target.value)} placeholder={`quantos reais vale ${simboloMoeda(moeda)} 1`} style={inputStyle} />
            <p style={{ fontSize: 12, color: '#bbb', margin: '6px 0 0' }}>{nCambio > 0 ? `${simboloMoeda(moeda)} 1 = R$ ${nCambio.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} — mostro o equivalente em reais junto dos valores.` : 'Sem câmbio, mostro só na moeda do lugar.'}</p>
          </>
        )}
        <button onClick={salvar} style={{ width: '100%', marginTop: 22, padding: '12px 0', borderRadius: 11, border: 'none', background: '#111', color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Salvar</button>
      </div>
    </div>
  );
}

// Uma categoria do orçamento: nome + limite (na moeda da viagem). Apagar leva junto
// os gastos já lançados nela, por isso o aviso com a quantidade.
function CategoriaOrcForm({ trip, cat, moeda, onClose }) {
  const life = useLife();
  const [nome, setNome] = useState(cat?.nome || '');
  const [limite, setLimite] = useState(cat?.limite != null ? String(cat.limite) : '');
  const nLimite = Number(String(limite).replace(',', '.')) || 0;
  const qtdGastos = (cat?.gastos || []).length;
  const podeSalvar = nome.trim().length > 0 && nLimite > 0;
  const salvar = () => {
    if (!podeSalvar) return;
    life.saveViagemCategoria(trip.id, { id: cat?.id, nome: nome.trim(), limite: nLimite });
    onClose();
  };
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{cat ? 'Editar' : 'Nova'} categoria</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <label style={labelStyle}>Categoria</label>
        <input value={nome} onChange={e => setNome(e.target.value)} placeholder="ex.: Hotel · Comida · Roupas" style={inputStyle} autoFocus={!cat} />
        <label style={labelStyle}>Limite ({simboloMoeda(moeda)})</label>
        <input type="text" inputMode="decimal" value={limite} onChange={e => setLimite(e.target.value)} placeholder="ex.: 800" style={inputStyle} />
        {cat && qtdGastos > 0 && (
          <p style={{ fontSize: 12, color: '#c0392b', lineHeight: 1.5, margin: '14px 0 0' }}>Esta categoria tem {qtdGastos} {qtdGastos === 1 ? 'gasto lançado' : 'gastos lançados'} — apagar leva {qtdGastos === 1 ? 'ele' : 'eles'} junto.</p>
        )}
        <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
          {cat && <button onClick={() => { life.deleteViagemCategoria(trip.id, cat.id); onClose(); }} style={{ padding: '12px 16px', borderRadius: 11, border: '1px solid #f0c0c0', background: '#fff', color: '#d05050', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Apagar</button>}
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, padding: '12px 0', borderRadius: 11, border: 'none', background: podeSalvar ? '#111' : '#ccc', color: '#fff', fontSize: 14, fontWeight: 700, cursor: podeSalvar ? 'pointer' : 'default' }}>{cat ? 'Salvar' : 'Criar'}</button>
        </div>
      </div>
    </div>
  );
}

// Um endereço útil da viagem: nome, endereço, tipo (ponto turístico / restaurante /
// loja / hospedagem), ★ favorito e link do Maps. Sem link colado, o 📍 da lista abre
// uma busca no Google Maps pelo nome + endereço.
function EnderecoForm({ end, onSave, onDelete, onClose }) {
  const [nome, setNome] = useState(end?.nome || '');
  const [endereco, setEndereco] = useState(end?.endereco || '');
  const [tipo, setTipo] = useState(end?.tipo || 'turistico');
  const [maps, setMaps] = useState(end?.maps || '');
  const [favorito, setFavorito] = useState(!!end?.favorito);
  const podeSalvar = nome.trim().length > 0;
  const salvar = () => {
    if (!podeSalvar) return;
    onSave({ id: end?.id, nome: nome.trim(), endereco: endereco.trim() || undefined, tipo, maps: maps.trim() || undefined, favorito });
    onClose();
  };
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{end ? 'Editar' : 'Novo'} endereço</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <label style={labelStyle}>Lugar</label>
        <input value={nome} onChange={e => setNome(e.target.value)} placeholder="ex.: The Met · Katz's Delicatessen" style={inputStyle} autoFocus={!end} />
        <label style={labelStyle}>Endereço</label>
        <textarea value={endereco} onChange={e => setEndereco(e.target.value)} rows={2} placeholder="ex.: 1000 5th Ave, New York, NY 10028" style={{ ...inputStyle, resize: 'vertical' }} />
        <label style={labelStyle}>O que é</label>
        <select value={tipo} onChange={e => setTipo(e.target.value)} style={inputStyle}>
          {TIPOS_END.map(t => <option key={t.id} value={t.id}>{t.emoji} {t.label}</option>)}
        </select>
        <label style={labelStyle}>Link do Google Maps (opcional)</label>
        <input value={maps} onChange={e => setMaps(e.target.value)} placeholder="cole o link — sem ele, o 📍 busca pelo nome" style={inputStyle} />
        <label style={{ ...labelStyle, display: 'flex', alignItems: 'center', gap: 8, textTransform: 'none', letterSpacing: 0, fontSize: 13, color: '#444', cursor: 'pointer' }}>
          <input type="checkbox" checked={favorito} onChange={e => setFavorito(e.target.checked)} /> ★ Favorito
        </label>
        <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
          {end && <button onClick={() => { onDelete(end.id); onClose(); }} style={{ padding: '12px 16px', borderRadius: 11, border: '1px solid #f0c0c0', background: '#fff', color: '#d05050', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Apagar</button>}
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, padding: '12px 0', borderRadius: 11, border: 'none', background: podeSalvar ? '#111' : '#ccc', color: '#fff', fontSize: 14, fontWeight: 700, cursor: podeSalvar ? 'pointer' : 'default' }}>{end ? 'Salvar' : 'Adicionar'}</button>
        </div>
      </div>
    </div>
  );
}

// Tópico livre da viagem. `local` decide onde ele mora: um card próprio na capa da
// viagem (ao lado de Endereços/Programação/Orçamento/Listas) ou mais um tópico
// dentro de Listas, embaixo das quatro fixas.
function SecaoForm({ localInicial = 'card', onSave, onClose }) {
  const [titulo, setTitulo] = useState('');
  const [tipo, setTipo] = useState('lista');
  const [local, setLocal] = useState(localInicial);
  const podeSalvar = titulo.trim().length > 0;
  const salvar = () => {
    if (!podeSalvar) return;
    onSave({ id: 'sec' + Date.now().toString(36), titulo: titulo.trim(), tipo, local, texto: '', itens: [] });
    onClose();
  };
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>Novo tópico</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <label style={labelStyle}>Título</label>
        <input value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="ex.: Fantasias pra fazer · Dicas gerais" style={inputStyle} autoFocus />
        <label style={labelStyle}>Formato</label>
        <select value={tipo} onChange={e => setTipo(e.target.value)} style={inputStyle}>
          <option value="lista">Lista de itens (com ☑ pra marcar)</option>
          <option value="nota">Nota livre (texto)</option>
        </select>
        <label style={labelStyle}>Onde fica</label>
        <select value={local} onChange={e => setLocal(e.target.value)} style={inputStyle}>
          <option value="card">Card próprio na capa da viagem</option>
          <option value="listas">Dentro de Listas, embaixo das quatro</option>
        </select>
        <button onClick={salvar} disabled={!podeSalvar} style={{ width: '100%', marginTop: 22, padding: '12px 0', borderRadius: 11, border: 'none', background: podeSalvar ? '#111' : '#ccc', color: '#fff', fontSize: 14, fontWeight: 700, cursor: podeSalvar ? 'pointer' : 'default' }}>Criar</button>
      </div>
    </div>
  );
}

// Uma nota da viagem (texto solto). A viagem pode ter quantas ela quiser.
function NotaViagemForm({ nota, onSave, onDelete, onClose }) {
  const [texto, setTexto] = useState(nota?.texto || '');
  const podeSalvar = texto.trim().length > 0;
  const salvar = () => { if (podeSalvar) { onSave({ id: nota?.id, texto: texto.trim() }); onClose(); } };
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{nota ? 'Editar nota' : 'Nova nota'}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={8} autoFocus placeholder={'o que você quiser lembrar…\n\nLinha em branco separa parágrafos — ela é mantida.'} style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5 }} />
        <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
          {nota && <button onClick={() => { onDelete(nota.id); onClose(); }} style={{ padding: '12px 16px', borderRadius: 11, border: '1px solid #f0c0c0', background: '#fff', color: '#d05050', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Apagar</button>}
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, padding: '12px 0', borderRadius: 11, border: 'none', background: podeSalvar ? '#111' : '#ccc', color: '#fff', fontSize: 14, fontWeight: 700, cursor: podeSalvar ? 'pointer' : 'default' }}>{nota ? 'Salvar' : 'Adicionar'}</button>
        </div>
      </div>
    </div>
  );
}

function ViagemForm({ editing, onClose, onDeleted }) {
  const life = useLife();
  const [titulo, setTitulo] = useState(editing?.titulo || '');
  const [cidade, setCidade] = useState(editing?.cidade || '');
  const [inicio, setInicio] = useState(editing?.inicio || '');
  const [fim, setFim] = useState(editing?.fim || '');
  const [link, setLink] = useState(editing?.link || '');
  const [hospedagem, setHospedagem] = useState(editing?.hospedagem || '');
  const [passagens, setPassagens] = useState(editing?.passagens || '');
  const [notas, setNotas] = useState(editing?.notas || '');
  const podeSalvar = titulo.trim().length > 0;
  const salvar = () => {
    if (!podeSalvar) return;
    life.saveViagemFutura({
      ...(editing || {}), id: editing?.id, titulo: titulo.trim(), cidade: cidade.trim() || undefined,
      inicio: inicio || undefined, fim: fim || undefined, link: link.trim() || undefined,
      hospedagem: hospedagem.trim(), passagens: passagens.trim(), notas: notas.trim(),
    });
    onClose();
  };
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{editing ? 'Editar viagem' : 'Nova viagem'}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <label style={labelStyle}>Nome</label>
        <input value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="ex.: FLIP 2026" style={inputStyle} />
        <label style={labelStyle}>Cidade</label>
        <input value={cidade} onChange={e => setCidade(e.target.value)} placeholder="ex.: Paraty" style={inputStyle} />
        <div style={{ display: 'flex', gap: 10 }}>
          <div style={{ flex: 1 }}><label style={labelStyle}>Início</label><input type="date" value={inicio} onChange={e => setInicio(e.target.value)} style={inputStyle} /></div>
          <div style={{ flex: 1 }}><label style={labelStyle}>Fim</label><input type="date" value={fim} onChange={e => setFim(e.target.value)} style={inputStyle} /></div>
        </div>
        <label style={labelStyle}>Site / link (opcional)</label>
        <input value={link} onChange={e => setLink(e.target.value)} placeholder="https://…" style={inputStyle} />
        <label style={labelStyle}>Hospedagem</label>
        <textarea value={hospedagem} onChange={e => setHospedagem(e.target.value)} rows={2} placeholder="onde vai ficar, endereço, check-in…" style={{ ...inputStyle, resize: 'vertical' }} />
        <label style={labelStyle}>Passagens</label>
        <textarea value={passagens} onChange={e => setPassagens(e.target.value)} rows={2} placeholder="ida e volta, horários, assento…" style={{ ...inputStyle, resize: 'vertical' }} />
        <label style={labelStyle}>Notas (opcional)</label>
        <textarea value={notas} onChange={e => setNotas(e.target.value)} rows={6} placeholder={'qualquer outra coisa…\n\nLinha em branco separa parágrafos — ela é mantida.'} style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5 }} />
        <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
          {editing && <button onClick={() => { life.deleteViagemFutura(editing.id); onClose(); onDeleted && onDeleted(); }} style={{ padding: '12px 16px', borderRadius: 11, border: '1px solid #f0c0c0', background: '#fff', color: '#d05050', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Apagar</button>}
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, padding: '12px 0', borderRadius: 11, border: 'none', background: podeSalvar ? '#111' : '#ccc', color: '#fff', fontSize: 14, fontWeight: 700, cursor: podeSalvar ? 'pointer' : 'default' }}>{editing ? 'Salvar' : 'Adicionar'}</button>
        </div>
      </div>
    </div>
  );
}

function MesaLinkForm({ trip, mesa, onClose }) {
  const life = useLife();
  const [link, setLink] = useState(mesa.link || '');
  const salvar = () => {
    life.saveViagemFutura({ ...trip, mesas: (trip.mesas || []).map(m => m.id === mesa.id ? { ...m, link: link.trim() } : m) });
    onClose();
  };
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 18, color: '#111', margin: 0 }}>Link da mesa</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <div style={{ fontSize: 13, color: '#555', fontStyle: 'italic', marginBottom: 4 }}>{mesa.hora} · {mesa.titulo}</div>
        {mesa.autores && <div style={{ fontSize: 12, color: '#999', marginBottom: 6 }}>{mesa.autores}</div>}
        <label style={labelStyle}>Link da mesa (cole quando sair no site)</label>
        <input value={link} onChange={e => setLink(e.target.value)} placeholder="https://flip.org.br/…" style={inputStyle} />
        <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
          <button onClick={salvar} style={{ flex: 1, padding: '12px 0', borderRadius: 11, border: 'none', background: '#111', color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Salvar</button>
        </div>
      </div>
    </div>
  );
}

// Cor da aba Estudos (mesma do card no hub da Life).
const COR_ESTUDO = '#5c6bc0';

// ===== Estudos › Acompanhamento de leituras (livro em curso, de perto) =====
const COR_ACOMP = '#7e57c2';
const ACOMP_STATUS = [{ id: 'lendo', label: 'Lendo' }, { id: 'pausado', label: 'Pausado' }, { id: 'concluido', label: 'Concluído' }];
const acompStatusLabel = (id) => (ACOMP_STATUS.find(s => s.id === id)?.label) || 'Lendo';
const REL_TIPOS = ['Mãe', 'Pai', 'Filho', 'Filha', 'Irmão', 'Irmã', 'Marido', 'Esposa', 'Amante', 'Namorado(a)', 'Amigo(a)', 'Cunhado(a)', 'Primo(a)', 'Tio(a)', 'Sobrinho(a)', 'Funcionário(a)', 'Patrão/Patroa', 'Conhecido(a)', 'Outro'];
const normTxt = (s) => (s || '').toString().normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
const fmtTs = (ts) => { const d = new Date(ts || 0); const p = (n) => String(n).padStart(2, '0'); return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`; };

function LivroAcompForm({ editing, onClose }) {
  const life = useLife();
  const [titulo, setTitulo] = useState(editing?.titulo || '');
  const [autor, setAutor] = useState(editing?.autor || '');
  const [ano, setAno] = useState(editing?.ano != null ? String(editing.ano) : '');
  const [pais, setPais] = useState(editing?.pais || '');
  const [inicio, setInicio] = useState(editing?.inicio || '');
  const [status, setStatus] = useState(editing?.status || 'lendo');
  const paises = [...new Set((life.leituras || []).map(l => l.pais).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt'));
  const podeSalvar = titulo.trim().length > 0;
  const salvar = () => {
    if (!podeSalvar) return;
    const obj = {
      titulo: titulo.trim(), autor: autor.trim() || undefined,
      ano: ano ? Number(ano) : undefined, pais: pais.trim() || undefined,
      inicio: inicio || undefined, status,
    };
    life.saveAcompLeitura(editing?.id ? { ...obj, id: editing.id } : obj);
    onClose();
  };
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{editing ? 'Editar leitura' : 'Nova leitura'}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <label style={labelStyle}>Título</label>
        <input value={titulo} autoFocus onChange={e => setTitulo(e.target.value)} placeholder="ex.: Anna Kariênina" style={inputStyle} />
        <label style={labelStyle}>Autor</label>
        <input value={autor} onChange={e => setAutor(e.target.value)} placeholder="ex.: Liev Tolstói" style={inputStyle} />
        <div style={{ display: 'flex', gap: 10 }}>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>Ano (publicação)</label>
            <input value={ano} onChange={e => setAno(e.target.value)} inputMode="numeric" placeholder="ex.: 1877" style={inputStyle} />
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>País</label>
            <input value={pais} onChange={e => setPais(e.target.value)} list="acomp-paises" placeholder="ex.: Rússia" style={inputStyle} />
            <datalist id="acomp-paises">{paises.map(p => <option key={p} value={p} />)}</datalist>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>Comecei em</label>
            <input type="date" value={inicio} onChange={e => setInicio(e.target.value)} style={inputStyle} />
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelStyle}>Situação</label>
            <select value={status} onChange={e => setStatus(e.target.value)} style={inputStyle}>
              {ACOMP_STATUS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
          {editing && <button onClick={() => { if (window.confirm('Apagar esta leitura e tudo que anotou nela?')) { life.deleteAcompLeitura(editing.id); onClose(); } }} style={{ border: '1px solid #f0c0c0', borderRadius: 11, background: '#fff', color: '#d05050', cursor: 'pointer', padding: '12px 16px', fontSize: 13, fontWeight: 700 }}>Apagar</button>}
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, border: 'none', borderRadius: 11, background: podeSalvar ? '#111' : '#ccc', color: '#fff', cursor: podeSalvar ? 'pointer' : 'default', padding: '12px 0', fontSize: 14, fontWeight: 700 }}>Salvar</button>
        </div>
      </div>
    </div>
  );
}

function PersonagemForm({ livroId, personagens, editing, onClose }) {
  const life = useLife();
  const [nome, setNome] = useState(editing?.nome || '');
  const [descricao, setDescricao] = useState(editing?.descricao || '');
  const [obs, setObs] = useState(editing?.obs || '');
  const [relacoes, setRelacoes] = useState(editing?.relacoes?.length ? editing.relacoes.map(r => ({ ...r })) : []);
  const outros = personagens.filter(p => p.id !== editing?.id);
  const podeSalvar = nome.trim().length > 0;
  const addRel = () => setRelacoes([...relacoes, { tipo: REL_TIPOS[0], comId: '' }]);
  const setRel = (i, campo, v) => setRelacoes(relacoes.map((r, j) => j === i ? { ...r, [campo]: v } : r));
  const rmRel = (i) => setRelacoes(relacoes.filter((_, j) => j !== i));
  const salvar = () => {
    if (!podeSalvar) return;
    const rels = relacoes.filter(r => r.comId).map((r, i) => ({ id: r.id || ('rl' + Date.now().toString(36) + i), tipo: r.tipo, comId: r.comId }));
    const obj = { nome: nome.trim(), descricao: descricao.trim() || undefined, obs: obs.trim() || undefined, relacoes: rels };
    life.savePersonagem(livroId, editing?.id ? { ...obj, id: editing.id } : obj);
    onClose();
  };
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{editing ? 'Editar personagem' : 'Novo personagem'}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <label style={labelStyle}>Nome</label>
        <input value={nome} autoFocus onChange={e => setNome(e.target.value)} placeholder="ex.: Anna" style={inputStyle} />
        <label style={labelStyle}>Quem é</label>
        <textarea value={descricao} onChange={e => setDescricao(e.target.value)} rows={2} placeholder="descrição de quem é o personagem" style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5 }} />

        <label style={labelStyle}>Relações</label>
        {relacoes.length === 0 && <p style={{ fontSize: 12, color: '#bbb', margin: '0 2px 8px' }}>Ligue este personagem a outros que você já adicionou.</p>}
        {relacoes.map((r, i) => (
          <div key={i} style={{ display: 'flex', gap: 6, marginBottom: 8, alignItems: 'center' }}>
            <select value={r.tipo} onChange={e => setRel(i, 'tipo', e.target.value)} style={{ ...inputStyle, flex: '0 0 38%', padding: '9px 8px' }}>
              {REL_TIPOS.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            <span style={{ fontSize: 12, color: '#999', flexShrink: 0 }}>de</span>
            <select value={r.comId} onChange={e => setRel(i, 'comId', e.target.value)} style={{ ...inputStyle, flex: 1, padding: '9px 8px' }}>
              <option value="">— quem —</option>
              {outros.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
            <button onClick={() => rmRel(i)} style={{ flexShrink: 0, border: '1px solid #eee', borderRadius: 8, background: '#fff', color: '#bbb', cursor: 'pointer', width: 32, height: 32, fontSize: 16 }}>×</button>
          </div>
        ))}
        <button onClick={addRel} disabled={outros.length === 0} style={{ width: '100%', marginTop: 2, padding: '9px 0', borderRadius: 10, border: '1px dashed ' + (outros.length ? '#bbb' : '#e5e5e5'), background: '#fff', color: outros.length ? '#666' : '#ccc', fontSize: 12.5, fontWeight: 700, cursor: outros.length ? 'pointer' : 'default' }}>+ relação{outros.length === 0 ? ' (adicione outro personagem antes)' : ''}</button>

        <label style={labelStyle}>Observações</label>
        <textarea value={obs} onChange={e => setObs(e.target.value)} rows={2} placeholder="anotações livres (sem estrutura)" style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5 }} />

        <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
          {editing && <button onClick={() => { if (window.confirm('Apagar este personagem?')) { life.deletePersonagem(livroId, editing.id); onClose(); } }} style={{ border: '1px solid #f0c0c0', borderRadius: 11, background: '#fff', color: '#d05050', cursor: 'pointer', padding: '12px 16px', fontSize: 13, fontWeight: 700 }}>Apagar</button>}
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, border: 'none', borderRadius: 11, background: podeSalvar ? '#111' : '#ccc', color: '#fff', cursor: podeSalvar ? 'pointer' : 'default', padding: '12px 0', fontSize: 14, fontWeight: 700 }}>Salvar</button>
        </div>
      </div>
    </div>
  );
}

function NotaLeituraForm({ livroId, editing, onClose }) {
  const life = useLife();
  const [texto, setTexto] = useState(editing?.texto || '');
  const podeSalvar = texto.trim().length > 0;
  const salvar = () => {
    if (!podeSalvar) return;
    life.saveNotaLeitura(livroId, editing?.id ? { id: editing.id, texto: texto.trim() } : { texto: texto.trim() });
    onClose();
  };
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{editing ? 'Editar anotação' : 'Nova anotação'}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <textarea value={texto} autoFocus onChange={e => setTexto(e.target.value)} rows={5} placeholder="o que você aprendeu, achou bonito, quer lembrar…" style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.55 }} />
        <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
          {editing && <button onClick={() => { if (window.confirm('Apagar esta anotação?')) { life.deleteNotaLeitura(livroId, editing.id); onClose(); } }} style={{ border: '1px solid #f0c0c0', borderRadius: 11, background: '#fff', color: '#d05050', cursor: 'pointer', padding: '12px 16px', fontSize: 13, fontWeight: 700 }}>Apagar</button>}
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, border: 'none', borderRadius: 11, background: podeSalvar ? '#111' : '#ccc', color: '#fff', cursor: podeSalvar ? 'pointer' : 'default', padding: '12px 0', fontSize: 14, fontWeight: 700 }}>Salvar</button>
        </div>
      </div>
    </div>
  );
}

function GuiaBloco({ titulo, texto }) {
  if (!texto) return null;
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ fontSize: 11, color: COR_ACOMP, letterSpacing: '0.5px', textTransform: 'uppercase', fontWeight: 700, marginBottom: 6 }}>{titulo}</div>
      <p style={{ fontFamily: "'Lora', serif", fontSize: 14.5, color: '#3a3a3a', lineHeight: 1.7, margin: 0, whiteSpace: 'pre-wrap' }}>{texto}</p>
    </div>
  );
}

function LivroAcompDetail({ livro, onBack }) {
  const life = useLife();
  const [aba, setAba] = useState('personagens');
  const [persForm, setPersForm] = useState(null); // null | {editing?}
  const [notaForm, setNotaForm] = useState(null);
  const [editLivro, setEditLivro] = useState(false);
  const personagens = livro.personagens || [];
  const notas = livro.notas || [];
  const nomeDe = (id) => personagens.find(p => p.id === id)?.nome || '?';

  // "Livros na estante": cruza com os lidos do Skoob (mesmo país e/ou mesma época, ±25 anos)
  const lidos = (life.leituras || []).filter(l => l.lido);
  const mesmoPais = livro.pais ? lidos.filter(l => l.pais && normTxt(l.pais) === normTxt(livro.pais)) : [];
  const mesmaEpoca = livro.ano ? lidos.filter(l => l.ano && Math.abs(Number(l.ano) - Number(livro.ano)) <= 25 && !(livro.pais && l.pais && normTxt(l.pais) === normTxt(livro.pais))) : [];
  const ordLivro = (arr) => [...arr].sort((a, b) => (Number(a.ano) || 0) - (Number(b.ano) || 0));

  const ABAS = [
    { id: 'personagens', label: `Personagens${personagens.length ? ` ${personagens.length}` : ''}` },
    { id: 'notas', label: `Anotações${notas.length ? ` ${notas.length}` : ''}` },
    { id: 'guia', label: 'Guia' },
    { id: 'estante', label: 'Na estante' },
  ];

  const st = ACOMP_STATUS.find(s => s.id === (livro.status || 'lendo'));
  const fichaLinha = [livro.pais, livro.ano].filter(Boolean).join(' · ');

  return (
    <div style={{ padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 16, padding: 0 }}>&larr; Acompanhamento</button>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ flex: 1 }}>
          <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 25, color: '#111', margin: '0 0 3px', lineHeight: 1.15 }}>{livro.titulo}</h2>
          {livro.autor && <div style={{ fontSize: 14, color: '#777', fontStyle: 'italic' }}>{livro.autor}</div>}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginTop: 9 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#fff', background: COR_ACOMP, borderRadius: 6, padding: '2px 9px' }}>{st?.label}</span>
            {fichaLinha && <span style={{ fontSize: 12.5, color: '#999' }}>{fichaLinha}</span>}
            {livro.inicio && <span style={{ fontSize: 12.5, color: '#aaa' }}>· comecei em {fmtDiaMesAno(livro.inicio)}</span>}
          </div>
        </div>
        <button onClick={() => setEditLivro(true)} title="editar leitura" style={{ flexShrink: 0, border: '1px solid #e2e2e2', borderRadius: 20, background: '#fff', color: '#999', cursor: 'pointer', padding: '7px 11px', fontSize: 14 }}>✎</button>
      </div>

      <div style={{ display: 'flex', gap: 7, margin: '18px 0 16px', flexWrap: 'wrap' }}>
        {ABAS.map(a => {
          const ativo = aba === a.id;
          return <button key={a.id} onClick={() => setAba(a.id)} style={{ border: '1px solid ' + (ativo ? COR_ACOMP : '#e2e2e2'), borderRadius: 20, background: ativo ? COR_ACOMP : '#fff', color: ativo ? '#fff' : '#777', cursor: 'pointer', padding: '6px 13px', fontSize: 12.5, fontWeight: 700 }}>{a.label}</button>;
        })}
      </div>

      {/* ---- Personagens ---- */}
      {aba === 'personagens' && (
        <div>
          <p style={{ fontSize: 12.5, color: '#aaa', lineHeight: 1.55, margin: '0 0 12px' }}>Construa o mapa conforme você lê — sem cola, sem spoiler. Adicione quem aparece e ligue uns aos outros.</p>
          {personagens.length === 0 ? (
            <div style={{ padding: 22, borderRadius: 14, background: COR_ACOMP + '0e', border: '1px dashed ' + COR_ACOMP + '55', textAlign: 'center' }}>
              <p style={{ fontFamily: "'Lora', serif", fontStyle: 'italic', fontSize: 14.5, color: '#666', margin: 0 }}>Nenhum personagem ainda.</p>
            </div>
          ) : personagens.map(p => (
            <div key={p.id} onClick={() => setPersForm({ editing: p })} style={{ border: '1px solid #ececec', borderRadius: 14, background: '#fff', padding: '13px 15px', marginBottom: 10, cursor: 'pointer' }}>
              <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 16, color: '#1a1a1a', fontWeight: 700 }}>{p.nome}</div>
              {p.descricao && <div style={{ fontSize: 13, color: '#666', lineHeight: 1.5, marginTop: 4 }}>{p.descricao}</div>}
              {(p.relacoes || []).length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                  {p.relacoes.map(r => <span key={r.id} style={{ fontSize: 11.5, color: COR_ACOMP, background: COR_ACOMP + '15', borderRadius: 6, padding: '2px 8px' }}>{r.tipo} de {nomeDe(r.comId)}</span>)}
                </div>
              )}
              {p.obs && <div style={{ fontSize: 12.5, color: '#999', fontStyle: 'italic', lineHeight: 1.5, marginTop: 8, whiteSpace: 'pre-wrap' }}>{p.obs}</div>}
            </div>
          ))}
          <button onClick={() => setPersForm({})} style={{ width: '100%', marginTop: 4, padding: '11px 0', borderRadius: 11, border: '1px dashed #bbb', background: '#fff', color: '#555', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>+ personagem</button>
        </div>
      )}

      {/* ---- Anotações ---- */}
      {aba === 'notas' && (
        <div>
          {notas.length === 0 ? (
            <div style={{ padding: 22, borderRadius: 14, background: COR_ACOMP + '0e', border: '1px dashed ' + COR_ACOMP + '55', textAlign: 'center' }}>
              <p style={{ fontFamily: "'Lora', serif", fontStyle: 'italic', fontSize: 14.5, color: '#666', margin: 0 }}>Nada anotado ainda.</p>
              <p style={{ fontSize: 12.5, color: '#aaa', marginTop: 6 }}>O que você está aprendendo e gostando da história.</p>
            </div>
          ) : notas.map(n => (
            <div key={n.id} onClick={() => setNotaForm({ editing: n })} style={{ border: '1px solid #ececec', borderRadius: 14, background: '#fff', padding: '13px 15px', marginBottom: 10, cursor: 'pointer' }}>
              <div style={{ fontSize: 11, color: '#bbb', marginBottom: 5 }}>{fmtTs(n.criadoEm)}</div>
              <div style={{ fontSize: 14, color: '#3a3a3a', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{n.texto}</div>
            </div>
          ))}
          <button onClick={() => setNotaForm({})} style={{ width: '100%', marginTop: 4, padding: '11px 0', borderRadius: 11, border: '1px dashed #bbb', background: '#fff', color: '#555', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>+ anotação</button>
        </div>
      )}

      {/* ---- Guia (sem spoiler) ---- */}
      {aba === 'guia' && (
        <div>
          {livro.guia ? (
            <>
              <div style={{ fontSize: 12, color: COR_ACOMP, background: COR_ACOMP + '12', borderRadius: 10, padding: '9px 12px', marginBottom: 16, lineHeight: 1.5 }}>📖 Só contexto — <strong>sem nenhum spoiler</strong> do enredo. Sobre o livro, a época e o autor.</div>
              <GuiaBloco titulo="A publicação" texto={livro.guia.publicacao} />
              <GuiaBloco titulo="A Rússia da época" texto={livro.guia.russia} />
              <GuiaBloco titulo="O autor" texto={livro.guia.autor} />
            </>
          ) : (
            <div style={{ padding: 22, borderRadius: 14, background: COR_ACOMP + '0e', border: '1px dashed ' + COR_ACOMP + '55', textAlign: 'center' }}>
              <p style={{ fontFamily: "'Lora', serif", fontStyle: 'italic', fontSize: 14.5, color: '#666', margin: 0 }}>Sem guia para este livro ainda.</p>
            </div>
          )}
        </div>
      )}

      {/* ---- Na estante (cruza com os lidos) ---- */}
      {aba === 'estante' && (
        <div>
          <p style={{ fontSize: 12.5, color: '#aaa', lineHeight: 1.55, margin: '0 0 14px' }}>Da sua estante (livros que você já leu), os do mesmo país e/ou da mesma época.</p>
          {mesmoPais.length === 0 && mesmaEpoca.length === 0 ? (
            <div style={{ padding: 22, borderRadius: 14, background: COR_ACOMP + '0e', border: '1px dashed ' + COR_ACOMP + '55', textAlign: 'center' }}>
              <p style={{ fontFamily: "'Lora', serif", fontStyle: 'italic', fontSize: 14.5, color: '#666', margin: 0 }}>Nada encontrado na sua estante.</p>
              <p style={{ fontSize: 12, color: '#aaa', marginTop: 6 }}>Precisa de país/ano nesta leitura e nos seus lidos.</p>
            </div>
          ) : (
            <>
              {mesmoPais.length > 0 && <EstanteGrupo titulo={`Mesmo país${livro.pais ? ` · ${livro.pais}` : ''}`} livros={ordLivro(mesmoPais)} />}
              {mesmaEpoca.length > 0 && <EstanteGrupo titulo={`Mesma época${livro.ano ? ` · ~${livro.ano - 25}–${livro.ano + 25}` : ''}`} livros={ordLivro(mesmaEpoca)} />}
            </>
          )}
        </div>
      )}

      {persForm && <PersonagemForm livroId={livro.id} personagens={personagens} editing={persForm.editing} onClose={() => setPersForm(null)} />}
      {notaForm && <NotaLeituraForm livroId={livro.id} editing={notaForm.editing} onClose={() => setNotaForm(null)} />}
      {editLivro && <LivroAcompForm editing={livro} onClose={() => setEditLivro(false)} />}
    </div>
  );
}

function EstanteGrupo({ titulo, livros }) {
  return (
    <div style={{ marginBottom: 18 }}>
      <div style={{ fontSize: 11, color: COR_ACOMP, letterSpacing: '0.5px', textTransform: 'uppercase', fontWeight: 700, marginBottom: 8 }}>{titulo}</div>
      {livros.map(l => (
        <div key={l.id} style={{ borderBottom: '1px solid #f3f3f3', padding: '8px 0' }}>
          <span style={{ fontSize: 14, color: '#2a2a2a', fontWeight: 600 }}>{l.titulo}</span>
          {l.autor && <span style={{ fontSize: 12.5, color: '#999' }}> — {l.autor}</span>}
          {l.ano && <span style={{ fontSize: 12, color: '#bbb' }}> · {l.ano}</span>}
        </div>
      ))}
    </div>
  );
}

function AcompLeiturasSection({ onBack }) {
  const life = useLife();
  const [sel, setSel] = useState(null);
  const [form, setForm] = useState(null);
  const livros = life.acompLeituras || [];
  if (sel) {
    const livro = livros.find(l => l.id === sel);
    if (livro) return <LivroAcompDetail livro={livro} onBack={() => setSel(null)} />;
  }
  const ordem = { lendo: 0, pausado: 1, concluido: 2 };
  const lista = [...livros].sort((a, b) => (ordem[a.status] ?? 3) - (ordem[b.status] ?? 3) || (b.inicio || '').localeCompare(a.inicio || ''));
  return (
    <div style={{ padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 18, padding: 0 }}>&larr; Life</button>
      <div style={{ width: 36, height: 4, background: COR_ACOMP, borderRadius: 4, marginBottom: 12 }} />
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: '#111', margin: '0 0 4px' }}>Acompanhamento de leituras</h2>
          <p style={{ fontSize: 12.5, color: '#999', margin: '0 0 16px' }}>o livro que você está lendo, de perto</p>
        </div>
        <button onClick={() => setForm({})} title="nova leitura" style={{ flexShrink: 0, border: 'none', borderRadius: 20, background: '#111', color: '#fff', cursor: 'pointer', padding: '8px 14px', fontSize: 18, lineHeight: 1 }}>+</button>
      </div>

      {lista.length === 0 ? (
        <div style={{ marginTop: 18, padding: 24, borderRadius: 16, background: COR_ACOMP + '0e', border: '1px dashed ' + COR_ACOMP + '55', textAlign: 'center' }}>
          <p style={{ fontFamily: "'Lora', serif", fontStyle: 'italic', fontSize: 15, color: '#666', margin: 0 }}>Nenhuma leitura em curso.</p>
          <p style={{ fontSize: 12.5, color: '#aaa', marginTop: 7 }}>Toque em <strong>+</strong> para acompanhar um livro: mapa de personagens, anotações e contexto.</p>
        </div>
      ) : lista.map(l => {
        const st = ACOMP_STATUS.find(s => s.id === (l.status || 'lendo'));
        const nP = (l.personagens || []).length, nN = (l.notas || []).length;
        const ficha = [l.autor, l.pais, l.ano].filter(Boolean).join(' · ');
        return (
          <div key={l.id} onClick={() => setSel(l.id)} style={{ border: '1px solid #ececec', borderRadius: 14, background: '#fff', padding: '15px 16px', marginBottom: 10, cursor: 'pointer' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
              <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 17, color: '#1a1a1a', fontWeight: 700, lineHeight: 1.2 }}>{l.titulo}</div>
              <span style={{ flexShrink: 0, fontSize: 10.5, fontWeight: 700, color: '#fff', background: COR_ACOMP, borderRadius: 6, padding: '2px 8px' }}>{st?.label}</span>
            </div>
            {ficha && <div style={{ fontSize: 12.5, color: '#999', marginTop: 4 }}>{ficha}</div>}
            <div style={{ fontSize: 11.5, color: '#bbb', marginTop: 8 }}>{nP} {nP === 1 ? 'personagem' : 'personagens'} · {nN} {nN === 1 ? 'anotação' : 'anotações'}{l.guia ? ' · guia' : ''}</div>
          </div>
        );
      })}

      {form && <LivroAcompForm editing={form.editing} onClose={() => setForm(null)} />}
    </div>
  );
}

// ===== Estudos › Temas (os tópicos que a Mari cria: Rússia, Filosofia…) =====
// Até set/2026 isto era o hub "Estudos", que também tinha os cards fixos
// (Acompanhamento, Inglês, Reportagens). Os fixos subiram pra aba Estudos da
// Life; aqui ficaram só os temas dela — cada um vira um card com notas (mesmo
// formato dos Aprendizados). Por dentro o dado continua sendo `estudoTemas`.
function TemasPage({ onBack }) {
  const life = useLife();
  const [topicoSel, setTopicoSel] = useState(null);
  const [novo, setNovo] = useState('');
  const [adicionando, setAdicionando] = useState(false);
  const [gerenciar, setGerenciar] = useState(false);
  const [renomeando, setRenomeando] = useState(null);   // {id, nome} no painel ⚙
  const cad = cadEstudos(life);
  const topicos = cad.dados.topicos || [];
  const topico = topicos.find(t => t.id === topicoSel);
  if (topico) return <TopicoView topico={topico} cad={cad} onBack={() => setTopicoSel(null)} />;
  const addTopico = () => { const nome = novo.trim(); if (!nome) return; const id = life.addEstudoTopico(nome); setNovo(''); setAdicionando(false); setTopicoSel(id); };
  const countNotas = (id) => (cad.dados.notas || []).filter(n => n.topicoId === id && !n.paiId).length;
  const cardStyle = (cor) => ({ background: cor + '12', border: '1px solid ' + cor + '33', borderRadius: 16, padding: '18px 16px', cursor: 'pointer', textAlign: 'left' });
  return (
    <div style={{ padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 18, padding: 0 }}>&larr; Life</button>
      <div style={{ width: 36, height: 4, background: COR_ESTUDO, borderRadius: 4, marginBottom: 12 }} />
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: '#111', margin: '0 0 4px' }}>Temas</h2>
          <p style={{ fontSize: 12.5, color: '#999', margin: '0 0 18px' }}>os assuntos que você está estudando</p>
        </div>
        {topicos.length > 0 && <button onClick={() => setGerenciar(true)} title="renomear / reordenar / apagar temas" style={{ flexShrink: 0, border: '1px solid #e2e2e2', borderRadius: 20, background: '#fff', color: '#999', cursor: 'pointer', padding: '7px 11px', fontSize: 14 }}>⚙</button>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        {topicos.map(t => {
          const n = countNotas(t.id);
          return (
            <button key={t.id} onClick={() => setTopicoSel(t.id)} style={cardStyle(COR_ESTUDO)}>
              <div style={{ width: 24, height: 4, background: COR_ESTUDO, borderRadius: 4, marginBottom: 12 }} />
              <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 15, color: '#222', fontWeight: 700, lineHeight: 1.2 }}>{t.nome}</div>
              <div style={{ fontSize: 11.5, color: '#999', marginTop: 4 }}>{n ? `${n} ${n === 1 ? 'anotação' : 'anotações'}` : 'sem anotações ainda'}</div>
            </button>
          );
        })}
      </div>

      {adicionando ? (
        <div style={{ display: 'flex', gap: 6, marginTop: 12 }}>
          <input value={novo} autoFocus onChange={e => setNovo(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addTopico(); if (e.key === 'Escape') { setAdicionando(false); setNovo(''); } }} placeholder="novo tema (ex.: Astronomia)" style={inputStyle} />
          <button onClick={addTopico} style={{ border: 'none', borderRadius: 10, background: '#111', color: '#fff', cursor: 'pointer', padding: '0 16px', fontSize: 18 }}>+</button>
        </div>
      ) : (
        <button onClick={() => setAdicionando(true)} style={{ width: '100%', marginTop: 12, padding: '11px 0', borderRadius: 11, border: '1px dashed #bbb', background: '#fff', color: '#555', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>+ novo tema</button>
      )}

      {gerenciar && (
        <div onClick={() => { setGerenciar(false); setRenomeando(null); }} style={overlay}>
          <div onClick={e => e.stopPropagation()} style={sheet}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>Gerenciar temas</h3>
              <button onClick={() => { setGerenciar(false); setRenomeando(null); }} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
            </div>
            {topicos.map((t, idx) => (
              <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 0', borderBottom: '1px solid #f3f3f3' }}>
                {renomeando?.id === t.id ? (
                  <>
                    <input value={renomeando.nome} autoFocus onChange={e => setRenomeando({ id: t.id, nome: e.target.value })}
                      onKeyDown={e => { if (e.key === 'Enter' && renomeando.nome.trim()) { life.renameEstudoTopico(t.id, renomeando.nome.trim()); setRenomeando(null); } if (e.key === 'Escape') setRenomeando(null); }}
                      style={{ ...inputStyle, flex: 1, padding: '7px 10px' }} />
                    <button onClick={() => { if (renomeando.nome.trim()) life.renameEstudoTopico(t.id, renomeando.nome.trim()); setRenomeando(null); }} style={{ border: 'none', borderRadius: 8, background: '#111', color: '#fff', cursor: 'pointer', padding: '0 12px', height: 30, fontSize: 12, fontWeight: 700 }}>ok</button>
                  </>
                ) : (
                  <>
                    <span onClick={() => setRenomeando({ id: t.id, nome: t.nome })} title="tocar pra renomear" style={{ flex: 1, fontSize: 14, color: '#222', fontWeight: 600, cursor: 'pointer' }}>{t.nome} <span style={{ color: '#ccc', fontSize: 12 }}>✎</span></span>
                    <button onClick={() => life.moveEstudoTopico(t.id, -1)} disabled={idx === 0} style={{ border: '1px solid #e2e2e2', borderRadius: 8, background: '#fff', color: idx === 0 ? '#ddd' : '#777', cursor: idx === 0 ? 'default' : 'pointer', width: 30, height: 30, fontSize: 14 }}>↑</button>
                    <button onClick={() => life.moveEstudoTopico(t.id, 1)} disabled={idx === topicos.length - 1} style={{ border: '1px solid #e2e2e2', borderRadius: 8, background: '#fff', color: idx === topicos.length - 1 ? '#ddd' : '#777', cursor: idx === topicos.length - 1 ? 'default' : 'pointer', width: 30, height: 30, fontSize: 14 }}>↓</button>
                    <button onClick={() => { if (window.confirm(`Apagar o tema "${t.nome}" e todas as suas notas?`)) life.deleteEstudoTopico(t.id); }} style={{ border: '1px solid #f0c0c0', borderRadius: 8, background: '#fff', color: '#d05050', cursor: 'pointer', padding: '0 10px', height: 30, fontSize: 12, fontWeight: 700 }}>Apagar</button>
                  </>
                )}
              </div>
            ))}
            <p style={{ fontSize: 11.5, color: '#aaa', marginTop: 12, lineHeight: 1.5 }}>Tocar no nome renomeia. ↑ ↓ reordenam. Apagar remove o tema e todas as suas notas.</p>
          </div>
        </div>
      )}
    </div>
  );
}

// ===== Estudos › Idiomas (por enquanto só o Inglês mora aqui) =====
function IdiomasPage({ onBack }) {
  const life = useLife();
  const [sec, setSec] = useState(null);
  if (sec === 'ingles') return <InglesSection onBack={() => setSec(null)} />;
  const n = (life.ingles || []).length;
  return (
    <div style={{ padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 18, padding: 0 }}>&larr; Life</button>
      <div style={{ width: 36, height: 4, background: COR_INGLES, borderRadius: 4, marginBottom: 12 }} />
      <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: '#111', margin: '0 0 18px' }}>Idiomas</h2>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <button onClick={() => setSec('ingles')} style={{ background: COR_INGLES + '12', border: '1px solid ' + COR_INGLES + '33', borderRadius: 16, padding: '18px 16px', cursor: 'pointer', textAlign: 'left' }}>
          <div style={{ width: 24, height: 4, background: COR_INGLES, borderRadius: 4, marginBottom: 12 }} />
          <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 15, color: '#222', fontWeight: 700, lineHeight: 1.2 }}>Inglês</div>
          <div style={{ fontSize: 11.5, color: '#999', marginTop: 4 }}>{n ? `${n} ${n === 1 ? 'palavra' : 'palavras'}` : 'dicionário de palavras'}</div>
        </button>
      </div>
    </div>
  );
}

// ===== Estudos › Inglês (dicionário: termo → definição, com busca) =====
const COR_INGLES = '#3f7cac';

function InglesForm({ editing, onClose }) {
  const life = useLife();
  const [termo, setTermo] = useState(editing?.termo || '');
  const [definicao, setDefinicao] = useState(editing?.definicao || '');
  const [origem, setOrigem] = useState(editing?.origem || '');
  const origens = [...new Set((life.ingles || []).map(e => e.origem).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt'));
  const podeSalvar = termo.trim().length > 0;
  const salvar = () => {
    if (!podeSalvar) return;
    const obj = { termo: termo.trim(), definicao: definicao.trim(), origem: origem.trim() || undefined };
    life.saveInglesEntry(editing?.id ? { ...obj, id: editing.id } : obj);
    onClose();
  };
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{editing ? 'Editar palavra' : 'Nova palavra'}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <label style={labelStyle}>Palavra / expressão</label>
        <input value={termo} autoFocus onChange={e => setTermo(e.target.value)} placeholder="ex.: Mirth" style={inputStyle} />
        <label style={labelStyle}>Significado</label>
        <textarea value={definicao} onChange={e => setDefinicao(e.target.value)} rows={4} placeholder="definição / tradução…" style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.55 }} />
        <label style={labelStyle}>Onde vi (opcional)</label>
        <input value={origem} onChange={e => setOrigem(e.target.value)} list="ingles-origens" placeholder="ex.: Anna Kariênina, Daffodils (poema)…" style={inputStyle} />
        <datalist id="ingles-origens">{origens.map(o => <option key={o} value={o} />)}</datalist>
        <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
          {editing && <button onClick={() => { if (window.confirm('Apagar esta palavra?')) { life.deleteInglesEntry(editing.id); onClose(); } }} style={{ border: '1px solid #f0c0c0', borderRadius: 11, background: '#fff', color: '#d05050', cursor: 'pointer', padding: '12px 16px', fontSize: 13, fontWeight: 700 }}>Apagar</button>}
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, border: 'none', borderRadius: 11, background: podeSalvar ? '#111' : '#ccc', color: '#fff', cursor: podeSalvar ? 'pointer' : 'default', padding: '12px 0', fontSize: 14, fontWeight: 700 }}>Salvar</button>
        </div>
      </div>
    </div>
  );
}

function InglesSection({ onBack }) {
  const life = useLife();
  const [q, setQ] = useState('');
  const [form, setForm] = useState(null); // null | {editing?}
  const entries = life.ingles || [];
  const norm = (s) => (s || '').toString().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const nq = norm(q.trim());
  const filtrados = entries.filter(e => !nq || norm(e.termo).includes(nq) || norm(e.definicao).includes(nq) || norm(e.origem).includes(nq));
  const lista = [...filtrados].sort((a, b) => (a.termo || '').localeCompare(b.termo || '', 'en', { sensitivity: 'base' }));
  return (
    <div style={{ padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 16, padding: 0 }}>&larr; Idiomas</button>
      <div style={{ width: 36, height: 4, background: COR_INGLES, borderRadius: 4, marginBottom: 12 }} />
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: '#111', margin: '0 0 4px' }}>Inglês</h2>
          <p style={{ fontSize: 12.5, color: '#999', margin: '0 0 14px' }}>seu dicionário · {entries.length} {entries.length === 1 ? 'palavra' : 'palavras'}</p>
        </div>
        <button onClick={() => setForm({})} title="nova palavra" style={{ flexShrink: 0, border: 'none', borderRadius: 20, background: '#111', color: '#fff', cursor: 'pointer', padding: '8px 14px', fontSize: 18, lineHeight: 1 }}>+</button>
      </div>

      <input value={q} onChange={e => setQ(e.target.value)} placeholder="buscar palavra ou significado…" style={{ ...inputStyle, marginBottom: 14 }} />

      {lista.length === 0 ? (
        <div style={{ padding: 22, borderRadius: 14, background: COR_INGLES + '0e', border: '1px dashed ' + COR_INGLES + '55', textAlign: 'center' }}>
          <p style={{ fontFamily: "'Lora', serif", fontStyle: 'italic', fontSize: 14.5, color: '#666', margin: 0 }}>{entries.length === 0 ? 'Nenhuma palavra ainda.' : 'Nada encontrado.'}</p>
        </div>
      ) : lista.map(e => (
        <div key={e.id} onClick={() => setForm({ editing: e })} style={{ borderBottom: '1px solid #f0f0f0', padding: '11px 2px', cursor: 'pointer' }}>
          <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 15.5, color: '#1a1a1a', fontWeight: 700 }}>{e.termo}</div>
          {e.definicao && <div style={{ fontSize: 13.5, color: '#555', lineHeight: 1.5, marginTop: 2, whiteSpace: 'pre-wrap' }}>{e.definicao}</div>}
          {e.origem && <span onClick={ev => { ev.stopPropagation(); setQ(e.origem); }} title="filtrar por esta origem" style={{ display: 'inline-block', marginTop: 6, fontSize: 11, color: COR_INGLES, background: COR_INGLES + '15', borderRadius: 6, padding: '2px 8px' }}>{e.origem}</span>}
        </div>
      ))}

      {form && <InglesForm editing={form.editing} onClose={() => setForm(null)} />}
    </div>
  );
}

// ===== Estudos › Reportagens (as matérias da piauí, edição por edição) =====
// As edições ela lê no Kindle; aqui ela escolhe e acompanha. O catálogo entra
// pela planilha que ela me manda (eu cadastro); na tela ela só marca: ☆ quero
// ler, ✓ li, ♡ favorita (depois de lida) e, tocando na matéria, um comentário.
// Toda matéria tem o selo do tipo (Reportagem, Esquina, Outro) e dá pra filtrar
// por ele.
const COR_REPORT = '#b5523b';
const TIPOS_REPORT = [
  { id: 'reportagem', label: 'Reportagem', filtro: 'Reportagens', cor: '#3f6fb5' },
  { id: 'esquina', label: 'Esquina', filtro: 'Esquina', cor: '#b8860b' },
  { id: 'outro', label: 'Outro', filtro: 'Outros', cor: '#8a8a8a' },
];
const tipoReport = (id) => TIPOS_REPORT.find(t => t.id === id) || TIPOS_REPORT[0];
const ORDEM_TIPO_REPORT = { reportagem: 0, esquina: 1, outro: 2 };
const hojeISO = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
function SeloTipo({ tipo }) {
  const t = tipoReport(tipo);
  return <span style={{ fontSize: 10, fontWeight: 700, color: t.cor, background: t.cor + '18', borderRadius: 5, padding: '2px 6px', letterSpacing: 0.3 }}>{t.label}</span>;
}

// Os dois botões da matéria. Antes de ler: ☆ quero ler + ✓. Depois de ler, a
// estrela (que já cumpriu o papel) dá lugar ao ♡ favorita, no mesmo lugar.
// Desmarcar o ✓ não apaga o ♥ — só esconde; marcou de novo, ele volta.
const COR_FAV = '#d6336c';
function MarcasReportagem({ m, marca, grande }) {
  const life = useLife();
  const tam = grande ? 40 : 32;
  const base = { width: tam, height: tam, borderRadius: '50%', cursor: 'pointer', fontSize: grande ? 18 : 15, lineHeight: 1, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' };
  return (
    <>
      {marca.lida ? (
        <button onClick={() => life.marcarReportagem(m.id, { favorita: !marca.favorita })} title={marca.favorita ? 'tirar das favoritas' : 'favorita'}
          style={{ ...base, border: '1px solid ' + (marca.favorita ? COR_FAV : '#e2e2e2'), background: marca.favorita ? '#fde8ef' : '#fff', color: marca.favorita ? COR_FAV : '#bbb' }}>{marca.favorita ? '♥' : '♡'}</button>
      ) : (
        <button onClick={() => life.marcarReportagem(m.id, { quero: !marca.quero })} title={marca.quero ? 'tirar de "quero ler"' : 'quero ler'}
          style={{ ...base, border: '1px solid ' + (marca.quero ? '#e0a800' : '#e2e2e2'), background: marca.quero ? '#fff6d6' : '#fff', color: marca.quero ? '#d49b00' : '#bbb' }}>{marca.quero ? '★' : '☆'}</button>
      )}
      <button onClick={() => life.marcarReportagem(m.id, { lida: !marca.lida, lidaEm: marca.lida ? undefined : hojeISO() })} title={marca.lida ? 'desmarcar "já li"' : 'já li'}
        style={{ ...base, border: '1px solid ' + (marca.lida ? '#2e9e5b' : '#e2e2e2'), background: marca.lida ? '#2e9e5b' : '#fff', color: marca.lida ? '#fff' : '#ccc', fontWeight: 700 }}>✓</button>
    </>
  );
}

// Tocar na matéria: ela inteira + ☆ ✓ + o comentário. O comentário grava ao
// tocar em Salvar E ao fechar de qualquer jeito — texto escrito não se perde.
function ReportagemSheet({ m, mes, onClose }) {
  const life = useLife();
  const marca = life.reportagensMarcas?.[m.id] || {};
  const [texto, setTexto] = useState(marca.comentario || '');
  const fechar = () => {
    if (texto.trim() !== (marca.comentario || '')) life.marcarReportagem(m.id, { comentario: texto.trim() });
    onClose();
  };
  const t = tipoReport(m.tipo);
  return (
    <div onClick={fechar} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <span style={{ fontSize: 11.5, color: '#999' }}>piauí {m.ed}{mes ? ` · ${mes}` : ''}</span>
          <button onClick={fechar} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}>
          <SeloTipo tipo={m.tipo} />
          {m.chapeu && m.chapeu !== 'esquina' && <span style={{ fontSize: 10.5, color: '#999', textTransform: 'uppercase', letterSpacing: 0.5 }}>{m.chapeu}</span>}
        </div>
        <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 21, color: '#111', margin: '0 0 6px', lineHeight: 1.25 }}>{m.titulo}</h3>
        {m.linha && <p style={{ fontSize: 14, color: '#555', lineHeight: 1.5, margin: '0 0 4px' }}>{m.linha}</p>}
        {m.autor && <p style={{ fontSize: 12.5, color: '#999', margin: 0 }}>{m.autor}</p>}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 16 }}>
          <MarcasReportagem m={m} marca={marca} grande />
          <span style={{ fontSize: 12.5, color: '#888' }}>
            {marca.lida
              ? (marca.favorita ? 'já li · favorita' : 'já li · toque no ♡ se gostou muito')
              : marca.quero ? 'quero ler' : 'marque ☆ se quer ler, ✓ quando ler'}
          </span>
        </div>
        <label style={labelStyle}>O que achei</label>
        <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={5} placeholder="um comentário, uma frase que ficou, o que for…" style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.55 }} />
        <button onClick={fechar} style={{ width: '100%', marginTop: 14, border: 'none', borderRadius: 11, background: '#111', color: '#fff', cursor: 'pointer', padding: '12px 0', fontSize: 14, fontWeight: 700 }}>Salvar e fechar</button>
      </div>
    </div>
  );
}

export function ReportagensSection({ onBack, backLabel = 'Explorar' }) {
  const life = useLife();
  const edicoes = life.reportagens?.edicoes || [];
  const materias = life.reportagens?.materias || [];
  const marcas = life.reportagensMarcas || {};
  const [tipo, setTipo] = useState('todos');
  // `vista`: null = tudo, por edição | 'quero' = ★ ainda não lidas | 'lidas' =
  // ✓ | 'favoritas' = ♥ (entre as lidas). Uma de cada vez; nelas as edições vêm
  // abertas e juntas.
  const [vista, setVista] = useState(null);
  const junta = !!vista;   // edições abertas e juntas, sem abrir/fechar
  const [abertas, setAbertas] = useState(() => new Set(edicoes[0] ? [edicoes[0].n] : []));
  const [aberta, setAberta] = useState(null);   // matéria no painel de comentário
  const quero = (m) => marcas[m.id]?.quero && !marcas[m.id]?.lida;
  const lida = (m) => !!marcas[m.id]?.lida;
  const favorita = (m) => marcas[m.id]?.favorita && marcas[m.id]?.lida;
  const VISTAS = {
    quero: { label: '★ Quero ler', cor: '#d49b00', fundo: '#fff6d6', borda: '#e0c060', texto: '#886a10', f: quero,
      vazio: 'Toque na ☆ de uma matéria e ela aparece aqui, junto com as das outras edições.' },
    lidas: { label: '✓ Lidas', cor: '#2e9e5b', fundo: '#e9f6ee', borda: '#8fcfa8', texto: '#2a6b44', f: lida,
      vazio: 'Toque no ✓ de uma matéria quando terminar de ler e ela aparece aqui.' },
    favoritas: { label: '♥ Favoritas', cor: COR_FAV, fundo: '#fde8ef', borda: '#f0a3bd', texto: '#9c2350', f: favorita,
      vazio: 'Depois de marcar ✓, a estrela vira ♡. Toque nele nas que você mais gostou e elas aparecem aqui.' },
  };
  const passa = (m) => (tipo === 'todos' || m.tipo === tipo) && (!vista || VISTAS[vista].f(m));
  const lidas = materias.filter(lida).length;
  const alternar = (n) => setAbertas(s => { const nx = new Set(s); if (nx.has(n)) nx.delete(n); else nx.add(n); return nx; });
  const chip = (ativo, cor) => ({ border: '1px solid ' + (ativo ? cor : '#e2e2e2'), background: ativo ? cor : '#fff', color: ativo ? '#fff' : '#666', borderRadius: 20, padding: '6px 12px', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' });
  const mesDe = (ed) => edicoes.find(e => e.n === ed)?.mes;
  const blocos = edicoes.map(e => {
    const daEd = materias.filter(m => m.ed === e.n);
    const itens = daEd.filter(passa).sort((a, b) => ORDEM_TIPO_REPORT[a.tipo] - ORDEM_TIPO_REPORT[b.tipo]);
    return { e, daEd, itens };
  }).filter(b => !junta || b.itens.length);

  return (
    <div style={{ padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 16, padding: 0 }}>&larr; {backLabel}</button>
      <div style={{ width: 36, height: 4, background: COR_REPORT, borderRadius: 4, marginBottom: 12 }} />
      <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: '#111', margin: '0 0 4px' }}>Reportagens</h2>
      <p style={{ fontSize: 12.5, color: '#999', margin: '0 0 14px' }}>
        {materias.length ? `piauí · ${edicoes.length} ${edicoes.length === 1 ? 'edição' : 'edições'} · ✓ ${lidas} de ${materias.length} lidas` : 'as matérias da piauí'}
      </p>

      {materias.length === 0 ? (
        <div style={{ padding: 22, borderRadius: 14, background: COR_REPORT + '0e', border: '1px dashed ' + COR_REPORT + '55', textAlign: 'center' }}>
          <p style={{ fontFamily: "'Lora', serif", fontStyle: 'italic', fontSize: 14.5, color: '#666', margin: 0 }}>As matérias ainda estão chegando.</p>
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4, marginBottom: 8 }}>
            <button onClick={() => setTipo('todos')} style={chip(tipo === 'todos', '#111')}>Tudo</button>
            {TIPOS_REPORT.map(t => <button key={t.id} onClick={() => setTipo(t.id)} style={chip(tipo === t.id, t.cor)}>{t.filtro}</button>)}
          </div>
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4, marginBottom: 12 }}>
            {Object.entries(VISTAS).map(([id, v]) => {
              const n = materias.filter(v.f).length;
              return <button key={id} onClick={() => setVista(x => x === id ? null : id)} style={chip(vista === id, v.cor)}>{v.label}{n ? ` (${n})` : ''}</button>;
            })}
          </div>

          {vista && blocos.length === 0 && (
            <div style={{ padding: 18, borderRadius: 14, background: VISTAS[vista].fundo, border: '1px dashed ' + VISTAS[vista].borda, textAlign: 'center', fontSize: 13.5, color: VISTAS[vista].texto, lineHeight: 1.5 }}>
              Nenhuma ainda{tipo !== 'todos' ? ' deste tipo' : ''}. {VISTAS[vista].vazio}
            </div>
          )}

          {blocos.map(({ e, daEd, itens }) => {
            const aberto = junta || abertas.has(e.n);
            const lidasEd = daEd.filter(lida).length;
            const queroEd = daEd.filter(quero).length;
            const favEd = daEd.filter(favorita).length;
            return (
              <div key={e.n} style={{ marginBottom: 8, border: '1px solid #eee', borderRadius: 14, background: '#fff', overflow: 'hidden' }}>
                <button onClick={() => !junta && alternar(e.n)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '13px 14px', background: 'none', border: 'none', cursor: junta ? 'default' : 'pointer', textAlign: 'left' }}>
                  <span style={{ fontFamily: "'Playfair Display', serif", fontSize: 20, fontWeight: 700, color: COR_REPORT, minWidth: 40 }}>{e.n}</span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 14, color: '#222', fontWeight: 600 }}>{e.mes}</span>
                    <span style={{ display: 'block', fontSize: 11.5, color: '#999', marginTop: 2 }}>
                      ✓ {lidasEd} de {daEd.length} lidas{queroEd ? ` · ★ ${queroEd}` : ''}{favEd ? ` · ♥ ${favEd}` : ''}
                    </span>
                  </span>
                  {!junta && <span style={{ color: '#bbb', fontSize: 13 }}>{aberto ? '▲' : '▼'}</span>}
                </button>
                {aberto && (
                  <div style={{ padding: '0 14px 4px', borderTop: '1px solid #f3f3f3' }}>
                    {itens.length === 0 && <p style={{ fontSize: 12.5, color: '#aaa', margin: '12px 0' }}>Nada deste tipo nesta edição.</p>}
                    {itens.map((m, i) => {
                      const mc = marcas[m.id] || {};
                      return (
                        <div key={m.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '12px 0', borderBottom: i === itens.length - 1 ? 'none' : '1px solid #f3f3f3' }}>
                          <div onClick={() => setAberta(m)} style={{ flex: 1, minWidth: 0, cursor: 'pointer', opacity: mc.lida && !vista ? 0.5 : 1 }}>
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
                              <SeloTipo tipo={m.tipo} />
                              {m.chapeu && m.chapeu !== 'esquina' && <span style={{ fontSize: 10.5, color: '#999', textTransform: 'uppercase', letterSpacing: 0.5 }}>{m.chapeu}</span>}
                            </div>
                            <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 15.5, fontWeight: 700, color: '#1a1a1a', lineHeight: 1.25 }}>{m.titulo}</div>
                            {m.linha && <div style={{ fontSize: 13, color: '#666', lineHeight: 1.45, marginTop: 3 }}>{m.linha}</div>}
                            {m.autor && <div style={{ fontSize: 11.5, color: '#999', marginTop: 4 }}>{m.autor}</div>}
                            {mc.comentario && <div style={{ fontFamily: "'Lora', serif", fontStyle: 'italic', fontSize: 13, color: '#555', lineHeight: 1.5, marginTop: 7, borderLeft: '2px solid ' + COR_REPORT + '66', paddingLeft: 9, whiteSpace: 'pre-wrap' }}>{mc.comentario}</div>}
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
                            <MarcasReportagem m={m} marca={mc} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}

      {aberta && <ReportagemSheet m={aberta} mes={mesDe(aberta.ed)} onClose={() => setAberta(null)} />}
    </div>
  );
}

// ===== Legendas (frases salvas pra reusar; grupos livres + Gerais) =====
const COR_LEG = '#c2548f';
function copiarTexto(t) {
  try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t); return true; } } catch (e) { /* fallback abaixo */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
    return true;
  } catch (e) { return false; }
}

function LegendaForm({ grupoId, editing, onClose }) {
  const life = useLife();
  const [titulo, setTitulo] = useState(editing?.titulo || '');
  const [texto, setTexto] = useState(editing?.texto || '');
  const podeSalvar = titulo.trim().length > 0 || texto.trim().length > 0;
  const salvar = () => {
    if (!podeSalvar) return;
    const obj = { titulo: titulo.trim() || undefined, texto: texto.trim() || undefined };
    life.saveLegenda(grupoId, editing?.id ? { ...obj, id: editing.id } : obj);
    onClose();
  };
  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={e => e.stopPropagation()} style={sheet}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>{editing ? 'Editar legenda' : 'Nova legenda'}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
        </div>
        <label style={labelStyle}>Título</label>
        <input value={titulo} autoFocus onChange={e => setTitulo(e.target.value)} placeholder="ex.: pôr do sol na praia" style={inputStyle} />
        <label style={labelStyle}>Legenda</label>
        <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={5} placeholder="o texto da legenda…" style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.55 }} />
        <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
          {editing && <button onClick={() => { if (window.confirm('Apagar esta legenda?')) { life.deleteLegenda(grupoId, editing.id); onClose(); } }} style={{ border: '1px solid #f0c0c0', borderRadius: 11, background: '#fff', color: '#d05050', cursor: 'pointer', padding: '12px 16px', fontSize: 13, fontWeight: 700 }}>Apagar</button>}
          <button onClick={salvar} disabled={!podeSalvar} style={{ flex: 1, border: 'none', borderRadius: 11, background: podeSalvar ? '#111' : '#ccc', color: '#fff', cursor: podeSalvar ? 'pointer' : 'default', padding: '12px 0', fontSize: 14, fontWeight: 700 }}>Salvar</button>
        </div>
      </div>
    </div>
  );
}

function LegendaGrupoView({ grupo, onBack }) {
  const life = useLife();
  const [form, setForm] = useState(null); // null | {editing?}
  const [copiado, setCopiado] = useState(null); // id da legenda copiada
  const itens = grupo.itens || [];
  const copiar = (it) => { const t = it.texto || it.titulo || ''; if (t && copiarTexto(t)) { setCopiado(it.id); setTimeout(() => setCopiado(c => c === it.id ? null : c), 1500); } };
  return (
    <div style={{ padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 16, padding: 0 }}>&larr; Legendas</button>
      <div style={{ width: 36, height: 4, background: COR_LEG, borderRadius: 4, marginBottom: 12 }} />
      <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 25, color: '#111', margin: '0 0 4px' }}>{grupo.nome}</h2>
      <p style={{ fontSize: 12, color: '#aaa', margin: '0 0 16px' }}>toque numa legenda para copiar · ✎ edita</p>

      {itens.length === 0 ? (
        <div style={{ padding: 22, borderRadius: 14, background: COR_LEG + '0e', border: '1px dashed ' + COR_LEG + '55', textAlign: 'center' }}>
          <p style={{ fontFamily: "'Lora', serif", fontStyle: 'italic', fontSize: 14.5, color: '#666', margin: 0 }}>Nenhuma legenda ainda.</p>
        </div>
      ) : itens.map(it => (
        <div key={it.id} onClick={() => copiar(it)} style={{ position: 'relative', border: '1px solid #ececec', borderRadius: 14, background: '#fff', padding: '13px 15px', marginBottom: 10, cursor: 'pointer' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ flex: 1 }}>
              {it.titulo && <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 15, color: '#1a1a1a', fontWeight: 700, marginBottom: it.texto ? 4 : 0 }}>{it.titulo}</div>}
              {it.texto && <div style={{ fontSize: 14, color: '#3a3a3a', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{it.texto}</div>}
            </div>
            <button onClick={e => { e.stopPropagation(); setForm({ editing: it }); }} title="editar" style={{ flexShrink: 0, border: '1px solid #e2e2e2', borderRadius: 16, background: '#fff', color: '#999', cursor: 'pointer', padding: '5px 9px', fontSize: 13 }}>✎</button>
          </div>
          {copiado === it.id && <span style={{ position: 'absolute', bottom: 8, right: 12, fontSize: 11, fontWeight: 700, color: COR_LEG }}>copiado ✓</span>}
        </div>
      ))}

      <button onClick={() => setForm({})} style={{ width: '100%', marginTop: 4, padding: '11px 0', borderRadius: 11, border: '1px dashed #bbb', background: '#fff', color: '#555', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>+ legenda</button>

      {form && <LegendaForm grupoId={grupo.id} editing={form.editing} onClose={() => setForm(null)} />}
    </div>
  );
}

function LegendasSection({ onBack }) {
  const life = useLife();
  const [sel, setSel] = useState(null);
  const [novo, setNovo] = useState('');
  const [adicionando, setAdicionando] = useState(false);
  const [gerenciar, setGerenciar] = useState(false);
  const grupos = life.legendas || [];
  const grupo = grupos.find(g => g.id === sel);
  if (grupo) return <LegendaGrupoView grupo={grupo} onBack={() => setSel(null)} />;
  const addGrupo = () => { const nome = novo.trim(); if (!nome) return; const id = life.addLegGrupo(nome); setNovo(''); setAdicionando(false); setSel(id); };
  return (
    <div style={{ padding: '24px 20px 90px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 18, padding: 0 }}>&larr; Life</button>
      <div style={{ width: 36, height: 4, background: COR_LEG, borderRadius: 4, marginBottom: 12 }} />
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: '#111', margin: '0 0 4px' }}>Legendas</h2>
          <p style={{ fontSize: 12.5, color: '#999', margin: '0 0 18px' }}>frases salvas pra reusar — por tema</p>
        </div>
        {grupos.length > 0 && <button onClick={() => setGerenciar(true)} title="renomear / reordenar grupos" style={{ flexShrink: 0, border: '1px solid #e2e2e2', borderRadius: 20, background: '#fff', color: '#999', cursor: 'pointer', padding: '7px 11px', fontSize: 14 }}>⚙</button>}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        {grupos.map(g => {
          const n = (g.itens || []).length;
          return (
            <button key={g.id} onClick={() => setSel(g.id)} style={{ background: COR_LEG + '12', border: '1px solid ' + COR_LEG + '33', borderRadius: 16, padding: '18px 16px', cursor: 'pointer', textAlign: 'left' }}>
              <div style={{ width: 24, height: 4, background: COR_LEG, borderRadius: 4, marginBottom: 12 }} />
              <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 15, color: '#222', fontWeight: 700, lineHeight: 1.2 }}>{g.nome}</div>
              <div style={{ fontSize: 11.5, color: '#999', marginTop: 3 }}>{n} {n === 1 ? 'legenda' : 'legendas'}</div>
            </button>
          );
        })}
      </div>

      {adicionando ? (
        <div style={{ display: 'flex', gap: 6, marginTop: 12 }}>
          <input value={novo} autoFocus onChange={e => setNovo(e.target.value)} onKeyDown={e => e.key === 'Enter' && addGrupo()} placeholder="novo grupo (ex.: Madrid)" style={inputStyle} />
          <button onClick={addGrupo} style={{ border: 'none', borderRadius: 10, background: '#111', color: '#fff', cursor: 'pointer', padding: '0 16px', fontSize: 18 }}>+</button>
        </div>
      ) : (
        <button onClick={() => setAdicionando(true)} style={{ width: '100%', marginTop: 12, padding: '11px 0', borderRadius: 11, border: '1px dashed #bbb', background: '#fff', color: '#555', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>+ novo grupo</button>
      )}

      {gerenciar && (
        <div onClick={() => setGerenciar(false)} style={overlay}>
          <div onClick={e => e.stopPropagation()} style={sheet}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, color: '#111', margin: 0 }}>Gerenciar grupos</h3>
              <button onClick={() => setGerenciar(false)} style={{ background: 'none', border: 'none', fontSize: 24, color: '#aaa', cursor: 'pointer' }}>×</button>
            </div>
            {grupos.map((g, idx) => (
              <div key={g.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 0', borderBottom: '1px solid #f3f3f3' }}>
                <input value={g.nome} onChange={e => life.renameLegGrupo(g.id, e.target.value)} style={{ ...inputStyle, flex: 1, padding: '8px 10px' }} />
                <button onClick={() => life.moveLegGrupo(g.id, -1)} disabled={idx === 0} style={{ border: '1px solid #e2e2e2', borderRadius: 8, background: '#fff', color: idx === 0 ? '#ddd' : '#777', cursor: idx === 0 ? 'default' : 'pointer', width: 30, height: 30, fontSize: 14 }}>↑</button>
                <button onClick={() => life.moveLegGrupo(g.id, 1)} disabled={idx === grupos.length - 1} style={{ border: '1px solid #e2e2e2', borderRadius: 8, background: '#fff', color: idx === grupos.length - 1 ? '#ddd' : '#777', cursor: idx === grupos.length - 1 ? 'default' : 'pointer', width: 30, height: 30, fontSize: 14 }}>↓</button>
                <button onClick={() => { if (window.confirm(`Apagar o grupo "${g.nome}" e todas as suas legendas?`)) life.deleteLegGrupo(g.id); }} style={{ border: '1px solid #f0c0c0', borderRadius: 8, background: '#fff', color: '#d05050', cursor: 'pointer', padding: '0 10px', height: 30, fontSize: 12, fontWeight: 700 }}>Apagar</button>
              </div>
            ))}
            <p style={{ fontSize: 11.5, color: '#aaa', marginTop: 12, lineHeight: 1.5 }}>Edite o nome no campo · ↑ ↓ reordena · Apagar remove o grupo e suas legendas.</p>
          </div>
        </div>
      )}
    </div>
  );
}

function SubPlaceholder({ secao, onBack }) {
  return (
    <div style={{ padding: '24px 20px 80px', maxWidth: 620, margin: '0 auto' }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: 13, marginBottom: 22, padding: 0 }}>&larr; Life</button>
      <div style={{ width: 36, height: 4, background: secao.cor, borderRadius: 4, marginBottom: 14 }} />
      <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: '#111', margin: '0 0 10px' }}>{secao.label}</h2>
      <p style={{ fontSize: 14, color: '#888', lineHeight: 1.6 }}>{secao.desc}.</p>
      <div style={{ marginTop: 28, padding: 24, borderRadius: 16, background: secao.cor + '12', border: '1px dashed ' + secao.cor + '55', textAlign: 'center' }}>
        <p style={{ fontFamily: "'Lora', serif", fontStyle: 'italic', fontSize: 16, color: '#555', margin: 0 }}>Em construção.</p>
        <p style={{ fontSize: 13, color: '#999', marginTop: 8, lineHeight: 1.6 }}>Vamos desenhar esta seção juntas — me diz como você imagina e eu construo.</p>
      </div>
    </div>
  );
}

// ---- Aba "Seus dados" ----
// Escrita em português de gente, não de programador (ago/2026: a Mari disse que
// nunca entendeu esta tela). Regras que valem pra qualquer mexida aqui:
//   · nada de "seção", "rev", "backup", "life", "saved", "restaurar";
//   · toda ação diz o que vai acontecer ANTES de acontecer;
//   · nenhuma mecânica nova — é a mesma coisa de sempre, com outras palavras.
const ONDE = [
  { id: 'life',       label: 'Anotações e listas', pista: 'terapia, estudos, compras, viagens, leituras' },
  { id: 'calendario', label: 'Calendário',         pista: 'eventos, tarefas, humor, diário, exercícios' },
  { id: 'saved',      label: 'Salvos',             pista: 'frases e cards que você guardou' },
];

// "hoje às 14:32" / "ontem às 9:10" / "8 de agosto às 14:32"
const MESES_TXT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
function quandoTxt(ts) {
  if (!ts) return 'sem data';
  const d = new Date(ts);
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const dia = new Date(d); dia.setHours(0, 0, 0, 0);
  const difDias = Math.round((hoje - dia) / 86400000);
  const hora = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (difDias === 0) return `hoje às ${hora}`;
  if (difDias === 1) return `ontem às ${hora}`;
  return `${d.getDate()} de ${MESES_TXT[d.getMonth()]} às ${hora}`;
}

// O que tem dentro de uma cópia, contado do jeito que ela enxerga.
function oQueTem(onde, v) {
  if (v == null) return 'vazia';
  if (Array.isArray(v)) return `${v.length} itens salvos`;
  const n = (x) => (Array.isArray(x) ? x.length : (x && typeof x === 'object' ? Object.keys(x).length : 0));
  if (onde === 'calendario') {
    return [`${n(v.events)} eventos`, `${n(v.tasks)} tarefas`, `${n(v.exercicios)} exercícios`, `${n(v.diary)} dias de diário`].join(' · ');
  }
  if (onde === 'life') {
    const ap = n((v.aprendizados || {}).notas), es = n((v.estudoTemas || {}).notas);
    return [`${ap} anotações (com as de terapia)`, `${es} anotações de estudo`, `${n(v.leituras)} leituras`, `${n(v.viagensFuturas)} viagens`].join(' · ');
  }
  return `${Object.keys(v).length} campos`;
}

const btnGrande = {
  flex: 1, minWidth: 0, padding: '13px 12px', borderRadius: 12, border: '1px solid #e2e2e2',
  background: '#fff', color: '#333', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
};
const btnPeq = { border: '1px solid #e2e2e2', borderRadius: 9, background: '#fff', color: '#666', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', padding: '6px 11px', flexShrink: 0, fontFamily: 'inherit' };

function SeusDados() {
  return (
    <div>
      <p style={{ fontSize: 13.5, color: '#555', lineHeight: 1.65, margin: '0 0 20px' }}>
        Tudo que você escreve fica guardado em <b>três lugares ao mesmo tempo</b>: neste aparelho,
        na nuvem, e numa pilha de cópias antigas que o app tira sozinho. Esta tela é só pra quando
        alguma coisa der errado — no dia a dia você não precisa dela.
      </p>
      <BaixarCopia />
      <TrazerDeVolta />
      <SumiuAlgo />
      <CopiasNoAparelho />
    </div>
  );
}

// 2) O caminho de volta do arquivo "Tudo (.json)". Até ago/2026 ele não existia:
// ela conseguia baixar e NÃO conseguia devolver — dependia de mim pra isso, o que
// tornava o backup meio inútil justo no dia em que fizesse falta.
// Passo a passo de propósito: escolher o arquivo → VER o que tem dentro → só então
// trocar. Nada acontece antes de ela ler o que vai entrar.
function TrazerDeVolta() {
  const life = useLife();
  const cal = useCalendar();
  const saved = useSaved();
  const inputRef = useRef(null);
  const [arquivo, setArquivo] = useState(null);   // { nome, doc, resumo[] }
  const [erro, setErro] = useState('');
  const [estado, setEstado] = useState('');       // '' | 'trocando' | 'pronto' | 'falhou'

  const escolher = (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setErro(''); setArquivo(null); setEstado('');
    const leitor = new FileReader();
    leitor.onload = () => {
      let doc;
      try { doc = JSON.parse(String(leitor.result || '')); }
      catch { setErro('Este arquivo não é um backup do Diagonal (não consegui ler).'); return; }
      if (!doc || typeof doc !== 'object' || (!doc.life && !doc.calendario && !doc.saved)) {
        setErro('Este arquivo não é um backup do Diagonal. Procure o que começa com "diagonal-backup".');
        return;
      }
      const resumo = [];
      if (doc.life) resumo.push(['Anotações e listas', oQueTem('life', doc.life)]);
      if (doc.calendario) resumo.push(['Calendário', oQueTem('calendario', doc.calendario)]);
      if (Array.isArray(doc.saved)) resumo.push(['Salvos', `${doc.saved.length} itens`]);
      setArquivo({ nome: f.name, doc, resumo, quando: doc._exportadoEm });
    };
    leitor.onerror = () => setErro('Não consegui abrir o arquivo.');
    leitor.readAsText(f);
  };

  const trocar = async () => {
    if (!window.confirm('Trocar TUDO que está no app pelo que tem neste arquivo?\n\nO que está agora vai pra "cópias que ficaram neste aparelho" antes — dá pra desfazer.')) return;
    setEstado('trocando');
    const d = arquivo.doc;
    const oks = [];
    if (d.life) oks.push(await life.trocarTudo(d.life));
    if (d.calendario) oks.push(await cal.trocarTudo(d.calendario));
    if (Array.isArray(d.saved)) oks.push(await saved.trocarTudo(d.saved));
    setEstado(oks.every(Boolean) ? 'pronto' : 'falhou');
  };

  return (
    <div style={{ marginTop: 26, paddingTop: 20, borderTop: '1px solid #eee' }}>
      <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 17, color: '#111', margin: '0 0 4px' }}>Trazer meu arquivo de volta</h3>
      <p style={{ fontSize: 12.5, color: '#999', margin: '0 0 12px', lineHeight: 1.6 }}>
        Se um dia der tudo errado, é por aqui que você volta: escolha o arquivo <b>diagonal-backup</b> que
        baixou, veja o que tem dentro e só então troque.
      </p>
      <button onClick={() => inputRef.current && inputRef.current.click()} style={{ ...btnPeq, width: '100%', padding: '11px 0', fontSize: 13 }}>
        Escolher o arquivo…
      </button>
      <input ref={inputRef} type="file" accept=".json,application/json" onChange={escolher} style={{ display: 'none' }} />
      {erro && <p style={{ fontSize: 12, color: '#c0392b', margin: '10px 0 0', lineHeight: 1.5 }}>{erro}</p>}
      {arquivo && estado !== 'pronto' && (
        <div style={{ marginTop: 12, background: '#fff', border: '1px solid #e2e2e2', borderRadius: 12, padding: '13px 15px' }}>
          <div style={{ fontSize: 12.5, color: '#444', fontWeight: 700, wordBreak: 'break-all' }}>{arquivo.nome}</div>
          {arquivo.quando && <div style={{ fontSize: 11.5, color: '#aaa', marginTop: 2 }}>baixado em {quandoTxt(Date.parse(arquivo.quando))}</div>}
          <div style={{ marginTop: 10 }}>
            {arquivo.resumo.map(([titulo, txt]) => (
              <div key={titulo} style={{ fontSize: 12, color: '#666', lineHeight: 1.55, marginBottom: 4 }}>
                <b style={{ color: '#444' }}>{titulo}:</b> {txt}
              </div>
            ))}
          </div>
          <button onClick={trocar} disabled={estado === 'trocando'} style={{
            width: '100%', marginTop: 12, padding: '11px 0', borderRadius: 11, border: '1px solid #f0c0c0',
            background: '#fff', color: '#d05050', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
          }}>{estado === 'trocando' ? 'trocando…' : 'Trocar tudo por este arquivo'}</button>
          {estado === 'falhou' && <p style={{ fontSize: 12, color: '#c0392b', margin: '9px 0 0', lineHeight: 1.5 }}>Entrou neste aparelho, mas não consegui confirmar na nuvem. Aperte o botão <b>Salvar</b> e confira.</p>}
        </div>
      )}
      {estado === 'pronto' && (
        <p style={{ fontSize: 12.5, color: '#1a7a4f', margin: '10px 0 0', lineHeight: 1.6 }}>
          ✓ Pronto, voltou. Agora <b>recarregue o app</b> (e os outros aparelhos).
        </p>
      )}
    </div>
  );
}

// 1) Levar os dados embora (arquivos montados aqui no aparelho — ver exportar.js).
function BaixarCopia() {
  const life = useLife();
  const cal = useCalendar();
  const saved = useSaved();
  const [feito, setFeito] = useState(null);
  const marcar = (q) => { setFeito(q); setTimeout(() => setFeito(null), 4000); };
  // Pro TEXTO, usa os valores JÁ RESOLVIDOS do store (e não o documento cru): uma
  // parte que ainda esteja no padrão, por nunca ter sido editada, não existe em
  // `data` e sumiria do arquivo. A cópia completa leva o documento cru — é ele que
  // representa o que está na nuvem e permite voltar tudo.
  const paraTexto = () => ({
    ...life.data,
    planos: life.planos, aprendizados: life.aprendizados, estudoTemas: life.estudoTemas,
    leituras: life.leituras, legendas: life.legendas, acompLeituras: life.acompLeituras,
    ingles: life.ingles, viagensFuturas: life.viagensFuturas,
  });
  return (
    <div>
      <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 17, color: '#111', margin: '0 0 4px' }}>Guardar uma cópia com você</h3>
      <p style={{ fontSize: 12.5, color: '#999', margin: '0 0 12px', lineHeight: 1.6 }}>
        Os arquivos são montados aqui no seu aparelho e são seus. Nada é enviado pra ninguém.
      </p>
      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={() => { exportarJSON(life.data, cal.data, saved.items); marcar('tudo'); }} style={btnGrande}>
          ⤓ Tudo
          <span style={{ display: 'block', fontSize: 11, fontWeight: 400, color: '#999', marginTop: 3 }}>o arquivo que traz tudo de volta</span>
        </button>
        <button onClick={() => { exportarTexto(paraTexto(), cal.data); marcar('textos'); }} style={btnGrande}>
          ⤓ Só os textos
          <span style={{ display: 'block', fontSize: 11, fontWeight: 400, color: '#999', marginTop: 3 }}>pra ler ou abrir no Word</span>
        </button>
      </div>
      {feito && (
        <p style={{ fontSize: 12, color: '#1a7a4f', margin: '9px 0 0', lineHeight: 1.6 }}>
          Pronto, baixou. Está na pasta de downloads do seu aparelho.
        </p>
      )}
    </div>
  );
}

// 2) As 20 últimas cópias que o servidor guarda sozinho, antes de cada gravação.
function SumiuAlgo() {
  const [onde, setOnde] = useState('life');
  const [lista, setLista] = useState(null);      // null = ainda não procurou
  const [procurando, setProcurando] = useState(false);
  const [conteudo, setConteudo] = useState({});  // i -> { resumo, v }
  const [aviso, setAviso] = useState('');
  const ondeAtual = ONDE.find(o => o.id === onde);

  const procurar = async (id, manterAviso) => {
    setProcurando(true); setConteudo({});
    if (!manterAviso) setAviso('');
    setLista(await listarBackups(id));
    setProcurando(false);
  };
  const espiar = async (i) => {
    setAviso('');
    const b = await lerBackup(onde, i);
    if (!b) { setAviso('não consegui abrir esta cópia. Tente de novo daqui a pouco.'); return; }
    setConteudo(c => ({ ...c, [i]: { resumo: oQueTem(onde, b.v), v: b.v } }));
  };
  const baixar = (i) => {
    const d = conteudo[i]; if (!d) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(d.v, null, 2)], { type: 'application/json;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `diagonal-copia-${onde}-${i}.json`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };
  const voltarPara = async (i) => {
    const d = conteudo[i];
    if (!window.confirm(`Voltar ${ondeAtual.label.toLowerCase()} para esta cópia?\n\n${d ? d.resumo : ''}\n\nO que está no ar agora também vira uma cópia — dá pra desfazer.`)) return;
    setAviso('voltando…');
    const ok = await restaurarBackup(onde, i);
    if (ok) await procurar(onde, true);
    setAviso(ok ? '✓ pronto. Agora recarregue o app (e os outros aparelhos) pra ver de volta.' : 'não consegui. Tente de novo daqui a pouco.');
  };

  return (
    <div style={{ marginTop: 26, paddingTop: 20, borderTop: '1px solid #eee' }}>
      <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 17, color: '#111', margin: '0 0 4px' }}>Sumiu alguma coisa?</h3>
      <p style={{ fontSize: 12.5, color: '#999', margin: '0 0 12px', lineHeight: 1.6 }}>
        O app guarda sozinho as <b>20 últimas versões</b> de cada parte. Escolha onde estava o que sumiu,
        espie o que tem dentro de cada uma e volte pra que estiver certa.
      </p>
      <div style={{ display: 'flex', gap: 6, marginBottom: 6, flexWrap: 'wrap' }}>
        {ONDE.map(o => (
          <button key={o.id} onClick={() => { setOnde(o.id); setLista(null); setConteudo({}); setAviso(''); }} style={{
            ...btnPeq, fontSize: 12, padding: '7px 13px',
            border: '1px solid ' + (onde === o.id ? '#3f7cac' : '#e2e2e2'),
            background: onde === o.id ? '#3f7cac15' : '#fff', color: onde === o.id ? '#3f7cac' : '#888',
          }}>{o.label}</button>
        ))}
      </div>
      <p style={{ fontSize: 11.5, color: '#bbb', margin: '0 0 10px', lineHeight: 1.5 }}>{ondeAtual.pista}</p>
      <button onClick={() => procurar(onde)} disabled={procurando} style={{ ...btnPeq, width: '100%', padding: '11px 0', fontSize: 13 }}>
        {procurando ? 'procurando…' : `Ver as cópias de ${ondeAtual.label.toLowerCase()}`}
      </button>
      {aviso && <p style={{ fontSize: 12, color: aviso.startsWith('✓') ? '#1a7a4f' : aviso === 'voltando…' ? '#999' : '#c0392b', margin: '10px 0 0', lineHeight: 1.5 }}>{aviso}</p>}
      {lista && !lista.length && <p style={{ fontSize: 12.5, color: '#bbb', margin: '10px 0 0', fontStyle: 'italic' }}>Nenhuma cópia guardada aqui ainda.</p>}
      {lista && lista.map(b => {
        const d = conteudo[b.i];
        return (
          <div key={b.i} style={{ padding: '11px 0', borderBottom: '1px solid #f3f3f3' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ flex: 1, fontSize: 13, color: '#444' }}>{quandoTxt(b.ts)}</span>
              {!d && <button onClick={() => espiar(b.i)} style={btnPeq}>o que tem aqui?</button>}
            </div>
            {d && <>
              <div style={{ fontSize: 12, color: '#666', margin: '6px 0 8px', lineHeight: 1.55 }}>{d.resumo}</div>
              <div style={{ display: 'flex', gap: 7 }}>
                <button onClick={() => baixar(b.i)} style={btnPeq}>⤓ baixar</button>
                <button onClick={() => voltarPara(b.i)} style={{ ...btnPeq, borderColor: '#f0c0c0', color: '#d05050' }}>voltar pra esta</button>
              </div>
            </>}
          </div>
        );
      })}
    </div>
  );
}

// 3) Cópias que o app guardou NESTE aparelho antes de deixar a nuvem substituir
// alguma coisa. Só aparece quando existe alguma. Não volta sozinho de propósito:
// baixa o arquivo, a gente olha e decide — voltar às cegas é se perder duas vezes.
function CopiasNoAparelho() {
  const [itens, setItens] = useState(() => lerLixeira());
  useEffect(() => { const id = setInterval(() => setItens(lerLixeira()), 10000); return () => clearInterval(id); }, []);
  if (!itens.length) return null;
  const baixar = (it) => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(it.doc, null, 2)], { type: 'application/json;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `diagonal-copia-${it.secao}-${new Date(it.ts).toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };
  return (
    <div style={{ marginTop: 26, paddingTop: 20, borderTop: '1px solid #eee' }}>
      <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 17, color: '#111', margin: '0 0 4px' }}>Cópias que ficaram neste aparelho</h3>
      <p style={{ fontSize: 12.5, color: '#999', margin: '0 0 10px', lineHeight: 1.6 }}>
        Versões que estavam aqui e foram trocadas pela da nuvem. Guardadas por precaução:
        se sentir falta de alguma coisa, baixe e me mande.
      </p>
      {itens.map((it, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 0', borderBottom: '1px solid #f3f3f3' }}>
          <span style={{ flex: 1, fontSize: 12.5, color: '#555' }}>
            {quandoTxt(it.ts)}
            <span style={{ display: 'block', fontSize: 11, color: '#aaa', lineHeight: 1.45, marginTop: 2 }}>{it.motivo}</span>
          </span>
          <button onClick={() => baixar(it)} style={btnPeq}>⤓ baixar</button>
        </div>
      ))}
    </div>
  );
}

export default function LifePage({ isWide, viagemInicial, onConsumeViagem, comprasInicial, onConsumeCompras }) {
  const life = useLife();
  const [sec, setSec] = useState(null);
  const [aba, setAba] = useState('planos');
  const [viagemId, setViagemId] = useState(null);
  const [comprasListaId, setComprasListaId] = useState(null);
  const abrir = (id) => { setAba(ABA_DA_SECAO(id)); setSec(id); };
  // Deep-link do Modo Viagem (faixa "Você está em X"): abre direto Viagens + a viagem.
  useEffect(() => {
    if (viagemInicial) { abrir('viagens'); setViagemId(viagemInicial); onConsumeViagem && onConsumeViagem(); }
  }, [viagemInicial]); // eslint-disable-line
  // Deep-link pra Compras numa lista específica (ex.: "Compras na viagem" vinculada).
  useEffect(() => {
    if (comprasInicial) { abrir('compras'); setComprasListaId(comprasInicial); onConsumeCompras && onConsumeCompras(); }
  }, [comprasInicial]); // eslint-disable-line
  if (sec === 'compras') return <ComprasSection onBack={() => setSec(null)} listaInicial={comprasListaId} onConsumeLista={() => setComprasListaId(null)} />;
  if (sec === 'planos') return <PlanosSection onBack={() => setSec(null)} />;
  if (sec === 'aprendizados') return <AprendizadosSection onBack={() => setSec(null)} />;
  if (sec === 'legendas') return <LegendasSection onBack={() => setSec(null)} />;
  if (sec === 'acomp') return <AcompLeiturasSection onBack={() => setSec(null)} />;
  if (sec === 'idiomas') return <IdiomasPage onBack={() => setSec(null)} />;
  if (sec === 'temas') return <TemasPage onBack={() => setSec(null)} />;
  if (sec === 'viagens') return <ViagensSection onBack={() => setSec(null)} viagemInicial={viagemId} onConsumeViagem={() => setViagemId(null)} />;
  if (sec) return <SubPlaceholder secao={SECOES.find(s => s.id === sec)} onBack={() => setSec(null)} />;

  const abaAtual = ABAS_LIFE.find(a => a.id === aba) || ABAS_LIFE[0];
  const cards = abaAtual.secoes.map(id => SECOES.find(s => s.id === id)).filter(Boolean);
  // Alguns cards dizem o que tem dentro em vez da descrição fixa.
  const nomesTemas = (life.estudoTemas?.topicos || []).map(t => t.nome).join(', ');
  const nAcomp = (life.acompLeituras || []).length;
  const subDe = {
    acomp: nAcomp ? `${nAcomp} ${nAcomp === 1 ? 'leitura' : 'leituras'}` : '',
    temas: nomesTemas,
  };
  return (
    <div style={{ padding: '24px 20px 80px', maxWidth: isWide ? 620 : 'none', margin: '0 auto' }}>
      <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 28, color: '#111', margin: '0 0 4px' }}>Life</h2>
      <p style={{ fontSize: 12, color: '#aaa', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: 16 }}>seu canto pessoal</p>
      <div style={{ display: 'flex', gap: 7, marginBottom: 20, flexWrap: 'wrap' }}>
        {ABAS_LIFE.map(a => {
          const ativo = a.id === abaAtual.id;
          return (
            <button key={a.id} onClick={() => setAba(a.id)} style={{
              border: '1px solid ' + (ativo ? '#111' : '#e2e2e2'), borderRadius: 20,
              background: ativo ? '#111' : '#fff', color: ativo ? '#fff' : '#888',
              cursor: 'pointer', padding: '7px 15px', fontSize: 12.5, fontWeight: 700, fontFamily: 'inherit',
            }}>{a.label}</button>
          );
        })}
      </div>
      {abaAtual.id === 'saude' ? <><SaudeAno /><SaudeSection embutido /></>
        : abaAtual.id === 'dados' ? <SeusDados /> : (
        <div style={{ display: 'grid', gridTemplateColumns: isWide ? 'repeat(auto-fill, minmax(180px, 1fr))' : '1fr 1fr', gap: 12 }}>
          {cards.map(s => (
            <button key={s.id} onClick={() => setSec(s.id)} style={{
              background: s.cor + '12', border: '1px solid ' + s.cor + '33', borderRadius: 16,
              padding: '20px 16px', cursor: 'pointer', textAlign: 'left',
            }}>
              <div style={{ width: 24, height: 4, background: s.cor, borderRadius: 4, marginBottom: 12 }} />
              <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 15, color: '#222', fontWeight: 700, lineHeight: 1.2 }}>{s.label}</div>
              <div style={{ fontSize: 11.5, color: '#999', lineHeight: 1.45, marginTop: 5 }}>{subDe[s.id] || s.desc}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
