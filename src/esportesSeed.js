// Sessão "Esportes" do Explorar.
// - ESPORTES: referência por esporte (regras + competições com o que é / quando / onde assistir).
//   Cada competição e cada evento tem `genero`: 'masc', 'fem' ou 'misto' (masc + fem).
// - ESPORTES_AGENDA: agenda dia a dia (jogo a jogo, horário de Brasília, onde assistir).
// - ESPORTES_PROXIMOS: "mais pra frente" — próxima data de cada esporte fora da janela.
//
// A Mari pede "atualiza os esportes" quando quiser: revejo a agenda dos próximos dias,
// as datas e a constante ESPORTES_ATUALIZADO.
export const ESPORTES_ATUALIZADO = '30 nov 2026';

export const ESPORTES = [
  {
    id: 'futebol', nome: 'Futebol', emoji: '⚽', cor: '#2e9e6b',
    escopo: 'grandes campeonatos · masculino e feminino',
    regras: [
      '11 contra 11, dois tempos de 45 min (+ acréscimos); vence quem faz mais gols.',
      'Impedimento: atacante à frente do penúltimo defensor no momento do passe.',
      'Faltas geram tiro livre ou pênalti; amarelo adverte, vermelho expulsa.',
      'Mata-mata empatado: prorrogação de 2×15 min e, seguindo igual, pênaltis.',
      'VAR revisa gols, pênaltis, vermelhos diretos e erro de identidade.',
    ],
    competicoes: [
      { nome: 'Copa do Mundo FIFA', genero: 'masc', oque: 'O maior torneio de seleções, de 4 em 4 anos. A de 2026 teve 48 seleções, nos EUA, México e Canadá — e a Espanha foi campeã, 1×0 na Argentina na prorrogação (gol de Ferran Torres).', quando: 'Acabou em 19/jul/2026 · próxima em 2030', assistir: 'Globo, SporTV, SBT e CazéTV' },
      { nome: 'Copa do Mundo Feminina', genero: 'fem', oque: 'O Mundial de seleções feminino — e a próxima edição é NO BRASIL, a primeira na América do Sul.', quando: 'Em 2027, no Brasil', assistir: 'Globo, SporTV e CazéTV' },
      { nome: 'Champions League (UEFA)', genero: 'masc', oque: 'O mata-mata dos melhores clubes da Europa — o título de clubes mais cobiçado. Há também a versão feminina.', quando: 'Setembro a maio · fase de liga até janeiro, final em maio/2027', assistir: 'HBO Max e TNT Sports' },
      { nome: 'Libertadores (CONMEBOL)', genero: 'masc', oque: 'A “Champions” da América do Sul. Tem edição masculina e feminina.', quando: 'Fevereiro a novembro · a FINAL de 2026 é Palmeiras x Estudiantes, em 28/nov, no Centenário (Montevidéu)', assistir: 'Globo (aberta/GE TV), ESPN/Disney+ e Paramount+' },
      { nome: 'Brasileirão (masculino e feminino)', genero: 'misto', oque: 'A liga nacional por pontos corridos — 20 clubes no masculino; o feminino cresce a cada ano.', quando: 'Masc.: abr–dez · Fem.: mar–out (o São Paulo foi campeão em 2026, o 1º título)', assistir: 'Globo, Premiere, Prime Video, CazéTV e GE TV' },
      { nome: 'Premier League e La Liga', genero: 'masc', oque: 'As ligas nacionais mais fortes da Europa (Inglaterra e Espanha).', quando: 'Agosto a maio · temporada 2026/27 rolando', assistir: 'ESPN e Disney+' },
    ],
  },
  {
    id: 'tenis', nome: 'Tênis', emoji: '🎾', cor: '#b6d43a',
    escopo: 'circuito ATP (masc.) e WTA (fem.)',
    regras: [
      'Pontos do game: 15, 30, 40, game (vantagem no 40–40, o “deuce”).',
      'Set: primeiro a 6 games com 2 de diferença; 6–6 vai a tie-break.',
      'Nos Slams o masculino é melhor de 5 sets; o resto e o feminino, melhor de 3.',
      'Duas tentativas de saque; a bola pode quicar uma vez antes da devolução.',
      'A superfície muda o jogo: saibro (lento), grama (rápido) e quadra dura.',
    ],
    competicoes: [
      { nome: 'Australian Open', genero: 'misto', oque: 'O 1º Grand Slam do ano, em quadra dura, em Melbourne. Tem chave masculina e feminina.', quando: 'Todo janeiro, em Melbourne · próxima edição em jan/2027', assistir: 'ESPN e Disney+' },
      { nome: 'Roland Garros', genero: 'misto', oque: 'Grand Slam no saibro, em Paris — o mais desgastante fisicamente.', quando: 'Fim de maio a começo de junho, em Paris · próxima em 2027', assistir: 'ESPN e Disney+' },
      { nome: 'Wimbledon', genero: 'misto', oque: 'Grand Slam na grama, em Londres — o mais tradicional de todos.', quando: 'Fim de junho a meados de julho, em Londres · próxima em 2027', assistir: 'ESPN e Disney+' },
      { nome: 'US Open', genero: 'misto', oque: 'O último Grand Slam do ano, em quadra dura, em Nova York.', quando: 'Fim de agosto a meados de setembro · próxima em 2027', assistir: 'ESPN e Disney+' },
      { nome: 'ATP Finals e WTA Finals', genero: 'misto', oque: 'Os torneios de encerramento, só com os 8 melhores do ano (um masculino, um feminino). O WTA Finals de 2026 saiu de Riad e foi pra Indian Wells (EUA).', quando: 'WTA: Mirra Andreeva campeã em 15/nov · ATP: 15 a 22/nov (Turim)', assistir: 'ESPN e Disney+' },
    ],
  },
  {
    id: 'ginastica', nome: 'Ginástica', emoji: '🤸', cor: '#c2548f',
    escopo: 'artística e rítmica (olímpicas)',
    regras: [
      'Nota = Dificuldade (D, valor dos elementos) + Execução (E, começa em 10 e tira erros).',
      'Artística feminina: solo, trave, salto e barras assimétricas.',
      'Artística masculina: solo, cavalo, argolas, salto, paralelas e barra fixa.',
      'Rítmica (feminina): arco, bola, maças e fita, com música (individual e conjunto).',
      'Penaliza queda, passo fora do praticável, tempo e falhas de execução.',
    ],
    competicoes: [
      { nome: 'Mundial de Ginástica Rítmica', genero: 'fem', oque: 'A principal competição da rítmica — que no programa olímpico é só feminina (arco, bola, maças e fita).', quando: 'A de 2026 foi em agosto, em Frankfurt · próxima em 2027', assistir: 'SporTV e Globoplay' },
      { nome: 'Mundial de Ginástica Artística', genero: 'misto', oque: 'A principal competição da artística, com disputa masculina e feminina.', quando: 'O de 2026 foi em outubro, em Roterdã · Rebeca Andrade foi ouro no salto (o tri mundial, 10ª medalha)', assistir: 'SporTV e Globoplay' },
      { nome: 'Copa do Mundo FIG (etapas)', genero: 'misto', oque: 'Série de etapas pelo mundo que valem ranking ao longo do ano.', quando: 'Março a julho, todo ano', assistir: 'SporTV e canais da FIG' },
      { nome: 'Jogos Olímpicos', genero: 'misto', oque: 'O ápice da modalidade, de 4 em 4 anos.', quando: 'Próxima: 2028 (Los Angeles)', assistir: 'Globo e SporTV' },
    ],
  },
  {
    id: 'natacao', nome: 'Natação', emoji: '🏊', cor: '#4f9dd4',
    escopo: 'piscina · provas masculinas e femininas',
    regras: [
      'Quatro estilos: livre (crawl), costas, peito e borboleta.',
      'O medley combina os quatro estilos (prova individual ou revezamento).',
      'Provas de 50 m a 1500 m; vence quem toca a borda primeiro.',
      'Saída antecipada desclassifica; viradas e toques têm regra por estilo.',
      'Piscina de 25 m (“curta”) tem recordes próprios — mais viradas, tempos menores.',
    ],
    competicoes: [
      { nome: 'Mundial de piscina curta (25 m)', genero: 'misto', oque: 'O Mundial em piscina de 25 m — mais viradas e tempos mais rápidos. Provas masc. e fem.', quando: '1 a 6/dez/2026 · Pequim (Water Cube)', assistir: 'SporTV e Globoplay' },
      { nome: 'Mundial (World Aquatics, 50 m)', genero: 'misto', oque: 'O grande Mundial, disputado em piscina olímpica de 50 m.', quando: 'Meio do ano (varia por edição)', assistir: 'SporTV e Globoplay' },
      { nome: 'Campeonato Pan-Pacífico', genero: 'misto', oque: 'Reúne as potências da bacia do Pacífico (EUA, Austrália, Japão, Canadá) mais convidados — e o Brasil é presença tradicional. Estava parado desde 2018.', quando: 'A de 2026 foi em agosto, em Irvine (EUA)', assistir: 'SporTV e Globoplay' },
      { nome: 'Copa do Mundo (World Cup)', genero: 'misto', oque: 'Circuito de etapas ao longo da temporada.', quando: 'A de 2026 foi em outubro (Baku, Tashkent e Astana) — já acabou', assistir: 'SporTV e World Aquatics' },
      { nome: 'Jogos Olímpicos', genero: 'misto', oque: 'Piscina de 50 m, de 4 em 4 anos.', quando: 'Próxima: 2028 (Los Angeles)', assistir: 'Globo e SporTV' },
    ],
  },
  {
    id: 'skate', nome: 'Skate', emoji: '🛹', cor: '#f2a93b',
    escopo: 'street e park · masculino e feminino',
    regras: [
      'Street: pista com corrimãos, escadas e bordas; nota por manobras nos obstáculos.',
      'Park: pista curva (bowl) com rampas; foca em altura, fluidez e combinações.',
      'Juízes dão nota por dificuldade, execução, variedade e consistência.',
      'Formato típico: voltas cronometradas + tentativas de manobra (“best trick”).',
      'Cair ou não completar a manobra derruba a nota da tentativa.',
    ],
    competicoes: [
      { nome: 'Mundial de Skate (World Skate)', genero: 'misto', oque: 'O Mundial de street — o Brasil é potência com Rayssa Leal (fem) e Kelvin Hoefler (masc).', quando: 'Julho · a edição de 2026 foi em São Paulo', assistir: 'Globo e SporTV' },
      { nome: 'SLS — Street League', genero: 'misto', oque: 'O principal circuito profissional de street, com disputa masculina e feminina.', quando: 'Última etapa: Tóquio, 14/nov · SUPER CROWN (a final do ano) em São Paulo, 12 e 13/dez, no Ibirapuera', assistir: 'Rumble (grátis) e SporTV' },
      { nome: 'X Games', genero: 'misto', oque: 'O clássico dos esportes radicais (street e park), com categorias masc. e fem.', quando: 'Etapas ao longo do ano · em jul/2026 foi em New Orleans', assistir: 'ESPN e Disney+' },
      { nome: 'Jogos Olímpicos', genero: 'misto', oque: 'Street e park, no programa olímpico desde Tóquio 2020.', quando: 'Próxima: 2028 (Los Angeles)', assistir: 'Globo e SporTV' },
    ],
  },
  {
    id: 'basquete', nome: 'Basquete', emoji: '🏀', cor: '#e57b3a',
    escopo: 'NBA/WNBA, Brasil e seleções',
    regras: [
      '5 contra 5; cesta normal vale 2, de fora da linha vale 3, lance livre vale 1.',
      'NBA: 4 quartos de 12 min (na FIBA são 4 de 10 min).',
      'O ataque tem 24 s para arremessar; há regras de garrafão e de passos.',
      'Faltas acumulam; passando do limite, o adversário ganha lances livres.',
      'Empate no fim vai para a prorrogação (5 min), quantas forem necessárias.',
    ],
    competicoes: [
      { nome: 'NBA', genero: 'masc', oque: 'A liga masculina dos EUA — a mais forte do mundo, com os melhores jogadores.', quando: 'Começou em 20/out/2026 (Knicks são os atuais campeões) · temporada até abr/2027, playoffs até jun', assistir: 'ESPN, Disney+ e Prime Video' },
      { nome: 'WNBA', genero: 'fem', oque: 'A liga feminina dos EUA — a principal do mundo. Tem as brasileiras Kamilla Cardoso e Damiris Dantas.', quando: 'Maio a outubro · a temporada 2026 já acabou, volta em maio/2027', assistir: 'ESPN, Disney+ e Prime Video' },
      { nome: 'NBB e LBF (Brasil)', genero: 'misto', oque: 'As ligas nacionais de clubes: NBB (masculino) e LBF (feminino).', quando: 'NBB: out–mai (a temporada 2026/27 começou em 17/out) · LBF: mai–dez', assistir: 'SporTV, Band, ESPN e YouTube (LNB/LBF)' },
      { nome: 'Copa do Mundo FIBA e Olimpíadas', genero: 'misto', oque: 'Os grandes torneios de seleções (masculino e feminino).', quando: 'Olimpíadas: 2028 (Los Angeles)', assistir: 'Globo e SporTV' },
    ],
  },
  {
    id: 'volei', nome: 'Vôlei', emoji: '🏐', cor: '#3f6fb0',
    escopo: 'quadra (6×6) · masculino e feminino',
    regras: [
      '6 contra 6; cada equipe pode dar até 3 toques antes de devolver a bola.',
      'O set vai até 25 pontos (com 2 de diferença); o 5º set decisivo vai a 15.',
      'A partida é melhor de 5 sets — quem faz 3 vence.',
      'Rally point: todo rali vale ponto, tenha sacado ou não.',
      'Rodízio de posições ao reconquistar o saque; o líbero é o defensor especialista.',
    ],
    competicoes: [
      { nome: 'Liga das Nações (VNL)', genero: 'misto', oque: 'O principal torneio anual de seleções, com disputa masculina e feminina.', quando: 'Junho a agosto · próxima em 2027', assistir: 'SporTV, GE TV e VBTV' },
      { nome: 'Superliga', genero: 'misto', oque: 'A liga nacional de clubes do Brasil, masculina e feminina — 12 times em cada.', quando: 'Out a abril · feminina começou em 17/out, masculina em 24/out', assistir: 'SporTV, Globoplay e GE TV' },
      { nome: 'Campeonato Mundial', genero: 'misto', oque: 'O Mundial de seleções (masculino e feminino).', quando: 'Edições específicas (calendário FIVB)', assistir: 'SporTV e VBTV' },
      { nome: 'Jogos Olímpicos', genero: 'misto', oque: 'Seleções, de 4 em 4 anos.', quando: 'Próxima: 2028 (Los Angeles)', assistir: 'Globo e SporTV' },
    ],
  },
  {
    id: 'formula1', nome: 'Fórmula 1', emoji: '🏎️', cor: '#d43a3a',
    escopo: 'automobilismo · principal categoria',
    regras: [
      '24 GPs no ano; pontua do 1º ao 10º (25, 18, 15…) + 1 ponto pela volta mais rápida no top 10.',
      'Fim de semana: treinos livres, classificação (define o grid) e a corrida de domingo.',
      'Alguns fins de semana têm corrida sprint (mais curta, no sábado, com pontos extras).',
      'Dois títulos por ano: o de Pilotos e o de Construtores (as equipes).',
      'Pit stop com troca de pneus é obrigatório; o DRS ajuda nas ultrapassagens.',
      'Em 2026 entram carros e motores de nova geração (mais híbridos, combustível sustentável).',
    ],
    competicoes: [
      { nome: 'Mundial de Pilotos e Construtores', genero: 'masc', oque: 'O campeonato principal, com 24 GPs pelo mundo. A F1 é masculina; a categoria feminina de acesso é a F1 Academy.', quando: 'Março a dezembro/2026 · Kimi Antonelli (Mercedes) é o campeão de 2026, garantido no México · a Mercedes levou o de construtores', assistir: 'Globo, SporTV, Globoplay e F1 TV' },
      { nome: 'GP de São Paulo (Interlagos)', genero: 'masc', oque: 'A etapa brasileira, em Interlagos — uma das corridas mais imprevisíveis do calendário.', quando: 'Todo novembro · a de 2026 foi em 8/nov', assistir: 'Globo, SporTV, Globoplay e F1 TV' },
      { nome: 'F1 Academy', genero: 'fem', oque: 'A categoria feminina de formação, que corre junto a etapas da F1 para revelar pilotas.', quando: 'Ao longo de 2026', assistir: 'Canais e plataformas da F1' },
    ],
  },
  {
    id: 'surfe', nome: 'Surfe', emoji: '🏄', cor: '#1aa3a3',
    escopo: 'circuito mundial WSL · masculino e feminino',
    regras: [
      'Baterias (heats) de 2 ou 3 surfistas; contam as 2 melhores ondas de cada um.',
      'Cada onda recebe nota de 0 a 10 (cinco juízes); a bateria soma até 20.',
      'Avalia dificuldade, variedade, manobras, velocidade, potência e fluidez.',
      'A “prioridade” define quem tem preferência para escolher a próxima onda.',
      'O CT (elite) tem tour masculino e feminino; o título sai por pontos nas etapas.',
    ],
    competicoes: [
      { nome: 'Championship Tour (CT)', genero: 'misto', oque: 'A elite da WSL, com tour masculino e feminino. Brasil forte: Medina, Yago Dora, Ítalo, Tati Weston-Webb.', quando: '12 etapas de abril a dezembro · o título sai na última, em Pipeline (Havaí)', assistir: 'SporTV, Globoplay e site/redes da WSL' },
      { nome: 'Etapa de Peniche (Portugal)', genero: 'misto', oque: 'A penúltima etapa do ano, em Supertubos — tubos fortes em praia de areia. Pesa muito na briga pelo título.', quando: 'Foi de 22/out a 1º/nov/2026 · venceram Molly Picklum e Griffin Colapinto', assistir: 'SporTV, Globoplay e WSL' },
      { nome: 'Pipe Masters (Pipeline)', genero: 'misto', oque: 'A última etapa e a decisão do título mundial, no Havaí. Em 2026 acabou o formato “WSL Finals”: o campeão sai da soma das etapas.', quando: '8 a 20/dez/2026', assistir: 'SporTV, Globoplay e WSL' },
    ],
  },
  {
    id: 'atletismo', nome: 'Atletismo', emoji: '🏃', cor: '#8a5cc4',
    escopo: 'pista e campo · masculino e feminino',
    regras: [
      'Três grandes grupos: corridas (pista), saltos e lançamentos (campo).',
      'Corridas: vence quem cruza a linha primeiro; queima da largada desclassifica.',
      'Saltos (distância, altura, triplo, vara) e lançamentos (peso, disco, dardo, martelo): vale a melhor marca entre as tentativas.',
      'Há provas com barreiras e com obstáculos (110 m/400 m com barreiras, 3000 m steeplechase).',
      'Combinadas: decatlo (masc.) e heptatlo (fem.) somam pontos de várias provas.',
      'Revezamentos 4×100 m e 4×400 m; o bastão tem de ser passado dentro da zona.',
    ],
    competicoes: [
      { nome: 'Wanda Diamond League', genero: 'misto', oque: 'O principal circuito mundial de etapas (corridas, saltos e lançamentos), masc. e fem. Destaque brasileiro: Alison dos Santos (Piu), nos 400 m com barreiras.', quando: 'Maio a setembro · a de 2026 já acabou (final em Bruxelas)', assistir: 'SporTV e Xsports' },
      { nome: 'Etapa de Londres (Diamond League)', genero: 'misto', oque: 'Uma das etapas mais fortes do circuito, no estádio olímpico de Londres.', quando: 'Julho, no estádio olímpico de Londres', assistir: 'SporTV e Xsports' },
      { nome: 'Mundial de Atletismo (World Athletics)', genero: 'misto', oque: 'O Mundial de pista e campo — o maior torneio da modalidade fora as Olimpíadas.', quando: 'Próxima edição em 2027', assistir: 'SporTV e Globoplay' },
      { nome: 'Jogos Olímpicos', genero: 'misto', oque: 'O ápice do atletismo, de 4 em 4 anos.', quando: 'Próxima: 2028 (Los Angeles)', assistir: 'Globo e SporTV' },
    ],
  },
];

// AGENDA dia a dia — cada jogo/sessão com data, horário (Brasília), gênero e onde assistir.
// Peça "atualiza os esportes" que eu revejo os próximos dias.
export const ESPORTES_AGENDA = [
  // Terça 1º/dez
  { data: '2026-12-01', hora: '', esporte: 'natacao', emoji: '🏊', genero: 'misto', titulo: 'Começa o Mundial de piscina curta (25 m)', sub: 'Em Pequim, até domingo · com o fuso, as finais caem de madrugada/manhã aqui', assistir: 'SporTV e Globoplay' },

  // Quarta 2/dez
  { data: '2026-12-02', hora: '21h30', esporte: 'futebol', emoji: '⚽', genero: 'masc', titulo: 'Última rodada do Brasileirão — os 10 jogos ao mesmo tempo', sub: 'O Flamengo já é campeão · a briga é pra não cair: o Botafogo precisa vencer o Santos · Remo e Chapecoense já caíram', assistir: 'Premiere, Globo, SporTV, Record e Prime Video', destaque: true },

  // Sexta 4/dez
  { data: '2026-12-04', hora: '6h30', esporte: 'formula1', emoji: '🏎️', genero: 'misto', titulo: 'GP de Abu Dhabi — 1º treino livre', sub: 'A última etapa do ano · 2º treino às 10h', assistir: 'SporTV, Globoplay e F1 TV' },
  { data: '2026-12-04', hora: '', esporte: 'basquete', emoji: '🏀', genero: 'masc', titulo: 'NBA Cup — começam as quartas de final', sub: 'Jogo único, na casa do mais bem colocado · segue no sábado', assistir: 'ESPN, Disney+ e Prime Video' },

  // Sábado 5/dez
  { data: '2026-12-05', hora: '11h', esporte: 'formula1', emoji: '🏎️', genero: 'misto', titulo: 'GP de Abu Dhabi — classificação', sub: 'Define o grid da última corrida · 3º treino às 7h30', assistir: 'SporTV, Globoplay e F1 TV' },

  // Domingo 6/dez
  { data: '2026-12-06', hora: '10h', esporte: 'formula1', emoji: '🏎️', genero: 'misto', titulo: 'GP de Abu Dhabi — A ÚLTIMA CORRIDA DO ANO', sub: '58 voltas em Yas Marina · Antonelli já é o campeão', assistir: 'Globo, SporTV, Globoplay e F1 TV', destaque: true },
  { data: '2026-12-06', hora: '', esporte: 'futebol', emoji: '⚽', genero: 'masc', titulo: 'FINAL DA COPA DO BRASIL — Palmeiras x Grêmio', sub: 'Pela 1ª vez em jogo único, no Mané Garrincha (Brasília) · o Palmeiras vem de ganhar a Libertadores · horário ainda a definir pela CBF', assistir: 'Globo, SporTV, Premiere e Prime Video (a confirmar)', destaque: true },
  { data: '2026-12-06', hora: '', esporte: 'natacao', emoji: '🏊', genero: 'misto', titulo: 'Último dia do Mundial de piscina curta', sub: 'Pequim', assistir: 'SporTV e Globoplay' },

  // Terça 8/dez
  { data: '2026-12-08', hora: '17h', esporte: 'futebol', emoji: '⚽', genero: 'masc', titulo: 'Champions League — 6ª rodada da fase de liga', sub: 'Penúltima rodada antes do mata-mata · segue na quarta', assistir: 'HBO Max e TNT Sports' },
  { data: '2026-12-08', hora: '', esporte: 'surfe', emoji: '🏄', genero: 'misto', titulo: 'Abre a janela do Pipe Masters', sub: 'Pipeline, Havaí, até 20/dez · decide os campeões mundiais · rola nos dias de onda boa', assistir: 'SporTV, Globoplay e WSL' },
  { data: '2026-12-08', hora: '', esporte: 'volei', emoji: '🏐', genero: 'fem', titulo: 'Começa o Mundial de Clubes feminino, em São Paulo', sub: 'Com Osasco e Sesi Bauru · final no domingo, 13', assistir: 'SporTV, GE TV e Globoplay' },
  { data: '2026-12-08', hora: '', esporte: 'basquete', emoji: '🏀', genero: 'masc', titulo: 'NBA Cup — semifinais', sub: 'Terça e/ou quarta', assistir: 'ESPN, Disney+ e Prime Video' },

  // Quarta 9/dez
  { data: '2026-12-09', hora: '', esporte: 'futebol', emoji: '⚽', genero: 'masc', titulo: 'Copa Intercontinental — Palmeiras x Toluca', sub: 'O "Dérbi das Américas", no Catar · quem ganha pega o Mamelodi Sundowns no sábado e, se passar, o PSG na final do dia 16', assistir: 'Globo, SporTV e CazéTV (a confirmar)', destaque: true },
  { data: '2026-12-09', hora: '17h', esporte: 'futebol', emoji: '⚽', genero: 'masc', titulo: 'Champions League — fecha a 6ª rodada', sub: 'Confira os confrontos na véspera', assistir: 'HBO Max e TNT Sports' },

  // Sexta 11/dez
  { data: '2026-12-11', hora: '', esporte: 'basquete', emoji: '🏀', genero: 'masc', titulo: 'FINAL da NBA Cup', sub: 'Pela 1ª vez fora de Las Vegas: no Hinkle Fieldhouse, em Indianápolis', assistir: 'ESPN, Disney+ e Prime Video', destaque: true },

  // Sábado 12/dez
  { data: '2026-12-12', hora: '', esporte: 'skate', emoji: '🛹', genero: 'misto', titulo: 'SUPER CROWN em São Paulo', sub: 'Rayssa busca o 5º título seguido · estreia a Copa das Nações, por equipes · segue no domingo', assistir: 'Rumble (grátis) e SporTV', destaque: true },
  { data: '2026-12-12', hora: '', esporte: 'futebol', emoji: '⚽', genero: 'masc', titulo: 'Copa Intercontinental — Copa Challenger', sub: 'Se o Palmeiras passar pelo Toluca, pega o Mamelodi Sundowns', assistir: 'Globo, SporTV e CazéTV (a confirmar)' },

  // Domingo 13/dez
  { data: '2026-12-13', hora: '', esporte: 'skate', emoji: '🛹', genero: 'misto', titulo: 'SUPER CROWN — final', sub: 'Ginásio do Ibirapuera', assistir: 'Rumble (grátis) e SporTV' },
  { data: '2026-12-13', hora: '', esporte: 'volei', emoji: '🏐', genero: 'fem', titulo: 'FINAL do Mundial de Clubes feminino', sub: 'São Paulo', assistir: 'SporTV, GE TV e Globoplay' },
];

// "Mais pra frente" — a próxima data marcante de CADA esporte fora dos próximos dias,
// pra nenhum ficar de fora. Peça "atualiza os esportes".
export const ESPORTES_PROXIMOS = [
  { esporte: 'futebol', emoji: '⚽', genero: 'masc', evento: 'FINAL da Copa Intercontinental — contra o PSG (se o Palmeiras chegar)', quando: '16/dez, 13h · Al Rayyan, Catar', assistir: 'Globo, SporTV e CazéTV (a confirmar)' },
  { esporte: 'surfe', emoji: '🏄', genero: 'misto', evento: 'Pipe Masters — decide os campeões mundiais · Molly Picklum lidera o feminino, Yago Dora o masculino', quando: 'até 20/dez · Pipeline, Havaí', assistir: 'SporTV, Globoplay e WSL' },
  { esporte: 'atletismo', emoji: '🏃', genero: 'misto', evento: 'Corrida de São Silvestre, os 15 km pelas ruas de São Paulo', quando: '31/dez', assistir: 'Globo' },
  { esporte: 'tenis', emoji: '🎾', genero: 'misto', evento: 'Australian Open, o 1º Grand Slam de 2027', quando: 'janeiro de 2027 · Melbourne', assistir: 'ESPN e Disney+' },
  { esporte: 'formula1', emoji: '🏎️', genero: 'misto', evento: 'Temporada 2027 — começa na Austrália', quando: 'março de 2027', assistir: 'Globo, SporTV, Globoplay e F1 TV' },
  { esporte: 'ginastica', emoji: '🤸', genero: 'misto', evento: 'Temporada encerrada — no Mundial de outubro, Rebeca foi ouro no salto', quando: 'Volta em 2027', assistir: 'SporTV e Globoplay' },
];
