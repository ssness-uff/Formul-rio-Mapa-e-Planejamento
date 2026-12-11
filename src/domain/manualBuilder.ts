import { escapeHtml } from './normalization';
import type { UnifiedPlatformState } from './types';

export interface ManualSection {
  id: string;
  titulo: string;
  subtitulo: string;
  blocos: Array<{
    titulo: string;
    itens: string[];
  }>;
  tabela?: {
    cabecalhos: string[];
    linhas: string[][];
    rodapeTotal: string;
  };
}

export interface ProgramChangelogItem {
  versao: string;
  data: string;
  destaque: string;
  mudancas: string[];
}

export const PROGRAM_CHANGELOG: ProgramChangelogItem[] = [
  {
    versao: '2.9.0',
    data: '28/11/2026',
    destaque:
      'Quadro 2025/2 + Tolerância +8 + Projeção 2027.1 + Optativas UFF (Inicial/S/X) & Opção do Planejamento + TCC Oculto',
    mudancas: [
      'Disciplinas de orientação de TCC (SSN00303, SSN00304 e SSN00305) ocultadas automaticamente do Formulário Externo, do Mapa de Produção e do Planejamento (mantendo intacta a Sala 303 contingencial da Pós).',
      'Afastamentos & Licenças ordenados prioritariamente do ano mais recente/maior para o mais antigo, facilitando o planejamento do semestre/ano seguinte.',
      'Disciplinas Optativas utilizam códigos de turma UFF ligados à inicial do nome docente + número (ex.: A9, B3), usando S para substitutos e X quando há excesso (sem código OP). Substituído o painel por "Opção do planejamento" com simulações de 5 a 12 disciplinas e editor por semestre em cálculo oculto.',
      'Mapa de Produção → Planilhas & Edição → Disciplinas agrupa automaticamente por docente na mesma tabela editável, sem repetir nome ou histórico quando há duas ou mais disciplinas.',
      'Infraestrutura completa 2025/2 das 18 salas (tolerância +8, botão azul Atenção, Espaço Avançado modular), Projeção 2027.1 (60/65), Histórico/Dossiê Anual/Ementas e Formulário v2.9.0.'
    ]
  },
  {
    versao: '2.8.0',
    data: '26/11/2026',
    destaque:
      'Capacidades & Infraestrutura de Salas, Menu Lateral Unificado, Modal Seguro & Sincronização em Lote',
    mudancas: [
      'Integração das 18 salas oficiais (201 a 414, incluindo 303, 310 sem ar-condicionado e Espaço Avançado com 20 cadeiras brancas c/ mesa + 60 cadeiras pretas) com estimativa de vagas vs. lotação na Grade, Lista Editável, Ensalamento e Cadastros.',
      'Projeto 2 evoluído para o menu lateral padrão do Mapa de Produção (262px), cabeçalho limpo com menu "Ferramentas ▾", correção do cabeçalho fixo da Grade, edição modal segura na Lista Editável e cache no servidor Apps Script.',
      'Sincronização Google Sheets otimizada com leitura paralela (Promise.all) das planilhas e gravação em lote (values:batchUpdate / values:batchClear), reduzindo drasticamente os tempos de ida e volta.'
    ]
  },
  {
    versao: '2.7.0',
    data: '24/11/2026',
    destaque:
      'Atualização Nov/2026: Formulário v15 + Dispensa Dupla + Cargo/Função + Agrupamento Visual de Pesquisa + Manuais em PDF',
    mudancas: [
      'Formulário Externo atualizado com a pergunta obrigatória "Entrará em Licença no próximo semestre?" (#licencaProxSem), habilitando a segunda caixa de dispensa ("Dispensa por Licença" ao lado de "Dispensa por Cargo de Chefia").',
      'Seleção condicional de Cargo/Função para as 7 Pró-Reitorias (Pró-Reitor(a), Pró-Reitor(a) adjunto(a), Coordenador(a), Secretária(o) Administrativa(o)) e especificação em até 40 caracteres para Reitoria/Outro Cargo.',
      'Suporte à opção "Novo docente" (além de Substituto), tornando Temas de pesquisa opcionais e preservando as personalizações adotadas (rótulo @id.uff.br, pílulas Seg–Sex + "A critério da Comissão de Planejamento" em Disciplinas e Optativas e ocultação de docentes inativos).',
      'Mapa de Produção evoluído com edição inline de Cargo/Cargo-Função/Outro em Entregas validadas manualmente, botão "Ver respostas" por docente, agrupamento visual de núcleos parecidos em Pesquisa (1 linha sem alterar a planilha) e inclusão rápida de códigos no Catálogo Oficial direto dos Alertas.',
      'Manuais Operacional e do Formulário Externo totalmente reescritos e disponibilizados para download direto em PDF válido (Manual_de_Operacoes_Mapa_SSN.pdf e Manual_de_Instrucoes_Formulario_SSN.pdf).'
    ]
  },
  {
    versao: '2.6.1',
    data: '21/11/2026',
    destaque:
      'Horários 2h/4h (14–16, 16–18, 18–20, 20–22), Colisão de Período, Formulário Simplificado & Fila em Tempo Real',
    mudancas: [
      'Suporte integral a blocos de 2h e 4h (Vespertino 14-16 / 16-18 / 14-18 e Noturno 18-20 / 20-22 / 18-22) com cálculo proporcional de CH e detector de colisão entre obrigatórias distintas do mesmo período.',
      'Integração em tempo real do Formulário Externo com a Fila de Optativas (confirma solicitantes já listados e inclui automaticamente novos respondentes) e avanço automático perene de semestre e ano de licença (2028, 2029, 2030...).',
      'Formulário Externo refinado: barra única leve de Dias Preferenciais (Seg, Ter, Qua, Qui, Sex, A critério da Comissão de Planejamento) em Disciplinas da Graduação e em Optativas, sem a lista suspensa "Turno e Hora preferencial".',
      'Docentes marcados como inativos ficam ocultos nas listas suspensas de edição; Grade Unificada e Docentes & CH exibem o nome completo das disciplinas ao lado do código SSN00.'
    ]
  },
  {
    versao: '2.6.0',
    data: '20/11/2026',
    destaque: 'Códigos Completos (SSN00), Fila ↑/↓, Histórico 100, Impressões Legadas & Formulário Aprimorado',
    mudancas: [
      'Códigos completos preservados em toda a plataforma (SSN00298, EXT, EV), evitando colisões com novas disciplinas alfanuméricas.',
      'Listas suspensas ligadas ao Banco de Dados (Docentes, Disciplinas, Salas) com opção de digitação manual quando necessário, além de edição completa de Nível/Status e Catálogo de Disciplinas.',
      'Impressões no formato legado fiel aos PDFs oficiais: Matriz Completa/Turno com destaque "Em afastamento", Ensalamento por Bloco/Ocupação (N de 10), Afastamentos com Início/Fim/Plenária/Ativo (sem Origem Integrada) e Pesquisa/Extensão separados.',
      'Fila de Optativas com botões ↑ (Subir), ↓ (Descer) e Remover; Entregas com validação manual restaurada; aba dedicada Histórico (até 100 registros).'
    ]
  },
  {
    versao: '2.5.0',
    data: '19/11/2026',
    destaque: 'Construção pelo Formulário + Navegação em Pastas + Ordenação & Critérios da Fila',
    mudancas: [
      'Construção de semestre (2027.1+) priorizando respostas do Formulário Externo, utilizando o semestre anterior (2026.2) apenas para agregação seletiva de lacunas específicas.',
      'Menu lateral reorganizado em pastas expansíveis (Mapa de Produção e Planejamento & Grade) com links diretos para planilhas e documentos no Google Drive.',
      'Ordenação alfabética padrão e clique na 1ª linha de cabeçalho para ordenar qualquer coluna (A–Z / Z–A), refletindo exatamente a ordem da tela na Impressão A4.',
      'Incorporação integral dos Critérios da Fila de Optativas (Vigentes, Gestão & Adiamentos, Pontuação Objetiva, Expansão >7 vagas e Minuta Art. 1º–3º) com diálogo de leitura, edição e adição.'
    ]
  },
  {
    versao: '2.4.0',
    data: '18/11/2026',
    destaque: 'Mapa de Produção como Base Unificada + Ciclo Perene 2026.2 → 2027.1',
    mudancas: [
      'Ciclo 2027.1 ativado recebendo respostas do Formulário Externo sobre a Grade Base de 2026.2.',
      'Motor de Impressão Universal A4 Paisagem com todas as personalizações do Mapa e Grade por Turma/Sala/Docente/EV.',
      'Edição inline no Mapa com referência comparativa do semestre anterior (2026.2), seleção em lote, criação de linhas pendentes e importador inteligente (Ctrl+V / CSV).'
    ]
  },
  {
    versao: '2.3.0',
    data: '14/08/2026',
    destaque: 'Segurança Zero-PII & Equalização Projeto 1 + Projeto 2',
    mudancas: [
      'Eliminação de exposição de SIAPE, e-mail docente e CRESS no navegador e em exportações CSV/PDF.',
      'Neutralização de CSV Formula Injection (CWE-1236) e sanitização XSS em impressões.',
      'Deduplicação canônica da base docente e ponte automática de Licenças × Afastamentos e Optativas × Fila.'
    ]
  }
];

export interface DynamicManualsBundle {
  geradoEm: string;
  versaoSistema: string;
  semestreAtivo: string;
  semestreComparacao: string;
  operacional: ManualSection[];
  formularioExterno: ManualSection[];
  portalEArquitetura: ManualSection[];
  changelog: ProgramChangelogItem[];
}

export function buildDynamicManuals(state: UnifiedPlatformState): DynamicManualsBundle {
  const sem = state.semestreAtivo;
  const semComp = state.semestreComparacao || '2026.2';
  const isSemestre2 = sem.split('.')[1] === '2';
  const totalAtivos = state.docentes.filter(d => d.ativo && d.tipo !== 'Substituto').length;
  const totalSubst = state.docentes.filter(d => d.tipo === 'Substituto' && d.ativo).length;
  const totalObrig = state.catalogoDisciplinas.filter(
    c => c.tipo === 'Obrigatoria' && c.codCurto !== 'DISPENSADO'
  ).length;
  const mapaAtivo = state.mapaPorSemestre[sem];
  const respAtivos = mapaAtivo
    ? new Set(mapaAtivo.identificacao.map(i => i.docente)).size
    : 0;
  const valManuais = mapaAtivo ? mapaAtivo.validacoes.length : 0;
  const gradeAtiva = state.gradesPorSemestre[sem] || [];
  const origemGrade = state.origemGrades[sem] || 'Formulário Externo';
  const regrasTxt = state.regrasCH
    .map(r => `${r.cargo}: máx. ${r.chMax}h`)
    .join(' · ');

  const criteriosAtivos = (state.criteriosFila || []).filter(c => c.ativo);
  const driveLinksCount = (state.driveLinks || []).length;
  const projRows = (state.projecaoCoordenacao && state.projecaoCoordenacao[sem]) || [];

  const operacional: ManualSection[] = [
    {
      id: 'op-visao-geral',
      titulo: `1. Visão Geral, Salas 2025/2 e Fluxo Perene — Versão ${state.versaoSistema} (${sem})`,
      subtitulo: `Parâmetros ao vivo: ${totalAtivos} docentes efetivos ativos, ${totalSubst} substituto(s), ${totalObrig} obrigatórias, ${state.salas.length} salas, ${projRows.length} disciplinas projetadas e ${criteriosAtivos.length} critérios de optativas.`,
      blocos: [
        {
          titulo: 'Construção pelo Formulário, Regra Sazonal de Licenças (.1 vs .2) e Normalização PT-BR',
          itens: [
            `O semestre ${sem} está ativo com ${respAtivos} entrega(s) via Formulário Externo e ${valManuais} validação(ões) manual(is) (${origemGrade}).`,
            'Regra de Programação de Licenças no Formulário (.2 oculto automaticamente): nos semestres pares (ex.: 2026.2, 2027.2), a etapa "Programação de Licença" é ocultada automaticamente no Formulário Externo (exibindo 7 etapas em vez de 8), pois as licenças anuais são debatidas e consolidadas durante o 1º semestre (.1). Esta regra é operacional e NÃO é exibida no formulário docente.',
            'Substitutos fora da lista nominal: docentes com vínculo Substituto (incluindo Ethiene da Purificação dos Anjos Santos) ficam ativos no cadastro para alocação na Grade e no Mapa, porém são ocultados da lista suspensa fixa do formulário externo para que preencham obrigatoriamente via "Sou substituto(a)".',
            'Normalização automática de Caixa Alta: textos enviados integralmente em maiúsculas no formulário (títulos de pesquisa, ações de extensão, sugestões, justificativas, cargos) são convertidos para escrita padrão em português (preservando siglas como UFF, SSN, ESS, PROGRAD, PIBIC, CAPES, CNPq, TCC e letras corretas no Mapa e no Planejamento).',
            `O semestre anterior (${semComp}) serve apenas para suprimento pontual via "Agregar Lacunas (${semComp})".`
          ]
        },
        {
          titulo: 'Infraestrutura 2025/2, Tolerância +8, Botão Azul "Atenção" & Espaço Avançado',
          itens: [
            'Quadro Oficial 2025/2 (18 salas): salas exclusivas da Graduação (201=51, 203=49, 205=49, 207=62, 214=45, 216=45, 218=51, 401=52, 410=33, 414=55) e salas da Pós-Graduação em caráter contingencial (303=55, 313=16, 315=18, 317=15, 319=33), além das salas 310 (30 lug.) e 312 (20 lug.) e do Espaço Avançado.',
            'Climatização & Audiovisual: as salas 310 e 313 NÃO possuem ar-condicionado (apenas ventiladores). Apenas 214 e 216 possuem Datashow com HDMI; 201, 203, 205, 207, 218 e 414 possuem Datashow sem HDMI; demais salas estão sem Datashow/Caixa de Som fixos.',
            'Margem de Tolerância (+8 lugares) & Alertas Não-Bloqueantes: nenhuma escolha da Comissão de Planejamento é bloqueada. Excedentes de +1 a +8 alunos sobre a capacidade são sinalizados como "Tolerância (+1 a +8 · empréstimo pontual de cadeiras)"; acima de +8, é emitido aviso forte com sugestão clicável de troca de sala/classe ou desdobramento.',
            'Modulação do Espaço Avançado: ao alocar no Espaço Avançado, escolha o módulo no Modal de Edição — Completo (80 lugares), Cadeiras Brancas c/ Mesa (20 lugares) ou Cadeiras Pretas (60 lugares).',
            'Botão Azul "Atenção": exibido discretamente abaixo da capacidade nos quadrantes de sala da Grade Unificada e Ensalamento. Ao clicar, abre sugestões imediatas de troca de sala e notas de temperatura/AV.'
          ]
        },
        {
          titulo: 'Disciplinas Ocultadas (TCC), Afastamentos Decrescentes e Agrupamento na Mesma Tabela',
          itens: [
            'Orientações de TCC ocultadas: as disciplinas SSN00303 (Orientação de Projeto de TCC), SSN00304 (Orientação de TCC I - A) e SSN00305 (Orientação de TCC II - A) não são exibidas no Formulário Externo, no Mapa de Produção nem no Planejamento, visto que possuem fluxo próprio na etapa de Orientação.',
            'Afastamentos & Licenças por Ano Mais Recente: a listagem prioriza automaticamente os registros a partir do ano maior/mais recente em ordem decrescente para evidenciar licenças do semestre/ano seguinte.',
            'Mapa → Planilhas & Edição → Disciplinas: exibe o agrupamento por docente diretamente na mesma tabela editável (célula do docente e botão Ficha unificados sem repetição de nome para quem escolhe duas ou mais disciplinas).'
          ]
        },
        {
          titulo: 'Projeção da Coordenação (60/65), Códigos UFF de Optativas & Opção do Planejamento',
          itens: [
            'Projeção da Coordenação de Curso (2027.1+): limite padrão de 60 alunos por turma (faixa de alerta até 65). Disciplinas obrigatórias com mais de 65 alunos projetados recebem sugestão automática de abertura de 2ª turma (com o mesmo docente ou outro docente), exceto Estágio Supervisionado.',
            'Códigos de Turma em Optativas (regra UFF): não existe turma "OP". Os códigos seguem a inicial do nome docente + algarismo (ex.: A9, B3, utilizando outras letras quando terminam as opções), adotando inicial S para docentes substitutos e X em caso de excesso.',
            'Opção do Planejamento (Simulação 5 a 12 + Edição por Semestre): na Fila de Optativas, o quantitativo ofertado no semestre é simulado (5, 6, 7, 8, 9, 10, 11 ou 12 disciplinas) e editado por semestre com cálculo interno oculto, sem exibir limites numéricos na interface.',
            `Histórico de Planejamento (Memória Multi-Anos): localizado em "Administração & Scripts" (junto aos atalhos do Google Drive, ${driveLinksCount} links), reúne Linha do Tempo & Dias Preferenciais, Relatório Preditivo de Respostas, Dossiê Anual Docente (.1 + .2 + bolsistas creditados) e Acervo de Ementas.`
          ]
        },
        {
          titulo: 'Regras de Carga Horária, Códigos Completos e Segurança Zero-PII',
          itens: [
            `Regras de CH (${state.regrasCH.length}): padrão ${state.padraoCH}h/semana · ${regrasTxt}. Blocos de 2h somam 2h e blocos de 4h somam 4h.`,
            'Todos os códigos preservam o prefixo integral (ex.: SSN00298, EXT042, EV, DISPENSADO).',
            'Blindagem LGPD (Zero-PII): SIAPE, e-mail institucional (@id.uff.br) e CRESS ficam retidos no servidor. Em Pesquisa, a creditação nominal opcional de bolsistas (até 100 caracteres) registra apenas o nome acadêmico para reconhecimento no dossiê.'
          ]
        }
      ],
      tabela: {
        cabecalhos: ['Sala / Local', 'Uso / Vínculo', 'Carteiras', 'Climatização & Datashow / Caixa de Som'],
        linhas: state.salas.map(s => [
          s.nome,
          s.contingencialPos ? 'Pós-Grad. (Contingencial)' : s.bloco,
          s.detalheMobiliario ? `${s.capacidade || '—'} (${s.detalheMobiliario})` : String(s.capacidade || '—'),
          `${s.semArCondicionado ? 'SEM AR (Ventilador)' : 'Ar + Ventilador'} · Datashow: ${s.datashow || 'N'} · Som: ${s.caixaSom ? 'S' : 'N'}`
        ]),
        rodapeTotal: `Estado ao vivo: Versão ${state.versaoSistema} · ${sem} ativo (${gradeAtiva.length} células na Grade) · Tolerância: +8 lugares`
      }
    },
    {
      id: 'op-impressoes',
      titulo: '2. Guia Completo de Impressões Personalizadas (A4 Paisagem)',
      subtitulo:
        'Todas as impressões preservam a ordenação e os filtros ativos da tela e omitem dados sensíveis.',
      blocos: [
        {
          titulo: 'Personalizações do Mapa, Histórico, Dossiê Anual & Projeção',
          itens: [
            'Ensalamento (Grade de Salas): imprime o quadro tradicional de ocupação e inclui automaticamente uma PÁGINA FINAL INDEPENDENTE ("Relatório Indicativo de Atenção, Capacidade & Infraestrutura") listando salas sem AC, limitações de Datashow/Som e ocorrências de tolerância +1..+8 ou >+8 como lembrete para a Comissão.',
            'Dossiê Anual Docente: consolida semestres .1 e .2 do ano (CH total, turmas, orientações, pesquisas, extensões, bolsistas creditados e licenças).',
            'Relatório Preditivo de Respostas & Projeção da Coordenação: compara demanda histórica do formulário, dias da semana preferenciais e previsão de turmas (60/65).'
          ]
        },
        {
          titulo: 'Personalizações da Grade, Mapa (6 Relatórios) e Fila de Optativas',
          itens: [
            'Grade Horária: Matriz Completa (14h–22h c/ destaque de afastamento), Por Turno ou Lista Tabular.',
            'Pesquisa & Extensão: separados (4A. Pesquisa e 4B. Extensão) exibindo Modalidade (Grupo/Núcleo vs Projeto Isolado), bolsistas (quantidade + crédito) e não-bolsistas.',
            'Entregas & Pendências, Disciplinas do Mapa, Optativas (com critérios do Departamento SSN) e Quadro de Afastamentos.'
          ]
        }
      ]
    }
  ];

  // IMPORTANT: External Form Manual NEVER mentions the .2 license-hiding rule
  const etapasLabel = isSemestre2 ? '7 etapas' : '8 etapas';
  const sec5aFimTitulo = isSemestre2
    ? '3. Etapas 05 a 07 — Pesquisa, Extensão e Sugestões'
    : '3. Etapas 05 a 08 — Pesquisa, Extensão, Programação de Licença e Sugestões';
  const sec5aFimItens = [
    'Etapa 05 (Pesquisa): selecione a modalidade entre "Grupo / Núcleo de Pesquisa" ou "Projeto Isolado (individual ou inicial)". Você é incluído(a) automaticamente; adicione colegas do SSN e externos separados por ponto e vírgula (;). Em bolsistas de graduação, informe quantidade (1, 2 ou 3 ou mais), tipo de bolsa e, opcionalmente, o(s) nome(s) completo(s) para crédito (até 100 caracteres), além de informar se há alunos de graduação não-bolsistas.',
    'Etapa 06 (Extensão): selecione Curso, Programa ou Projeto, coordenação (você já está incluído), externos, período e eventuais bolsistas.',
    ...(isSemestre2
      ? []
      : [
          'Etapa 07 (Programação de Licença): escolha sua previsão para o ano institucional seguinte (se marcar "Outro", especifique em até 20 caracteres).'
        ]),
    'Etapa Final (Sugestões e Envio): registre observações para o planejamento e clique em "Revisar e enviar" para conferir o resumo completo e receber seu comprovante em PDF por e-mail.'
  ];

  const formularioExterno: ManualSection[] = [
    {
      id: 'form-isolamento',
      titulo: `Manual de Instruções — Formulário Externo Docente (${sem})`,
      subtitulo: `Alimentador isolado em ${etapasLabel} para docentes efetivos e substitutos — Zero acesso a dados de colegas ou ao painel de gestão.`,
      blocos: [
        {
          titulo: '1. Isolamento de Dados e Acesso do Docente',
          itens: [
            `Os docentes acessam exclusivamente a URL raiz (/exec sem parâmetro ?page=dashboard), onde abre o formulário em ${etapasLabel}.`,
            'O navegador do respondente nunca recebe respostas de colegas, grade horária ou relatórios. E-mail institucional, SIAPE e CRESS trafegam apenas para o servidor seguro.',
            `Ciclo automático: semestre (${sem}) avança automaticamente pelo calendário de São Paulo, substituindo envios anteriores do mesmo docente sem duplicidade.`
          ]
        },
        {
          titulo: '2. Etapas 01 a 04 — Identificação, Disciplinas, Optativas e Orientação',
          itens: [
            'Etapa 01 (Identificação): informe seu "E-mail pessoal institucional (@id.uff.br)" (ou @uff.br). Docentes efetivos ativos selecionam seu nome na lista; docentes substitutos e novos docentes devem usar "Sou substituto(a) — informar meus dados" ou "Sou docente e não estou na lista — cadastrar" com nome completo e SIAPE.',
            'Cargo/Chefia e Licença Próx. Semestre: Pró-Reitorias exibem "Cargo/Função"; Reitoria e Outro Cargo UFF solicitam especificação (até 40 caracteres). Informe também se entrará em licença no próximo semestre.',
            'Etapa 02 (Disciplinas da Graduação): marque ao menos 4 disciplinas obrigatórias em ordem alfabética escolhendo o turno e, opcionalmente, os dias preferenciais (Seg–Sex ou "A critério da Comissão de Planejamento"). Orientações de TCC são tratadas diretamente na Etapa 04 (Orientação) e não constam na lista desta etapa. Havendo chefia ou licença no próximo semestre, é possível ativar a dispensa correspondente.',
            'Etapa 03 (Interesse em Optativas): escolha o Núcleo de Fundamentação ou "Não tenho interesse.". Utilize o botão "Ver Fila & Critérios" (e "Baixar Resumo da Fila") para consultar seu posicionamento e os critérios definidos pelo Departamento SSN e pela Comissão de Planejamento.',
            'Etapa 04 (Orientação): informe vagas para o próximo período (justificando se "Nenhum"), orientandos atuais de Graduação e Pós-Graduação e temas disponíveis (opcional).'
          ]
        },
        {
          titulo: sec5aFimTitulo,
          itens: sec5aFimItens
        }
      ]
    }
  ];

  const portalEArquitetura: ManualSection[] = [
    {
      id: 'arq-links',
      titulo: 'Guia de Links, Isolamento e Integração em Portal Institucional',
      subtitulo: 'Roteamento server-side em doGet(e) separando respondentes do painel unificado e mantendo os 2 projetos sincronizados.',
      blocos: [
        {
          titulo: 'Qual URL divulgar para cada público?',
          itens: [
            'LINK 1 — Somente para Docentes responderem (Alimentador Isolado): https://script.google.com/macros/s/<ID_DO_PROJETO_1>/exec (SEM parâmetros). Abre apenas o Formulário (Index.html).',
            'LINK 2 — Para o Portal Unificado / Secretaria / Chefia (Base Unificada): https://script.google.com/macros/s/<ID_DO_PROJETO_1>/exec?page=dashboard — HTML base integrada.',
            'LINK 3 — Projeto 2 (Planejamento / Grade): módulo sincronizado de Grade, Ensalamento 2025/2, Projeção 2027.1 e Histórico.'
          ]
        },
        {
          titulo: 'Equalização de Dados e Manuais Offline em PDF',
          itens: [
            `No Projeto 1 (Code.gs v15 + Bridge v${state.versaoSistema}), removerPiiObjeto_() bloqueia SIAPE, e-mail e CRESS antes de qualquer resposta ao navegador.`,
            'Os dois manuais oficiais em PDF (Manual_de_Operacoes_Mapa_SSN.pdf e Manual_de_Instrucoes_Formulario_SSN.pdf) são atualizados junto com cada versão do sistema.'
          ]
        }
      ],
      tabela: {
        cabecalhos: ['Público / Rota', 'URL / Endpoint no Apps Script', 'Acesso & Segurança'],
        linhas: [
          [
            'Docentes (Respondentes)',
            'PROJETO_1_URL/exec (Index.html)',
            'Apenas o Formulário; zero acesso a colegas, relatórios ou Grade interna.'
          ],
          [
            'Portal Unificado (Gestão SSN)',
            'PROJETO_1_URL/exec?page=dashboard (Dashboard.html)',
            'Base Integrada completa: Mapa de Produção + Grade/Ensalamento + Histórico + Manuais.'
          ],
          [
            'Módulo Grade (Projeto 2 Espelho)',
            'PROJETO_2_URL/exec (Index.html do P2)',
            'Grade, Ensalamento 2025/2 (+8 tolerância, botão azul Atenção), Afastamentos e Fila.'
          ]
        ],
        rodapeTotal:
          'Roteamento seguro garantido por doGet(e) + validação institucional + filtragem Zero-PII + proteção CSV CWE-1236.'
      }
    }
  ];

  return {
    geradoEm: new Date().toLocaleDateString('pt-BR'),
    versaoSistema: state.versaoSistema,
    semestreAtivo: sem,
    semestreComparacao: semComp,
    operacional,
    formularioExterno,
    portalEArquitetura,
    changelog: PROGRAM_CHANGELOG
  };
}

export function buildStandaloneManualHtml(
  bundle: DynamicManualsBundle,
  kind: 'operacional' | 'formulario'
): string {
  const sections =
    kind === 'formulario'
      ? bundle.formularioExterno
      : [...bundle.operacional, ...bundle.portalEArquitetura];

  const tituloDoc =
    kind === 'formulario'
      ? 'Manual de Instruções — Formulário Externo de Planejamento Docente'
      : 'Manual de Operações Unificadas — Mapa de Produção & Planejamento Acadêmico SSN/UFF';

  const sectionsHtml = sections
    .map(sec => {
      const blocosHtml = sec.blocos
        .map(
          bl =>
            `<div class="box"><h3>${escapeHtml(bl.titulo)}</h3><ul>${bl.itens
              .map(it => `<li>${escapeHtml(it)}</li>`)
              .join('')}</ul></div>`
        )
        .join('');
      const tabelaHtml = sec.tabela
        ? `<table><thead><tr>${sec.tabela.cabecalhos
            .map(c => `<th>${escapeHtml(c)}</th>`)
            .join('')}</tr></thead><tbody>${sec.tabela.linhas
            .map(
              ln =>
                `<tr>${ln
                  .map(cell => `<td>${escapeHtml(cell)}</td>`)
                  .join('')}</tr>`
            )
            .join('')}</tbody><tfoot><tr><td colspan="${sec.tabela.cabecalhos.length}">${escapeHtml(
            sec.tabela.rodapeTotal
          )}</td></tr></tfoot></table>`
        : '';

      return `<section class="sec"><div class="sec-hdr"><h2>${escapeHtml(sec.titulo)}</h2><p>${escapeHtml(
        sec.subtitulo
      )}</p></div>${blocosHtml}${tabelaHtml}</section>`;
    })
    .join('');

  const changelogHtml =
    kind === 'operacional'
      ? `<section class="sec"><div class="sec-hdr"><h2>3. Histórico Recente de Atualizações do Sistema</h2><p>Registros evolutivos sincronizados até a versão ${escapeHtml(
          bundle.versaoSistema
        )}</p></div>${bundle.changelog
          .slice(0, 4)
          .map(
            ch =>
              `<div class="box"><h3>Versão ${escapeHtml(ch.versao)} (${escapeHtml(
                ch.data
              )}) — ${escapeHtml(ch.destaque)}</h3><ul>${ch.mudancas
                .map(m => `<li>${escapeHtml(m)}</li>`)
                .join('')}</ul></div>`
          )
          .join('')}</section>`
      : '';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(tituloDoc)}</title>
<style>
  @page { size: A4 portrait; margin: 14mm 15mm; }
  * { box-sizing: border-box; }
  body { font-family: "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif; color: #0F2E12; background: #FFFFFF; margin: 0; font-size: 10pt; line-height: 1.5; }
  .hero { background: #1B4332; color: #FFFFFF; padding: 14px 18px; border-bottom: 4px solid #D4A017; border-radius: 6px; margin-bottom: 14px; }
  .hero small { display: block; text-transform: uppercase; letter-spacing: 0.08em; color: #F0C44D; font-weight: 700; font-size: 8pt; }
  .hero h1 { font-family: Georgia, serif; margin: 4px 0 3px; font-size: 15pt; line-height: 1.25; color: #FFFFFF; }
  .hero .meta { font-size: 8.5pt; color: #DFECE2; }
  .sec { margin-bottom: 14px; }
  .sec-hdr { border-bottom: 2px solid #2F6B4F; padding-bottom: 4px; margin-bottom: 8px; }
  .sec-hdr h2 { font-family: Georgia, serif; color: #1B4332; margin: 0; font-size: 12pt; }
  .sec-hdr p { margin: 2px 0 0; font-size: 8.5pt; color: #46584A; }
  .box { background: #F5F8F3; border: 1px solid #D9E3D3; border-radius: 6px; padding: 9px 12px; margin-bottom: 8px; page-break-inside: avoid; }
  .box h3 { margin: 0 0 4px; font-size: 9.5pt; color: #173A2A; }
  .box ul { margin: 0; padding-left: 16px; }
  .box li { margin-bottom: 3px; font-size: 9pt; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 8.2pt; page-break-inside: avoid; }
  th { background: #2F6B4F; color: #FFFFFF; text-align: left; padding: 5px 7px; border: 1px solid #25563E; }
  td { padding: 4px 7px; border: 1px solid #D9E3D3; vertical-align: top; }
  tbody tr:nth-child(even) td { background: #F5F8F3; }
  tfoot td { background: #FAF3DC; border: 1px solid #D4A017; font-weight: 600; color: #5B4314; }
  .footer { margin-top: 16px; border-top: 1px solid #D9E3D3; padding-top: 6px; font-size: 8pt; color: #46584A; display: flex; justify-content: space-between; }
</style>
</head>
<body>
  <header class="hero">
    <small>Universidade Federal Fluminense · Escola de Serviço Social · Departamento SSN</small>
    <h1>${escapeHtml(tituloDoc)}</h1>
    <div class="meta">Versão ${escapeHtml(bundle.versaoSistema)} · Semestre Ativo: ${escapeHtml(
    bundle.semestreAtivo
  )} (Base Ref. ${escapeHtml(bundle.semestreComparacao)}) · Gerado em ${escapeHtml(bundle.geradoEm)}</div>
  </header>
  ${sectionsHtml}
  ${changelogHtml}
  <footer class="footer">
    <span>SSN / ESS / UFF — Plataforma Unificada (Zero-PII · CWE-1236)</span>
    <span>Documento Oficial · v${escapeHtml(bundle.versaoSistema)}</span>
  </footer>
</body>
</html>`;
}
