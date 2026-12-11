import {
  gerarCodigoTurmaOptativa,
  getApelidoDocente,
  toCodCompleto,
  toCodCurto,
  chaveNormalizada
} from './normalization';
import type {
  AfastamentoRow,
  AlocacaoGrade,
  CriterioFilaItem,
  DisciplinaCatalogo,
  DocenteUnificado,
  DossieAnualRegistro,
  DriveLinkItem,
  EmentaRegistro,
  FilaOptativaItem,
  FilaStatusCode,
  HistoricoSemestreSnapshot,
  MapaSemestreData,
  ProjecaoDisciplinaCurso,
  SalaCadastro,
  UnifiedPlatformState
} from './types';

export const INITIAL_DRIVE_LINKS: DriveLinkItem[] = [
  {
    id: 'drv-mapa',
    titulo: 'Planilha Mapa de Produção Docente',
    tipo: 'sheet',
    url: 'https://docs.google.com/spreadsheets/d/1-ULd2TdpL9HvHGBjFxXqLpX24g937_KvAe_0D4q1KKE/edit',
    modulo: 'mapa',
    descricao: 'Base central das respostas do Formulário Externo (Abas Disciplinas, Optativas, Orientação, Pesquisa, Extensão, Licenças e Sugestões).'
  },
  {
    id: 'drv-fila',
    titulo: 'Planilha Fila de Optativas',
    tipo: 'sheet',
    url: 'https://docs.google.com/spreadsheets/d/1L_toe7u8uQ0WOJdlBlW0a7rjc1Z-WFXhlG0T5X3ABOo/edit',
    modulo: 'fila',
    descricao: 'Controle oficial da Fila de Interesse de Optativas (26 docentes, blocos de chamada e histórico semestral).'
  },
  {
    id: 'drv-afast',
    titulo: 'Planilha Afastamentos & Licenças',
    tipo: 'sheet',
    url: 'https://docs.google.com/spreadsheets/d/1w8u73hRY5AENtAqACp_PnP95goT8CTQYhBE5EHKQ9aE/edit',
    modulo: 'afastamentos',
    descricao: 'Registro de afastamentos homologados em plenária (Pós-Doutorado, Capacitação, Saúde, Prêmio).'
  },
  {
    id: 'drv-cad',
    titulo: 'Planilha Cadastro Docentes (Servidor)',
    tipo: 'sheet',
    url: 'https://docs.google.com/spreadsheets/d/1kCtdWZ0TG22nUibUUbbmuCD9oxcfu_fPf2k841ud2B0/edit',
    modulo: 'cadastros',
    descricao: 'Cadastro institucional mantido em servidor (SIAPE e e-mails protegidos fora do navegador).'
  },
  {
    id: 'drv-quadro',
    titulo: 'Documento Quadro de Horários',
    tipo: 'doc',
    url: 'https://docs.google.com/document/d/1u9WE2eJOXorIvyGOjn7sNAleFo1im7GS7T2wJVj_JDY/edit',
    modulo: 'grade',
    descricao: 'Documento oficial do Quadro de Horários para divulgação à comunidade acadêmica.'
  },
  {
    id: 'drv-ens',
    titulo: 'Documento Ensalamento',
    tipo: 'doc',
    url: 'https://docs.google.com/document/d/1SMjLKIB2fyMA5LedgMjz0h2ArW_gR_ILy5jagmiKaJM/edit',
    modulo: 'ensalamento',
    descricao: 'Mapa de distribuição de salas do Bloco E e Espaço Avançado (folhas de porta).'
  }
];

export const INITIAL_CRITERIOS_FILA: CriterioFilaItem[] = [
  // 1. Critérios Atuais (Vigentes)
  {
    id: 'crit-vig-1',
    codigo: 'VIG-01',
    categoria: 'vigente',
    titulo: 'Vigência do Pedido',
    descricao: 'O pedido via formulário cria a possibilidade de ministrar optativa a partir do ano seguinte (ex.: pedido em 2026.2 gera aptidão em 2027.2).',
    fonteAuditavel: 'Formulários SSN',
    ativo: true
  },
  {
    id: 'crit-vig-2',
    codigo: 'VIG-02',
    categoria: 'vigente',
    titulo: 'Interstício Mínimo de 4 Semestres',
    descricao: 'O(a) docente não pode ter ministrado disciplina optativa nos últimos 4 semestres letivos.',
    fonteAuditavel: 'Histórico Optativas SSN',
    ativo: true
  },
  {
    id: 'crit-vig-3',
    codigo: 'VIG-03',
    categoria: 'vigente',
    titulo: 'Licenças e Afastamentos',
    descricao: 'Ausência de licença ou afastamento no semestre requerido; se houver licença legal, reserva a prioridade no retorno.',
    fonteAuditavel: 'Planilha Afastamentos & Mapa',
    ativo: true
  },
  {
    id: 'crit-vig-4',
    codigo: 'VIG-04',
    categoria: 'vigente',
    titulo: 'Disponibilidade em Grade Horária',
    descricao: 'A disciplina proposta precisa encaixar na grade horária do curso sem choque de sala ou horário obrigatório do período.',
    fonteAuditavel: 'Grade Horária SSN',
    ativo: true
  },
  {
    id: 'crit-vig-5',
    codigo: 'VIG-05',
    categoria: 'vigente',
    titulo: 'Permanência e Rotatividade (~8 semestres)',
    descricao: 'Permanecer solicitando até ser atendido(a) e, após ofertar a optativa, migrar para o final da fila (ciclo estimado de 4 anos / 8 semestres).',
    fonteAuditavel: 'Fila de Optativas SSN',
    ativo: true
  },
  {
    id: 'crit-vig-6',
    codigo: 'VIG-06',
    categoria: 'vigente',
    titulo: 'Deliberação Departamental & Comissão de Planejamento',
    descricao: 'O Departamento SSN e a Comissão de Planejamento definem semestralmente a quantidade de turmas optativas ofertadas conforme a demanda e deliberam sobre casos excepcionais em plenária.',
    fonteAuditavel: 'Atas Departamentais & Comissão SSN',
    ativo: true
  },
  // 2. Gestão, Sincronização e Adiamentos
  {
    id: 'crit-ges-1',
    codigo: 'GES-01',
    categoria: 'gestao',
    titulo: 'Sincronização Obrigatória Fila × Grade',
    descricao: 'Toda oferta confirmada em Grade (OP) desloca automaticamente o(a) docente ao fim da fila e reinicia a quarentena de 4 semestres, evitando ofertas fora de ordem.',
    fonteAuditavel: 'Grade × Fila SSN',
    ativo: true
  },
  {
    id: 'crit-ges-2',
    codigo: 'GES-02',
    categoria: 'gestao',
    titulo: 'Regra de Adiamento Controlado ("Pulo" Limitado)',
    descricao: 'Máximo 1 adiamento voluntário sem perda de posição; no 2º consecutivo vai para o fim da fila. Licença legal garante até 2 semestres preservando a ponta; incompatibilidade de grade não consome o limite.',
    fonteAuditavel: 'Atas & Formulário SSN',
    ativo: true
  },
  {
    id: 'crit-ges-3',
    codigo: 'GES-03',
    categoria: 'gestao',
    titulo: 'Renovação Semestral Obrigatória',
    descricao: 'Confirmar interesse semestralmente no Formulário de Planejamento mantendo ementa atualizada; omissão sem justificativa aplica penalidade de -10 pts ou fim da fila.',
    fonteAuditavel: 'Formulário Mapa SSN',
    ativo: true
  },
  {
    id: 'crit-ges-4',
    codigo: 'GES-04',
    categoria: 'gestao',
    titulo: 'Entrada de Novos Docentes / Estágio Probatório',
    descricao: 'Ingressa após o último docente da fila vigente; em ingresso simultâneo no mesmo semestre, ordena-se pela Tabela de Pontuação Objetiva e CH na graduação.',
    fonteAuditavel: 'Cadastro & Tabela Pontuação',
    ativo: true
  },
  // 3. Tabela de Pontuação Objetiva (Desempate e Ingresso)
  {
    id: 'crit-pts-1',
    codigo: 'PTS-01',
    categoria: 'pontuacao',
    titulo: 'Antiguidade na Fila de Espera',
    descricao: 'Tempo contínuo de espera com renovação ativa sem ter sido contemplado(a).',
    pontuacao: '10,0 pts / semestre de espera',
    fonteAuditavel: 'Formulários SSN',
    ativo: true
  },
  {
    id: 'crit-pts-2',
    codigo: 'PTS-02',
    categoria: 'pontuacao',
    titulo: 'Ensino Regular na Graduação (últimos 4 sem.)',
    descricao: '1,0 pt por disciplina obrigatória ministrada na graduação nos últimos 4 semestres (teto de 8,0 pts).',
    pontuacao: '0 a 8,0 pts (teto 8)',
    fonteAuditavel: 'Grade SSN últimos 4 sem.',
    ativo: true
  },
  {
    id: 'crit-pts-3',
    codigo: 'PTS-03',
    categoria: 'pontuacao',
    titulo: 'Interstício / Ineditismo',
    descricao: '1,5 pt por semestre adicional após cumprir 4 semestres sem ministrar optativa; docente que nunca ministrou recebe 6,0 pts fixos.',
    pontuacao: '0 a 6,0 pts (ou 6,0 fixo)',
    fonteAuditavel: 'Histórico Optativas SSN',
    ativo: true
  },
  {
    id: 'crit-pts-4',
    codigo: 'PTS-04',
    categoria: 'pontuacao',
    titulo: 'Chefia ou Gestão Departamental',
    descricao: 'Exercício de chefia, coordenação ou vice-direção nos últimos 2 semestres letivos.',
    pontuacao: '0 ou 3,0 pts',
    fonteAuditavel: 'Portarias / Identificação',
    ativo: true
  },
  {
    id: 'crit-pts-5',
    codigo: 'PTS-05',
    categoria: 'pontuacao',
    titulo: 'Não Renovação Semestral',
    descricao: 'Omissão na confirmação semestral via formulário sem licença formal registrada.',
    pontuacao: '-10,0 pts (ou fim da fila)',
    fonteAuditavel: 'Formulário Semestral SSN',
    ativo: true
  },
  // 4. Opção Departamental de Oferta de Optativas
  {
    id: 'crit-prg-1',
    codigo: 'DEP-01',
    categoria: 'prograd',
    titulo: 'Opção de Oferta Departamental de Optativas',
    descricao: 'Por decisão do Departamento SSN e da Comissão de Planejamento, diante da procura discente e disponibilidade docente, o quantitativo semestral de turmas optativas pode ser ajustado diretamente na Opção do Planejamento.',
    pontuacao: 'Dep./Comissão',
    fonteAuditavel: 'Departamento SSN & Comissão de Planejamento',
    ativo: true
  },
  // 5. Minuta Artigos 1º a 3º
  {
    id: 'crit-min-1',
    codigo: 'ART-01',
    categoria: 'minuta',
    titulo: 'Art. 1º — Ingresso, Precedência e Vigência',
    descricao: 'Ingresso mediante manifestação no Formulário SSN após o último da fila vigente (§1º); simultaneidade ordenada pela Tabela de Pontuação (§2º); pedido gera aptidão a partir do ano letivo subsequente (§3º).',
    fonteAuditavel: 'Minuta SSN/ESS',
    ativo: true
  },
  {
    id: 'crit-min-2',
    codigo: 'ART-02',
    categoria: 'minuta',
    titulo: 'Art. 2º — Elegibilidade e Sincronização com a Grade',
    descricao: 'Requer ausência de oferta optativa nos últimos 4 semestres, ausência de afastamento e compatibilidade horária (§1º). Oferta confirmada desloca o(a) docente ao final da fila e reinicia a contagem (§2º).',
    fonteAuditavel: 'Minuta SSN/ESS',
    ativo: true
  },
  {
    id: 'crit-min-3',
    codigo: 'ART-03',
    categoria: 'minuta',
    titulo: 'Art. 3º — Renovação, Adiamentos e Desempate',
    descricao: 'Renovação obrigatória a cada semestre (§1º); máx. 1 recusa voluntária preservando posição, 2ª vai ao fim da fila, afastamento legal até 2 semestres (§2º); empate resolvido por maior CH em graduação no último semestre (§3º).',
    fonteAuditavel: 'Minuta SSN/ESS',
    ativo: true
  }
];

const CARGOS_SEED: Record<string, string> = {
  'ADRIANA SOARES DUTRA': 'Coordenação de Pós-Graduação',
  'ANA LIVIA ADRIANO': 'Coordenação de Curso ESS',
  'ANA PAULA ORNELLAS MAURIEL': 'Coordenação de Pós-Graduação',
  'ANDRE AUGUSTO PEREIRA BRANDAO': 'Na Proex (Extensão)',
  'EBLIN JOSEPH FARAGE': 'Direção ESS',
  'EMILIE FAEDO DELLA GIUSTINA': 'Vice-Direção ESS',
  'JOAO BOSCO HORA GOIS': 'Coordenação de Pós-Graduação',
  'JUSSARA FRANCISCA DE ASSIS DOS SANTOS': 'Coordenação de Estágio',
  'MARCO MARQUES PESTANA DE AGUIAR GUEDES': 'Chefia de Departamento SSN',
  'MONICA DE CASTRO MAIA SENNA': 'Vice-Coordenação de Pós-Graduação',
  'PAULA DOS SANTOS KROPF': 'Coordenação de Extensão',
  'ROBSON ROBERTO DA SILVA': 'Subcoordenação de Curso ESS',
  'SANDRA REGINA VAZ DA SILVA': 'Subchefia de Departamento SSN',
  'TATHIANA MEYRE DA SILVA GOMES': 'Vice-Coordenação de Pós-Graduação',
  'ANGELA MAGALHAES VASCONCELOS': 'Outro Cargo UFF limitante de hora em Sala de Aula'
};

/**
 * Deduplicated, canonical SSN faculty list (no SIAPE or Email exposed to client state).
 */
const DOCENTES_NOMES_RAW = [
  'ADRIANA RAMOS',
  'ADRIANA SOARES DUTRA',
  'ADRIANYCE ANGELICA SILVA DE SOUSA',
  'ANA CAROLINA BRANDAO VAZQUEZ',
  'ANA CRISTINA OLIVEIRA DE OLIVEIRA',
  'ANA LIVIA ADRIANO',
  'ANA PAULA ORNELLAS MAURIEL',
  'ANDRE AUGUSTO PEREIRA BRANDAO',
  'ANDREA ARAUJO DO VALE',
  'ANGELA MAGALHAES VASCONCELOS',
  'ANTONIO CESAR PIMENTEL CALDEIRA',
  'AUREA CRISTINA SANTOS DIAS',
  'CAMILA CARDUZ ROCHA',
  'DOUGLAS RIBEIRO BARBOZA',
  'EBE CAMPINHA DOS SANTOS',
  'EBLIN JOSEPH FARAGE',
  'ELIANE MARTINS DE SOUZA GUIMARAES',
  'EMILIE FAEDO DELLA GIUSTINA',
  'ETHIENE DA PURIFICACAO DOS ANJOS SANTOS',
  'FABIO DO NASCIMENTO SIMAS',
  'FRANCINE HELFREICH COUTINHO DOS SANTOS',
  'FRANCISCO HENRIQUE DA COSTA ROZENDO',
  'GLEYCE FIGUEIREDO DE LIMA',
  'GUSTAVO FRANCA GOMES',
  'IVAN DUCATTI',
  'JACQUELINE ALINE BOTELHO LIMA',
  'JANAINA ALBUQUERQUE DE CAMARGO',
  'JAVIER BLANK',
  'JOAO BOSCO HORA GOIS',
  'JULIA APARECIDA SOARES DE PAULA',
  'JULIANO ZANCANELO REZENDE',
  'JUSSARA FRANCISCA DE ASSIS DOS SANTOS',
  'KATIA REGINA DE SOUZA LIMA',
  'LARISSA DAHMER PEREIRA',
  'LENAURA DE VASCONCELOS COSTA LOBATO',
  'LETICIA BATISTA DA SILVA',
  'LUCI FARIA PINHEIRO',
  'LUCIA MARIA DA SILVA SOARES',
  'LUCILIA CARVALHO DA SILVA',
  'LUIZ MARCOS DE LIMA JORGE',
  'LUZIA HELENA GALAXE DE LIMA',
  'MARCO MARQUES PESTANA DE AGUIAR GUEDES',
  'MARIA CRISTINA PAULO RODRIGUES',
  'MONICA DE CASTRO MAIA SENNA',
  'PAULA DOS SANTOS KROPF',
  'PRISCILA KEIKO COSSUAL SAKURADA',
  'ROBSON ROBERTO DA SILVA',
  'RODRIGO SILVA LIMA',
  'SANDRA REGINA VAZ DA SILVA',
  'SULAMITA BEZERRA DE LIMA',
  'TATHIANA MEYRE DA SILVA GOMES',
  'TATIANA DAHMER PEREIRA',
  'TATIANA RANGEL REIS',
  'VALERIA ROSA BICUDO'
];

const NIVEIS_SEED: Record<string, string> = {
  'ADRIANA RAMOS': 'Associado II',
  'ADRIANA SOARES DUTRA': 'Associado III',
  'ANA CRISTINA OLIVEIRA DE OLIVEIRA': 'Adjunto IV',
  'ANGELA MAGALHAES VASCONCELOS': 'Associado IV',
  'CAMILA CARDUZ ROCHA': 'Adjunto II',
  'EBLIN JOSEPH FARAGE': 'Associado III',
  'FABIO DO NASCIMENTO SIMAS': 'Adjunto III',
  'GUSTAVO FRANCA GOMES': 'Adjunto III',
  'JACQUELINE ALINE BOTELHO LIMA': 'Associado II',
  'KATIA REGINA DE SOUZA LIMA': 'Titular',
  'LENAURA DE VASCONCELOS COSTA LOBATO': 'Titular',
  'MARCO MARQUES PESTANA DE AGUIAR GUEDES': 'Adjunto III',
  'PAULA DOS SANTOS KROPF': 'Adjunto IV',
  'RODRIGO SILVA LIMA': 'Associado I'
};

export const INITIAL_DOCENTES: DocenteUnificado[] = DOCENTES_NOMES_RAW.map(nome => {
  const isEthiene = nome === 'ETHIENE DA PURIFICACAO DOS ANJOS SANTOS';
  return {
    id: 'doc-' + chaveNormalizada(nome),
    nome,
    apelido: getApelidoDocente(nome),
    nivel: isEthiene ? 'Substituto' : NIVEIS_SEED[nome] || 'Adjunto III',
    tipo: isEthiene ? ('Substituto' as const) : ('Docente' as const),
    ativo: true,
    confirmado: true,
    cargo: CARGOS_SEED[nome] || '',
    chMax: '',
    temEmailCadastrado: true
  };
});

const DISCIPLINAS_OBRIG_MAP: Record<string, string> = {
  DISPENSADO: 'Dispensado por cargo de chefia',
  SSN00284: 'ACUMULAÇÃO CAPITALISTA E QUESTÃO SOCIAL-A',
  SSN00143: 'CIDADANIA, DIREITOS SOCIAIS E ESPAÇOS SÓCIO-POLÍTICOS',
  SSN00285: 'DIREITOS HUMANOS E LEGISLAÇÃO SOCIAL',
  SSN00289: 'FAMÍLIAS, POLÍTICAS SOCIAIS E SERVIÇO SOCIAL NO BRASIL',
  SSN00290: 'FORMAÇÃO SOCIAL BRASILEIRA',
  SSN00291: 'FUNDAMENTOS HISTÓRICOS E TEÓRICO-METODOLÓGICOS DO SERVIÇO SOCIAL I-A',
  SSN00292: 'FUNDAMENTOS HISTÓRICOS E TEÓRICO-METODOLÓGICOS DO SERVIÇO SOCIAL II-A',
  SSN00293: 'FUNDAMENTOS HISTÓRICOS E TEÓRICO-METODOLÓGICOS DO SERVIÇO SOCIAL III-A',
  SSN00294: 'FUNDAMENTOS HISTÓRICOS TEÓRICOS E METODOLÓGICOS DO SERVIÇO SOCIAL - IV',
  SSN00295: 'FUNDAMENTOS ONTOLÓGICOS DA ÉTICA E ÉTICA PROFISSIONAL',
  SSN00296: 'INTRODUÇÃO À CRÍTICA DA ECONOMIA POLÍTICA',
  SSN00298: 'INTRODUÇÃO AO SERVIÇO SOCIAL-A',
  SSN00299: 'INTRODUÇÃO AOS ESTUDOS FILOSÓFICOS - A',
  SSN00300: 'MOVIMENTOS SOCIAIS E SERVIÇO SOCIAL',
  SSN00322: 'OFICINA DE SUPERVISÃO DE ESTÁGIO EM SERVIÇO SOCIAL',
  SSN00323: 'OFICINA DE SUPERVISÃO DE ESTÁGIO II',
  SSN00301: 'OFICINA TEÓRICO-PRÁTICA DO SERVIÇO SOCIAL I-A',
  SSN00302: 'OFICINA TEÓRICO-PRÁTICA DO SERVIÇO SOCIAL II-A',
  SSN00306: 'PENSAMENTO SOCIAL I-A',
  SSN00311: 'PENSAMENTO SOCIAL II - A',
  SSN00307: 'PESQUISA SOCIAL E SERVIÇO SOCIAL',
  SSN00308: 'PLANEJAMENTO SOCIAL E SERVIÇO SOCIAL',
  SSN00309: 'POLÍTICA SOCIAL I - A',
  SSN00310: 'POLÍTICA SOCIAL II - A',
  SSN00313: 'QUESTÃO ÉTNICO-RACIAL NO BRASIL E SERVIÇO SOCIAL',
  SSN00314: 'QUESTÃO URBANA, AGRÁRIA E AMBIENTAL',
  SSN00315: 'RELAÇÕES SOCIAIS DE GÊNERO, QUESTÃO SOCIAL E SERVIÇO SOCIAL',
  SSN00316: 'SERVIÇO SOCIAL E OS ESPAÇOS SÓCIO-OCUPACIONAIS',
  SSN00317: 'SUPERVISÃO ACADÊMICA DE ESTÁGIO I-A',
  SSN00318: 'SUPERVISÃO ACADÊMICA DE ESTÁGIO II - A',
  SSN00319: 'SUPERVISÃO ACADÊMICA DE ESTÁGIO III - A',
  SSN00320: 'TEORIA POLÍTICA',
  SSN00321: 'UNIVERSIDADE E PRODUÇÃO DO CONHECIMENTO'
};

const DISCIPLINAS_LEGADO_MAP: Record<string, string> = {
  SSN00280: 'TÓPICOS VARIÁVEIS DA VIDA SOCIAL E DA FORMAÇÃO SOCIAL BRASILEIRA',
  SSN00281: 'TÓPICOS VARIÁVEIS EM FUNDAMENTOS DO SERVIÇO SOCIAL',
  SSN00282: 'TÓPICOS VARIÁVEIS EM POLÍTICAS SOCIAIS E SERVIÇO SOCIAL'
};

export const INITIAL_CATALOGO_DISCIPLINAS: DisciplinaCatalogo[] = [
  ...Object.entries(DISCIPLINAS_OBRIG_MAP).map(([codigo, nome]) => ({
    codigo: toCodCompleto(codigo),
    codCurto: toCodCurto(codigo),
    nome,
    tipo: 'Obrigatoria' as const,
    fixa: true
  })),
  ...Object.entries(DISCIPLINAS_LEGADO_MAP).map(([codigo, nome]) => ({
    codigo: toCodCompleto(codigo),
    codCurto: toCodCurto(codigo),
    nome,
    tipo: 'Optativa' as const,
    enfase: 'Tópicos Variáveis (Grade)',
    fixa: true
  })),
  { codigo: 'EV', codCurto: 'EV', nome: 'Evento / Atividade Departamental', tipo: 'ev', fixa: true },
  { codigo: 'PLEN', codCurto: 'PLEN', nome: 'Reuniões Plenárias e Colegiados', tipo: 'ev', fixa: true },
  { codigo: 'ESPAV', codCurto: 'ESPAV', nome: 'Espaço Avançado UFF', tipo: 'ev', fixa: true }
];

const RAW_GRADE_2026_2 = `321|K2|414|5|14-18|Kátia Lima|1V
298|L8|414|4|14-18|Luzia Galaxe|1V
299|L0|414|2|14-18|Luiz Marcos|1V
321|K1|207|4|18-22|Kátia Lima|1N
298|P2|414|5|18-22|Priscila Keiko|1N
299|L7|207|2|18-22|Luiz Marcos|1N
291|A9|207|5|18-22|Áurea Dias|2N
320|L2|414|1|18-22|Lenaura Lobato|2N
296|A7|414|4|18-22|Andréa Vale|2N
284|F3|218|2|14-18|Henrique Rozendo|3V
290|L3|207|5|14-18|Letícia Batista|3V
306|T2|214|1|14-18|Tatiana Dahmer|3V
309|L2|414|3|14-18|Lenaura Lobato|3V
292|E1|207|4|14-18|Ebe Campinha|3V
284|J0|401|1|18-22|Javier Blank|3N
292|A1|201|4|18-22|Adriana Ramos|3N
306|A3|216|5|18-22|Ana Cristina Oliveira|3N
309|F3|218|3|18-22|Henrique Rozendo|3N
290|D1|401|2|18-22|Douglas Barboza|3N
315|C1|218|4|14-18|Camila Carduz|4V
313|S1|410|2|14-18|Sandra Vaz|4V
310|A8|414|2|18-22|Ângela Vasconcelos|4N
311|J0|414|3|18-22|Javier Blank|4N
293|S3|201|5|18-22|Ana Carolina Vazquez|4N
315|A3|207|1|18-22|Ana Cristina Oliveira|4N
313|J1|214|4|18-22|Jacqueline Botelho|4N
308|L6|207|1|14-18|Lucília Carvalho|5V
316|L9|218|3|14-18|Luzia Galaxe|5V
295|F1|203|4|14-18|Fábio Simas|5V
307|S4|214|2|14-18|Ethiene Santos|5V
294|J8|203|5|14-18|Juliano Zancanelo|5V
308|M2|401|3|18-22|Mônica Senna|5N
316|L3|218|5|18-22|Letícia Batista|5N
294|G1|401|4|18-22|Gleyce Figueiredo|5N
295|A2|218|2|18-22|Adrianyce Angélica|5N
307|J2|201|1|18-22|Janaína Camargo|5N
301|T3|205|1|14-18|Tatiana Reis|6V
317|J2|205|2|14-18|Janaína Camargo|6V
285|G2|218|1|18-22|Gustavo Gomes|6N
317|A1|317|2|18-22|Adriana Ramos|6N
317|E3|201|2|18-22|Eliane Guimarães|6N
317|C1|319|2|18-22|Camila Carduz|6N
301|L5|205|3|18-22|Lúcia Soares|6N
301|S3|203|3|18-22|Ana Carolina Vazquez|6N
289|S4|218|4|18-22|Ethiene Santos|6N
318|F1|201|2|14-18|Fábio Simas|7V
302|G1|205|4|14-18|Gleyce Figueiredo|7V
314|I1|205|3|14-18|Ivan Ducatti/Ana Carolina Vazquez|7V
300|F2|414|1|14-18|Francine Helfreich|7V
302|E3|201|3|18-22|Eliane Guimarães|7N
302|L6|205|1|18-22|Lucília Carvalho|7N
318|R3|315|2|18-22|Rodrigo Silva Lima|7N
318|P1|Espaço Avançado|2|18-22|Paula Kropf|7N
318|J6|203|2|18-22|Jussara Assis|7N
318|J8|410|2|18-22|Juliano Zancanelo|7N
300|T2|205|4|18-22|Tatiana Dahmer|7N
314|J1|401|5|18-22|Jacqueline Botelho|7N
307|T3|201|4|14-18|Tatiana Reis|8V
319|F2|203|2|14-18|Francine Helfreich|8V
307|P2|216|3|18-22|Priscila Keiko|8N
319|E1|313|2|18-22|Ebe Campinha|8N
319|L4|312|2|18-22|Luci Faria|8N
322|L5|205|2|18-22|Lúcia Soares|9N
323|J5|214|2|18-22|Júlia de Paula|10N
143|I1|201|5|14-16|Ivan Ducatti/Ethiene Santos|EX
143|I2|201|5|16-18|Ivan Ducatti/Ethiene Santos|EX
281|A9|218|5|14-18|Áurea Dias|OP|Sócio-jurídico
280|G2|218|1|14-18|Gustavo Gomes|OP|Ecossocialismo e direitos socioambientais
280|J5|216|4|18-22|Júlia de Paula|OP|Representação artística da barbárie
281|S2|216|2|18-22|Sulamita Bezerra|OP|
281|A7|216|2|14-18|Andréa Vale|OP|Tecnologia, sociedade e educação
282|A8|207|2|14-18|Ângela Vasconcelos|OP|Migração e refúgio
282|R2|207|3|18-22|Robson Roberto|OP|Política de assistência social
EV||201|1|14-18||EV|UFFESPA
EV||203|1|14-18||EV|UFFESPA
EV||207|3|14-18||EV|Plenária departamental e colegiado
EV||214|3|14-18||EV|Círculo de Cultura
EV||216|3|14-18||EV|Círculo de Cultura
EV||401|1|14-18||EV|Pré-vestibular
EV||401|2|14-18||EV|Pré-vestibular
EV||401|3|14-18||EV|Pré-vestibular
EV||401|4|14-18||EV|Pré-vestibular
EV||401|5|14-18||EV|Pré-vestibular`;

function parseRawGrade(raw: string): AlocacaoGrade[] {
  return raw
    .trim()
    .split('\n')
    .map((line, i) => {
      const p = line.split('|');
      return {
        id: i + 1,
        cod: toCodCompleto(p[0]),
        turma: p[1],
        sala: p[2],
        dia: Number(p[3]) as 1 | 2 | 3 | 4 | 5,
        hor: p[4],
        prof: p[5],
        per: p[6],
        x: p[7] || ''
      };
    });
}

const RAW_AFASTAMENTOS = `2027|Tathiana Gomes|01.03.2027|29.02.2028|Ata set/2026|Pós-Doutorado
2027|Lucia Soares|01.03.2027|29.02.2028|Ata set/2026|Pós-Doutorado
2027|Luci Faria|15.01.2027|14.12.2027|Ata set/2026|Pós-Doutorado
2027|Douglas Barboza|02.03.2027|29.02.2028|Ata set/2026|Pós-Doutorado
2027|João Bosco|01.03.2027|29.02.2028|Ata set/2026|Pós-Doutorado
2027|Lenaura Lobato|01.04.2027|30.06.2027|Ata set/2026|Licença Capacitação
2027|Emilie Faedo|19.04.2027|18.07.2027|Ata set/2026|Licença Capacitação
2027|Ebe Campinha|16.08.2027|13.11.2027|Ata set/2026|Licença Capacitação
2027|Janaína Camargo|01.04.2027|29.06.2027|Ata set/2026|Licença Capacitação
2026|Luiz Marcos|31.10.2025|01.02.2026|Ata set/2026|Licença Saúde
2026|Fábio Simas|18.08.2025|17.08.2026|Ata maio/2025|Pós-Doutorado
2026|Rodrigo Silva Lima|11.08.2025|10.08.2026|Ata maio/2025|Pós-Doutorado
2026|Lucília Carvalho|01.08.2025|31.07.2026|Ata maio/2025|Pós-Doutorado
2026|Priscila Keiko|23.03.2026|21.06.2026||Licença Capacitação
2026|Gleyce Figueiredo|01.04.2026|29.06.2026||Licença Capacitação
2026|Maria Cristina|30.06.2026|29.06.2027||Pós-Doutorado
2026|Larissa Dahmer|05.08.2026|02.11.2026||Licença Capacitação
2026|Valéria Bicudo|04.08.2026|01.11.2026||Licença Capacitação
2026|Maria Cristina Gramling|01.01.2010|31.12.2026|Ata dez/2009|Licença Cônjuge
2026|César Caldeira|01.01.2026|31.12.2026|Ata maio/2025|Licença prêmio
2026|Miriam Reis|01.01.2026|31.12.2026||Aposentadoria
2025|Adriana Ramos|01.04.2025|31.03.2026||Pós-Doutorado
2025|Ana Cristina Oliveira|01.07.2025|30.04.2026||Pós-Doutorado
2025|Andrea Araujo Do Vale|18.08.2024|17.08.2025||Pós-Doutorado
2025|Larissa Dahmer Pereira|19.08.2024|18.08.2025||Pós-Doutorado
2025|Leticia Batista Da Silva|05.08.2024|04.08.2025||Pós-Doutorado
2025|Julia Aparecida De Paula|17.03.2025|14.06.2025||Licença Capacitação
2025|Robson Roberto Da Silva|21.03.2025|28.06.2025||Licença Capacitação
2024|Priscila Keiko|04.09.2023|03.09.2024|Ata Jul/24|Pós-Doutorado
2024|Emilie Faedo|01.01.2024|31.12.2024|Ata Jul/24|Pós-Doutorado
2024|Lucília Carvalho|21.08.2023|21.11.2023|Ata Jul/24|Licença Capacitação
2024|Lenaura Lobato|21.09.2023|20.12.2023|Ata Jul/24|Licença Capacitação
2024|Janaína Albuquerque|01.02.2024|30.01.2025|Ata nov/24|Pós-Doutorado
2024|Tatiana Dahmer|01.02.2024|30.01.2025|Ata nov/24|Pós-Doutorado
2024|Kátia Lima|19.02.2024|19.02.2025|Ata dez/24|Pós-Doutorado`;

const INITIAL_AFASTAMENTOS: AfastamentoRow[] = RAW_AFASTAMENTOS.trim()
  .split('\n')
  .map((line, i) => {
    const p = line.split('|');
    return {
      id: `af-${i + 1}`,
      ano: p[0],
      professor: p[1],
      inicio: p[2],
      fim: p[3],
      plenaria: p[4],
      modalidade: p[5],
      origem: 'Planilha Afastamentos'
    };
  });

const RAW_FILA: Array<{
  docente: string;
  prioridade: string;
  statusFila: FilaStatusCode;
  optativaNaGrade: string;
  situacaoPrevisao: string;
}> = [
  { docente: 'Valeria Rosa Bicudo', prioridade: 'Não tem participação anterior a 2024.2', statusFila: 'afastamento', optativaNaGrade: '—', situacaoPrevisao: 'Licença / Afastamento ativo (reserva p/ retorno)' },
  { docente: 'Camila Carduz Rocha', prioridade: 'Não tem participação anterior a 2024.2', statusFila: 'bloco1', optativaNaGrade: '—', situacaoPrevisao: 'Prioritário na fila do período' },
  { docente: 'João Bosco Hora Gois', prioridade: 'Não tem participação anterior a 2024.2', statusFila: 'bloco1', optativaNaGrade: '—', situacaoPrevisao: 'Prioritário na fila do período' },
  { docente: 'Francisco Henrique da Costa Rozendo', prioridade: 'Não tem participação anterior a 2024.2', statusFila: 'bloco1', optativaNaGrade: '—', situacaoPrevisao: 'Prioritário na fila do período' },
  { docente: 'Adriana Soares Dutra', prioridade: 'Não tem participação anterior a 2024.2', statusFila: 'bloco1', optativaNaGrade: '—', situacaoPrevisao: 'Prioritário na fila do período' },
  { docente: 'André Augusto Pereira Brandão', prioridade: 'Não tem participação anterior a 2024.2', statusFila: 'afastamento', optativaNaGrade: '—', situacaoPrevisao: 'Licença / Afastamento ativo (reserva p/ retorno)' },
  { docente: 'Sandra Regina Vaz da Silva', prioridade: 'Não tem participação anterior a 2024.2', statusFila: 'bloco1', optativaNaGrade: '—', situacaoPrevisao: 'Prioritário na fila do período' },
  { docente: 'Emilie Faedo Della Giustina', prioridade: 'Não tem participação anterior a 2024.2', statusFila: 'bloco1', optativaNaGrade: '—', situacaoPrevisao: 'Prioritário na fila do período' },
  { docente: 'Jacqueline Aline Botelho Lima', prioridade: 'Não tem participação anterior a 2024.2', statusFila: 'bloco1', optativaNaGrade: '—', situacaoPrevisao: 'Prioritário na fila do período' },
  { docente: 'Priscila Keiko Cossual Sakurada', prioridade: 'Participou em 2024.2', statusFila: 'apto', optativaNaGrade: '—', situacaoPrevisao: 'Elegível na fila (próximo período ou ampliação da oferta)' },
  { docente: 'Luiz Marcos de Lima Jorge', prioridade: 'Participou em 2024.2', statusFila: 'apto', optativaNaGrade: '—', situacaoPrevisao: 'Elegível na fila (próximo período ou ampliação da oferta)' },
  { docente: 'Ângela Magalhães Vasconcelos', prioridade: 'Participou em 2024.2', statusFila: 'verificar', optativaNaGrade: 'Tóp. Políticas Sociais e Serv. Social — Migração e refúgio (Ter 14-18h | Sala 207)', situacaoPrevisao: 'VERIFICAR: TEM OPTATIVA NA GRADE; A FILA NÃO REGISTRA 2027.1' },
  { docente: 'Tatiana Rangel Reis', prioridade: 'Participou em 2025.1', statusFila: 'apto', optativaNaGrade: '—', situacaoPrevisao: 'Bloco III (Apto a partir de 2027.2)' },
  { docente: 'Rodrigo Silva Lima', prioridade: 'Participou em 2025.1', statusFila: 'apto', optativaNaGrade: '—', situacaoPrevisao: 'Bloco III (Apto a partir de 2027.2)' },
  { docente: 'Lucilia Carvalho da Silva', prioridade: 'Participou em 2025.1', statusFila: 'apto', optativaNaGrade: '—', situacaoPrevisao: 'Bloco III (Apto a partir de 2027.2)' },
  { docente: 'Lenaura de Vasconcelos Costa Lobato', prioridade: 'Participou em 2025.1', statusFila: 'afastamento', optativaNaGrade: '—', situacaoPrevisao: 'Licença / Afastamento ativo (reserva p/ retorno)' },
  { docente: 'Fábio do Nascimento Simas', prioridade: 'Participou em 2025.1', statusFila: 'apto', optativaNaGrade: '—', situacaoPrevisao: 'Bloco III (Apto a partir de 2027.2)' },
  { docente: 'Ebe Campinha dos Santos', prioridade: 'Participou em 2025.1', statusFila: 'apto', optativaNaGrade: '—', situacaoPrevisao: 'Bloco III (Apto a partir de 2027.2)' },
  { docente: 'Kátia Regina de Souza Lima', prioridade: 'Participou em 2025.2', statusFila: 'apto', optativaNaGrade: '—', situacaoPrevisao: 'Bloco IV (Apto a partir de 2028.1)' },
  { docente: 'Janaina Albuquerque de Camargo', prioridade: 'Participou em 2025.2', statusFila: 'afastamento', optativaNaGrade: '—', situacaoPrevisao: 'Licença / Afastamento ativo (reserva p/ retorno)' },
  { docente: 'Julia Aparecida Soares de Paula', prioridade: 'Participou em 2026.1', statusFila: 'verificar', optativaNaGrade: 'Tóp. Vida Social e Formação Social Brasileira — Representação artística da barbárie (Qui 18-22h | Sala 216)', situacaoPrevisao: 'VERIFICAR: TEM OPTATIVA NA GRADE; A FILA NÃO REGISTRA 2027.1' },
  { docente: 'Gustavo França Gomes', prioridade: 'Participou em 2026.1', statusFila: 'verificar', optativaNaGrade: 'Tóp. Vida Social e Formação Social Brasileira — Ecossocialismo e direitos socioambientais (Seg 14-18h | Sala 218)', situacaoPrevisao: 'VERIFICAR: TEM OPTATIVA NA GRADE; A FILA NÃO REGISTRA 2027.1' },
  { docente: 'Andréa Araujo do Vale', prioridade: 'Participou em 2026.1', statusFila: 'verificar', optativaNaGrade: 'Tóp. Fundamentos do Serviço Social — Tecnologia, sociedade e educação (Ter 14-18h | Sala 216)', situacaoPrevisao: 'VERIFICAR: TEM OPTATIVA NA GRADE; A FILA NÃO REGISTRA 2027.1' },
  { docente: 'Robson Roberto da Silva', prioridade: 'Participou em 2026.1', statusFila: 'verificar', optativaNaGrade: 'Tóp. Políticas Sociais e Serviço Social — Política de assistência social (Qua 18-22h | Sala 207)', situacaoPrevisao: 'VERIFICAR: TEM OPTATIVA NA GRADE; A FILA NÃO REGISTRA 2027.1' },
  { docente: 'Luzia Helena Galaxe de Lima', prioridade: 'Participou em 2026.2', statusFila: 'apto', optativaNaGrade: '—', situacaoPrevisao: 'Bloco V (Apto a partir de 2029.1)' },
  { docente: 'Sulamita Bezerra de Lima', prioridade: 'Participou em 2026.1 e 2026.2', statusFila: 'verificar', optativaNaGrade: 'Tóp. Fundamentos do Serviço Social (Ter 18-22h | Sala 216)', situacaoPrevisao: 'VERIFICAR: TEM OPTATIVA NA GRADE; A FILA NÃO REGISTRA 2027.1' }
];

const INITIAL_FILA: FilaOptativaItem[] = RAW_FILA.map((item, i) => ({
  id: `fila-${i + 1}`,
  posicao: i + 1,
  docente: item.docente,
  prioridade: item.prioridade,
  statusFila: item.statusFila,
  optativaNaGrade: item.optativaNaGrade,
  situacaoPrevisao: item.situacaoPrevisao,
  observacoes: item.situacaoPrevisao
}));

const INITIAL_MAPA_2026_2: MapaSemestreData = {
  identificacao: [
    {
      id: 'id-1',
      semestre: '2026.2',
      timestamp: '10/08/2026 09:14:22',
      docente: 'KATIA REGINA DE SOUZA LIMA',
      nivel: 'Titular',
      cargo: 'Não exercendo cargo'
    },
    {
      id: 'id-2',
      semestre: '2026.2',
      timestamp: '10/08/2026 11:02:45',
      docente: 'LENAURA DE VASCONCELOS COSTA LOBATO',
      nivel: 'Titular',
      cargo: 'Não exercendo cargo'
    },
    {
      id: 'id-3',
      semestre: '2026.2',
      timestamp: '11/08/2026 14:30:10',
      docente: 'MARCO MARQUES PESTANA DE AGUIAR GUEDES',
      nivel: 'Associado II',
      cargo: 'Chefia de Departamento SSN',
      dispensadoChefia: true
    },
    {
      id: 'id-4',
      semestre: '2026.2',
      timestamp: '11/08/2026 16:40:00',
      docente: 'ANDREA ARAUJO DO VALE',
      nivel: 'Associado I',
      cargo: 'Não exercendo cargo'
    },
    {
      id: 'id-5',
      semestre: '2026.2',
      timestamp: '12/08/2026 08:25:19',
      docente: 'CAMILA CARDUZ ROCHA',
      nivel: 'Adjunto II',
      cargo: 'Não exercendo cargo'
    },
    {
      id: 'id-6',
      semestre: '2026.2',
      timestamp: '12/08/2026 10:15:33',
      docente: 'FRANCISCO HENRIQUE DA COSTA ROZENDO',
      nivel: 'Adjunto III',
      cargo: 'Não exercendo cargo'
    },
    {
      id: 'id-7',
      semestre: '2026.2',
      timestamp: '12/08/2026 15:50:11',
      docente: 'GUSTAVO FRANCA GOMES',
      nivel: 'Adjunto II',
      cargo: 'Não exercendo cargo'
    },
    {
      id: 'id-8',
      semestre: '2026.2',
      timestamp: '13/08/2026 09:05:44',
      docente: 'EBLIN JOSEPH FARAGE',
      nivel: 'Associado IV',
      cargo: 'Direção ESS',
      dispensadoChefia: false
    },
    {
      id: 'id-9',
      semestre: '2026.2',
      timestamp: '13/08/2026 13:20:09',
      docente: 'LETICIA BATISTA DA SILVA',
      nivel: 'Associado I',
      cargo: 'Não exercendo cargo'
    },
    {
      id: 'id-10',
      semestre: '2026.2',
      timestamp: '14/08/2026 11:48:02',
      docente: 'JACQUELINE ALINE BOTELHO LIMA',
      nivel: 'Associado I',
      cargo: 'Não exercendo cargo'
    }
  ],
  disciplinas: [
    {
      id: 'd-1',
      semestre: '2026.2',
      timestamp: '10/08/2026 09:14:22',
      docente: 'KATIA REGINA DE SOUZA LIMA',
      codDisciplina: 'SSN00321',
      disciplina: 'UNIVERSIDADE E PRODUÇÃO DO CONHECIMENTO',
      turno: 'Ambas'
    },
    {
      id: 'd-2',
      semestre: '2026.2',
      timestamp: '10/08/2026 09:14:22',
      docente: 'KATIA REGINA DE SOUZA LIMA',
      codDisciplina: 'SSN00309',
      disciplina: 'POLÍTICA SOCIAL I - A',
      turno: 'Noturno'
    },
    {
      id: 'd-3',
      semestre: '2026.2',
      timestamp: '10/08/2026 11:02:45',
      docente: 'LENAURA DE VASCONCELOS COSTA LOBATO',
      codDisciplina: 'SSN00320',
      disciplina: 'TEORIA POLÍTICA',
      turno: 'Noturno'
    },
    {
      id: 'd-4',
      semestre: '2026.2',
      timestamp: '10/08/2026 11:02:45',
      docente: 'LENAURA DE VASCONCELOS COSTA LOBATO',
      codDisciplina: 'SSN00309',
      disciplina: 'POLÍTICA SOCIAL I - A',
      turno: 'Vespertino'
    },
    {
      id: 'd-5',
      semestre: '2026.2',
      timestamp: '11/08/2026 14:30:10',
      docente: 'MARCO MARQUES PESTANA DE AGUIAR GUEDES',
      codDisciplina: 'DISPENSADO',
      disciplina: 'Dispensado por cargo de chefia (Chefia de Departamento SSN)',
      turno: '—'
    },
    {
      id: 'd-6',
      semestre: '2026.2',
      timestamp: '11/08/2026 16:40:00',
      docente: 'ANDREA ARAUJO DO VALE',
      codDisciplina: 'SSN00296',
      disciplina: 'INTRODUÇÃO À CRÍTICA DA ECONOMIA POLÍTICA',
      turno: 'Noturno'
    },
    {
      id: 'd-7',
      semestre: '2026.2',
      timestamp: '12/08/2026 08:25:19',
      docente: 'CAMILA CARDUZ ROCHA',
      codDisciplina: 'SSN00315',
      disciplina: 'RELAÇÕES SOCIAIS DE GÊNERO, QUESTÃO SOCIAL E SERVIÇO SOCIAL',
      turno: 'Vespertino'
    },
    {
      id: 'd-8',
      semestre: '2026.2',
      timestamp: '12/08/2026 08:25:19',
      docente: 'CAMILA CARDUZ ROCHA',
      codDisciplina: 'SSN00317',
      disciplina: 'SUPERVISÃO ACADÊMICA DE ESTÁGIO I-A',
      turno: 'Noturno'
    },
    {
      id: 'd-9',
      semestre: '2026.2',
      timestamp: '12/08/2026 10:15:33',
      docente: 'FRANCISCO HENRIQUE DA COSTA ROZENDO',
      codDisciplina: 'SSN00284',
      disciplina: 'ACUMULAÇÃO CAPITALISTA E QUESTÃO SOCIAL-A',
      turno: 'Vespertino'
    },
    {
      id: 'd-10',
      semestre: '2026.2',
      timestamp: '12/08/2026 10:15:33',
      docente: 'FRANCISCO HENRIQUE DA COSTA ROZENDO',
      codDisciplina: 'SSN00309',
      disciplina: 'POLÍTICA SOCIAL I - A',
      turno: 'Noturno'
    },
    {
      id: 'd-11',
      semestre: '2026.2',
      timestamp: '12/08/2026 15:50:11',
      docente: 'GUSTAVO FRANCA GOMES',
      codDisciplina: 'SSN00285',
      disciplina: 'DIREITOS HUMANOS E LEGISLAÇÃO SOCIAL',
      turno: 'Noturno'
    },
    {
      id: 'd-12',
      semestre: '2026.2',
      timestamp: '13/08/2026 13:20:09',
      docente: 'LETICIA BATISTA DA SILVA',
      codDisciplina: 'SSN00290',
      disciplina: 'FORMAÇÃO SOCIAL BRASILEIRA',
      turno: 'Vespertino'
    },
    {
      id: 'd-13',
      semestre: '2026.2',
      timestamp: '13/08/2026 13:20:09',
      docente: 'LETICIA BATISTA DA SILVA',
      codDisciplina: 'SSN00316',
      disciplina: 'SERVIÇO SOCIAL E OS ESPAÇOS SÓCIO-OCUPACIONAIS',
      turno: 'Noturno'
    },
    {
      id: 'd-14',
      semestre: '2026.2',
      timestamp: '14/08/2026 11:48:02',
      docente: 'JACQUELINE ALINE BOTELHO LIMA',
      codDisciplina: 'SSN00313',
      disciplina: 'QUESTÃO ÉTNICO-RACIAL NO BRASIL E SERVIÇO SOCIAL',
      turno: 'Noturno'
    },
    {
      id: 'd-15',
      semestre: '2026.2',
      timestamp: '14/08/2026 11:48:02',
      docente: 'JACQUELINE ALINE BOTELHO LIMA',
      codDisciplina: 'SSN00314',
      disciplina: 'QUESTÃO URBANA, AGRÁRIA E AMBIENTAL',
      turno: 'Noturno'
    }
  ],
  optativas: [
    {
      id: 'op-1',
      semestre: '2026.2',
      timestamp: '11/08/2026 16:40:00',
      docente: 'ANDREA ARAUJO DO VALE',
      nucleo: 'Fundamentos do Serviço Social.',
      disciplinaProposta: 'Tecnologia, sociedade e educação',
      turno: 'Vespertino',
      confirmado: 'Sim'
    },
    {
      id: 'op-2',
      semestre: '2026.2',
      timestamp: '12/08/2026 08:25:19',
      docente: 'CAMILA CARDUZ ROCHA',
      nucleo: 'Serviço Social, geração e classes sociais.',
      disciplinaProposta: 'Trabalho reprodutivo e políticas de cuidado',
      turno: 'A critério da comissão de Planejamento',
      confirmado: 'Sim'
    },
    {
      id: 'op-3',
      semestre: '2026.2',
      timestamp: '12/08/2026 15:50:11',
      docente: 'GUSTAVO FRANCA GOMES',
      nucleo: 'Vida Social e Formação Social Brasileira.',
      disciplinaProposta: 'Ecossocialismo e direitos socioambientais',
      turno: 'Vespertino',
      confirmado: 'Sim'
    },
    {
      id: 'op-4',
      semestre: '2026.2',
      timestamp: '10/08/2026 09:14:22',
      docente: 'KATIA REGINA DE SOUZA LIMA',
      nucleo: 'Não tenho interesse.',
      disciplinaProposta: '',
      turno: '',
      confirmado: 'Não'
    }
  ],
  orientacao: [
    {
      id: 'or-1',
      semestre: '2026.2',
      timestamp: '10/08/2026 09:14:22',
      docente: 'KATIA REGINA DE SOUZA LIMA',
      vagasProximoPeriodo: '2',
      justificativa: '',
      orientandosAtuais: '3',
      temas: 'Educação Superior | Política Educacional | Trabalho Docente',
      orientandosPosGraduacao: '4'
    },
    {
      id: 'or-2',
      semestre: '2026.2',
      timestamp: '11/08/2026 14:30:10',
      docente: 'MARCO MARQUES PESTANA DE AGUIAR GUEDES',
      vagasProximoPeriodo: 'Nenhum',
      justificativa: 'Exercício de chefia departamental e coordenação de pesquisa com teto de orientandos.',
      orientandosAtuais: '4',
      temas: 'Movimentos Sociais | História Social',
      orientandosPosGraduacao: '2'
    },
    {
      id: 'or-3',
      semestre: '2026.2',
      timestamp: '12/08/2026 08:25:19',
      docente: 'CAMILA CARDUZ ROCHA',
      vagasProximoPeriodo: '3',
      justificativa: '',
      orientandosAtuais: '2',
      temas: 'Gênero e Serviço Social | Economia Política do Cuidado',
      orientandosPosGraduacao: '1'
    }
  ],
  pesquisa: [
    {
      id: 'pq-1',
      semestre: '2026.2',
      timestamp: '10/08/2026 09:14:22',
      docente: 'KATIA REGINA DE SOUZA LIMA',
      nucleoGrupo: 'Núcleo de Estudos sobre Trabalho, Educação e Serviço Social (NETESS)',
      pesquisadores: 'KATIA REGINA DE SOUZA LIMA; LETICIA BATISTA DA SILVA',
      docentesExternos: 'Prof. Dr. Silva (UERJ)',
      linhasPesquisa: 'Contrarreforma universitária; Política educacional brasileira',
      possuiBolsistas: 'Sim',
      tipoBolsa: 'PIBIC / FAPERJ'
    },
    {
      id: 'pq-2',
      semestre: '2026.2',
      timestamp: '13/08/2026 13:20:09',
      docente: 'LETICIA BATISTA DA SILVA',
      nucleoGrupo: 'NETESS',
      pesquisadores: 'LETICIA BATISTA DA SILVA; KATIA REGINA DE SOUZA LIMA',
      docentesExternos: '',
      linhasPesquisa: 'Trabalho em saúde e políticas sociais',
      possuiBolsistas: 'Sim',
      tipoBolsa: 'PIBIC'
    }
  ],
  extensao: [
    {
      id: 'ex-1',
      semestre: '2026.2',
      timestamp: '12/08/2026 15:50:11',
      docente: 'GUSTAVO FRANCA GOMES',
      tipo: 'Programa',
      tituloAcao: 'Observatório de Direitos Socioambientais e Conflitos Urbanos',
      coordenacao: 'GUSTAVO FRANCA GOMES; JACQUELINE ALINE BOTELHO LIMA',
      periodoAcao: '2026.2',
      docentesExternos: 'Dra. Helena Costa (FIOCRUZ)',
      possuiBolsistas: 'Sim',
      tipoBolsa: 'PROEX UFF'
    },
    {
      id: 'ex-2',
      semestre: '2026.2',
      timestamp: '13/08/2026 09:05:44',
      docente: 'EBLIN JOSEPH FARAGE',
      tipo: 'Projeto',
      tituloAcao: 'UFFESPA — Escola Pública e Movimento Social',
      coordenacao: 'EBLIN JOSEPH FARAGE',
      periodoAcao: '2026.2',
      docentesExternos: '',
      possuiBolsistas: 'Sim',
      tipoBolsa: 'Extensão UFF'
    }
  ],
  licencas: [
    {
      id: 'lc-1',
      semestre: '2026.2',
      timestamp: '10/08/2026 11:02:45',
      docente: 'LENAURA DE VASCONCELOS COSTA LOBATO',
      modalidade: 'Capacitação',
      ano: '2027',
      especificacaoOutro: ''
    },
    {
      id: 'lc-2',
      semestre: '2026.2',
      timestamp: '14/08/2026 11:48:02',
      docente: 'JACQUELINE ALINE BOTELHO LIMA',
      modalidade: 'Não tenho interesse ou possibilidade de licença para o ano de 2027',
      ano: '2027',
      especificacaoOutro: ''
    }
  ],
  sugestoes: [
    {
      id: 'sg-1',
      semestre: '2026.2',
      timestamp: '11/08/2026 14:30:10',
      docente: 'MARCO MARQUES PESTANA DE AGUIAR GUEDES',
      sugestao: 'Manter a reserva das quartas-feiras 14h–18h na sala 207 para Plenária Departamental e Colegiado.'
    },
    {
      id: 'sg-2',
      semestre: '2026.2',
      timestamp: '12/08/2026 08:25:19',
      docente: 'CAMILA CARDUZ ROCHA',
      sugestao: 'Integrar a fila de optativas diretamente ao quadro de pré-alocação para evitar choque de salas no noturno.'
    }
  ],
  validacoes: [
    {
      nome: 'ADRIANA SOARES DUTRA',
      semestre: '2026.2',
      dataValidacao: '14/08/2026 10:12:00',
      cargo: 'Coordenação de Pós-Graduação'
    }
  ]
};

const INITIAL_MAPA_2027_1: MapaSemestreData = {
  identificacao: [
    {
      id: 'id27-1',
      semestre: '2027.1',
      timestamp: '04/11/2026 09:42:10',
      docente: 'KATIA REGINA DE SOUZA LIMA',
      nivel: 'Titular',
      cargo: 'Não exercendo cargo',
      licencaProxSem: 'Não'
    },
    {
      id: 'id27-2',
      semestre: '2027.1',
      timestamp: '05/11/2026 14:15:30',
      docente: 'LENAURA DE VASCONCELOS COSTA LOBATO',
      nivel: 'Titular',
      cargo: 'Não exercendo cargo'
    },
    {
      id: 'id27-3',
      semestre: '2027.1',
      timestamp: '06/11/2026 10:22:08',
      docente: 'MARCO MARQUES PESTANA DE AGUIAR GUEDES',
      nivel: 'Associado II',
      cargo: 'Chefia de Departamento SSN',
      licencaProxSem: 'Não',
      dispensadoChefia: true
    },
    {
      id: 'id27-4',
      semestre: '2027.1',
      timestamp: '07/11/2026 16:04:19',
      docente: 'CAMILA CARDUZ ROCHA',
      nivel: 'Adjunto II',
      cargo: 'Não exercendo cargo'
    },
    {
      id: 'id27-5',
      semestre: '2027.1',
      timestamp: '08/11/2026 11:30:41',
      docente: 'ANDREA ARAUJO DO VALE',
      nivel: 'Associado I',
      cargo: 'Não exercendo cargo'
    },
    {
      id: 'id27-6',
      semestre: '2027.1',
      timestamp: '10/11/2026 08:50:12',
      docente: 'GUSTAVO FRANCA GOMES',
      nivel: 'Adjunto II',
      cargo: 'Não exercendo cargo'
    },
    {
      id: 'id27-7',
      semestre: '2027.1',
      timestamp: '11/11/2026 17:19:03',
      docente: 'FRANCISCO HENRIQUE DA COSTA ROZENDO',
      nivel: 'Adjunto III',
      cargo: 'Não exercendo cargo'
    },
    {
      id: 'id27-8',
      semestre: '2027.1',
      timestamp: '12/11/2026 13:44:27',
      docente: 'LETICIA BATISTA DA SILVA',
      nivel: 'Associado I',
      cargo: 'Não exercendo cargo'
    },
    {
      id: 'id27-9',
      semestre: '2027.1',
      timestamp: '13/11/2026 15:10:55',
      docente: 'JACQUELINE ALINE BOTELHO LIMA',
      nivel: 'Associado I',
      cargo: 'Não exercendo cargo'
    },
    {
      id: 'id27-10',
      semestre: '2027.1',
      timestamp: '15/11/2026 09:28:11',
      docente: 'PAULA DOS SANTOS KROPF',
      nivel: 'Adjunto III',
      cargo: 'Coordenação de Extensão',
      dispensadoChefia: false
    },
    {
      id: 'id27-11',
      semestre: '2027.1',
      timestamp: '16/11/2026 11:05:34',
      docente: 'ROBSON ROBERTO DA SILVA',
      nivel: 'Associado I',
      cargo: 'Subcoordenação de Curso ESS',
      dispensadoChefia: false
    },
    {
      id: 'id27-12',
      semestre: '2027.1',
      timestamp: '18/11/2026 10:12:04',
      docente: 'EBLIN JOSEPH FARAGE',
      nivel: 'Associado IV',
      cargo: 'Direção ESS',
      dispensadoChefia: false
    }
  ],
  disciplinas: [
    {
      id: 'd27-1',
      semestre: '2027.1',
      timestamp: '04/11/2026 09:42:10',
      docente: 'KATIA REGINA DE SOUZA LIMA',
      codDisciplina: 'SSN00321',
      disciplina: 'UNIVERSIDADE E PRODUÇÃO DO CONHECIMENTO',
      turno: 'Ambas'
    },
    {
      id: 'd27-2',
      semestre: '2027.1',
      timestamp: '04/11/2026 09:42:10',
      docente: 'KATIA REGINA DE SOUZA LIMA',
      codDisciplina: 'SSN00309',
      disciplina: 'POLÍTICA SOCIAL I - A',
      turno: 'Noturno'
    },
    {
      id: 'd27-3',
      semestre: '2027.1',
      timestamp: '05/11/2026 14:15:30',
      docente: 'LENAURA DE VASCONCELOS COSTA LOBATO',
      codDisciplina: 'SSN00320',
      disciplina: 'TEORIA POLÍTICA',
      turno: 'Noturno'
    },
    {
      id: 'd27-4',
      semestre: '2027.1',
      timestamp: '05/11/2026 14:15:30',
      docente: 'LENAURA DE VASCONCELOS COSTA LOBATO',
      codDisciplina: 'SSN00309',
      disciplina: 'POLÍTICA SOCIAL I - A',
      turno: 'Vespertino'
    },
    {
      id: 'd27-5',
      semestre: '2027.1',
      timestamp: '06/11/2026 10:22:08',
      docente: 'MARCO MARQUES PESTANA DE AGUIAR GUEDES',
      codDisciplina: 'DISPENSADO',
      disciplina: 'Dispensado por cargo de chefia (Chefia de Departamento SSN)',
      turno: '—'
    },
    {
      id: 'd27-6',
      semestre: '2027.1',
      timestamp: '07/11/2026 16:04:19',
      docente: 'CAMILA CARDUZ ROCHA',
      codDisciplina: 'SSN00315',
      disciplina: 'RELAÇÕES SOCIAIS DE GÊNERO, QUESTÃO SOCIAL E SERVIÇO SOCIAL',
      turno: 'Vespertino'
    },
    {
      id: 'd27-7',
      semestre: '2027.1',
      timestamp: '07/11/2026 16:04:19',
      docente: 'CAMILA CARDUZ ROCHA',
      codDisciplina: 'SSN00317',
      disciplina: 'SUPERVISÃO ACADÊMICA DE ESTÁGIO I-A',
      turno: 'Noturno'
    },
    {
      id: 'd27-8',
      semestre: '2027.1',
      timestamp: '08/11/2026 11:30:41',
      docente: 'ANDREA ARAUJO DO VALE',
      codDisciplina: 'SSN00296',
      disciplina: 'INTRODUÇÃO À CRÍTICA DA ECONOMIA POLÍTICA',
      turno: 'Noturno'
    },
    {
      id: 'd27-9',
      semestre: '2027.1',
      timestamp: '10/11/2026 08:50:12',
      docente: 'GUSTAVO FRANCA GOMES',
      codDisciplina: 'SSN00285',
      disciplina: 'DIREITOS HUMANOS E LEGISLAÇÃO SOCIAL',
      turno: 'Noturno'
    },
    {
      id: 'd27-10',
      semestre: '2027.1',
      timestamp: '11/11/2026 17:19:03',
      docente: 'FRANCISCO HENRIQUE DA COSTA ROZENDO',
      codDisciplina: 'SSN00284',
      disciplina: 'ACUMULAÇÃO CAPITALISTA E QUESTÃO SOCIAL-A',
      turno: 'Vespertino'
    },
    {
      id: 'd27-11',
      semestre: '2027.1',
      timestamp: '11/11/2026 17:19:03',
      docente: 'FRANCISCO HENRIQUE DA COSTA ROZENDO',
      codDisciplina: 'SSN00309',
      disciplina: 'POLÍTICA SOCIAL I - A',
      turno: 'Noturno'
    },
    {
      id: 'd27-12',
      semestre: '2027.1',
      timestamp: '12/11/2026 13:44:27',
      docente: 'LETICIA BATISTA DA SILVA',
      codDisciplina: 'SSN00290',
      disciplina: 'FORMAÇÃO SOCIAL BRASILEIRA',
      turno: 'Vespertino'
    },
    {
      id: 'd27-13',
      semestre: '2027.1',
      timestamp: '12/11/2026 13:44:27',
      docente: 'LETICIA BATISTA DA SILVA',
      codDisciplina: 'SSN00316',
      disciplina: 'SERVIÇO SOCIAL E OS ESPAÇOS SÓCIO-OCUPACIONAIS',
      turno: 'Noturno'
    },
    {
      id: 'd27-14',
      semestre: '2027.1',
      timestamp: '13/11/2026 15:10:55',
      docente: 'JACQUELINE ALINE BOTELHO LIMA',
      codDisciplina: 'SSN00313',
      disciplina: 'QUESTÃO ÉTNICO-RACIAL NO BRASIL E SERVIÇO SOCIAL',
      turno: 'Noturno'
    },
    {
      id: 'd27-15',
      semestre: '2027.1',
      timestamp: '13/11/2026 15:10:55',
      docente: 'JACQUELINE ALINE BOTELHO LIMA',
      codDisciplina: 'SSN00314',
      disciplina: 'QUESTÃO URBANA, AGRÁRIA E AMBIENTAL',
      turno: 'Noturno'
    },
    {
      id: 'd27-16',
      semestre: '2027.1',
      timestamp: '15/11/2026 09:28:11',
      docente: 'PAULA DOS SANTOS KROPF',
      codDisciplina: 'SSN00318',
      disciplina: 'SUPERVISÃO ACADÊMICA DE ESTÁGIO II - A',
      turno: 'Noturno'
    },
    {
      id: 'd27-17',
      semestre: '2027.1',
      timestamp: '16/11/2026 11:05:34',
      docente: 'ROBSON ROBERTO DA SILVA',
      codDisciplina: 'SSN00310',
      disciplina: 'POLÍTICA SOCIAL II - A',
      turno: 'Noturno'
    },
    {
      id: 'd27-18',
      semestre: '2027.1',
      timestamp: '18/11/2026 10:12:04',
      docente: 'EBLIN JOSEPH FARAGE',
      codDisciplina: 'SSN00300',
      disciplina: 'MOVIMENTOS SOCIAIS E SERVIÇO SOCIAL',
      turno: 'Vespertino'
    }
  ],
  optativas: [
    {
      id: 'op27-1',
      semestre: '2027.1',
      timestamp: '07/11/2026 16:04:19',
      docente: 'CAMILA CARDUZ ROCHA',
      nucleo: 'Serviço Social, geração e classes sociais.',
      disciplinaProposta: 'Trabalho reprodutivo e políticas de cuidado no Brasil',
      turno: 'Noturno',
      confirmado: 'Sim'
    },
    {
      id: 'op27-2',
      semestre: '2027.1',
      timestamp: '13/11/2026 15:10:55',
      docente: 'JACQUELINE ALINE BOTELHO LIMA',
      nucleo: 'Vida Social e Formação Social Brasileira.',
      disciplinaProposta: 'Questão agrária, conflitos territoriais e Serviço Social',
      turno: 'A critério da comissão de Planejamento',
      confirmado: 'Sim'
    },
    {
      id: 'op27-3',
      semestre: '2027.1',
      timestamp: '16/11/2026 11:05:34',
      docente: 'ROBSON ROBERTO DA SILVA',
      nucleo: 'Políticas Sociais e Serviço Social.',
      disciplinaProposta: 'Política de Assistência Social e SUAS contemporâneo',
      turno: 'Noturno',
      confirmado: 'Sim'
    },
    {
      id: 'op27-4',
      semestre: '2027.1',
      timestamp: '04/11/2026 09:42:10',
      docente: 'KATIA REGINA DE SOUZA LIMA',
      nucleo: 'Não tenho interesse.',
      disciplinaProposta: '',
      turno: '',
      confirmado: 'Não'
    }
  ],
  orientacao: [
    {
      id: 'or27-1',
      semestre: '2027.1',
      timestamp: '04/11/2026 09:42:10',
      docente: 'KATIA REGINA DE SOUZA LIMA',
      vagasProximoPeriodo: '3',
      justificativa: '',
      orientandosAtuais: '2',
      temas: 'Educação Superior | Política Educacional | Trabalho Docente',
      orientandosPosGraduacao: '4'
    },
    {
      id: 'or27-2',
      semestre: '2027.1',
      timestamp: '06/11/2026 10:22:08',
      docente: 'MARCO MARQUES PESTANA DE AGUIAR GUEDES',
      vagasProximoPeriodo: 'Nenhum',
      justificativa: 'Exercício de chefia departamental e teto de orientandos em andamento.',
      orientandosAtuais: '4',
      temas: 'Movimentos Sociais | História Social',
      orientandosPosGraduacao: '2'
    },
    {
      id: 'or27-3',
      semestre: '2027.1',
      timestamp: '07/11/2026 16:04:19',
      docente: 'CAMILA CARDUZ ROCHA',
      vagasProximoPeriodo: '3',
      justificativa: '',
      orientandosAtuais: '2',
      temas: 'Gênero e Serviço Social | Economia Política do Cuidado',
      orientandosPosGraduacao: '1'
    },
    {
      id: 'or27-4',
      semestre: '2027.1',
      timestamp: '13/11/2026 15:10:55',
      docente: 'JACQUELINE ALINE BOTELHO LIMA',
      vagasProximoPeriodo: '2',
      justificativa: '',
      orientandosAtuais: '2',
      temas: 'Questão Étnico-Racial | Questão Urbana e Agrária',
      orientandosPosGraduacao: '2'
    },
    {
      id: 'or27-5',
      semestre: '2027.1',
      timestamp: '16/11/2026 11:05:34',
      docente: 'ROBSON ROBERTO DA SILVA',
      vagasProximoPeriodo: '2',
      justificativa: '',
      orientandosAtuais: '3',
      temas: 'Assistência Social | Política Social',
      orientandosPosGraduacao: '1'
    }
  ],
  pesquisa: [
    {
      id: 'pq27-1',
      semestre: '2027.1',
      timestamp: '04/11/2026 09:42:10',
      docente: 'KATIA REGINA DE SOUZA LIMA',
      nucleoGrupo: 'Núcleo de Estudos sobre Trabalho, Educação e Serviço Social (NETESS)',
      pesquisadores: 'KATIA REGINA DE SOUZA LIMA; LETICIA BATISTA DA SILVA',
      docentesExternos: 'Prof. Dr. Silva (UERJ)',
      linhasPesquisa: 'Contrarreforma universitária; Política educacional brasileira',
      possuiBolsistas: 'Sim',
      tipoBolsa: 'PIBIC / FAPERJ'
    },
    {
      id: 'pq27-2',
      semestre: '2027.1',
      timestamp: '12/11/2026 13:44:27',
      docente: 'LETICIA BATISTA DA SILVA',
      nucleoGrupo: 'NETESS',
      pesquisadores: 'LETICIA BATISTA DA SILVA; KATIA REGINA DE SOUZA LIMA',
      docentesExternos: '',
      linhasPesquisa: 'Trabalho em saúde e políticas sociais',
      possuiBolsistas: 'Sim',
      tipoBolsa: 'PIBIC'
    },
    {
      id: 'pq27-3',
      semestre: '2027.1',
      timestamp: '07/11/2026 16:04:19',
      docente: 'CAMILA CARDUZ ROCHA',
      nucleoGrupo: 'Núcleo de Estudos em Relações Sociais de Gênero e Classe',
      pesquisadores: 'CAMILA CARDUZ ROCHA; JACQUELINE ALINE BOTELHO LIMA',
      docentesExternos: '',
      linhasPesquisa: 'Divisão sexual e racial do trabalho; Políticas de cuidado',
      possuiBolsistas: 'Sim',
      tipoBolsa: 'PIBIC UFF'
    }
  ],
  extensao: [
    {
      id: 'ex27-1',
      semestre: '2027.1',
      timestamp: '10/11/2026 08:50:12',
      docente: 'GUSTAVO FRANCA GOMES',
      tipo: 'Programa',
      tituloAcao: 'Observatório de Direitos Socioambientais e Conflitos Urbanos',
      coordenacao: 'GUSTAVO FRANCA GOMES; JACQUELINE ALINE BOTELHO LIMA',
      periodoAcao: '2027.1',
      docentesExternos: 'Dra. Helena Costa (FIOCRUZ)',
      possuiBolsistas: 'Sim',
      tipoBolsa: 'PROEX UFF'
    },
    {
      id: 'ex27-2',
      semestre: '2027.1',
      timestamp: '13/11/2026 15:10:55',
      docente: 'JACQUELINE ALINE BOTELHO LIMA',
      tipo: 'Programa',
      tituloAcao: 'Observatório de Direitos Socioambientais e Conflitos Urbanos',
      coordenacao: 'JACQUELINE ALINE BOTELHO LIMA; GUSTAVO FRANCA GOMES',
      periodoAcao: '2027.1',
      docentesExternos: 'Dra. Helena Costa (FIOCRUZ)',
      possuiBolsistas: 'Sim',
      tipoBolsa: 'PROEX UFF'
    },
    {
      id: 'ex27-3',
      semestre: '2027.1',
      timestamp: '18/11/2026 10:12:04',
      docente: 'EBLIN JOSEPH FARAGE',
      tipo: 'Projeto',
      tituloAcao: 'UFFESPA — Escola Pública e Movimento Social',
      coordenacao: 'EBLIN JOSEPH FARAGE',
      periodoAcao: '2027.1',
      docentesExternos: '',
      possuiBolsistas: 'Sim',
      tipoBolsa: 'Extensão UFF'
    },
    {
      id: 'ex27-4',
      semestre: '2027.1',
      timestamp: '15/11/2026 09:28:11',
      docente: 'PAULA DOS SANTOS KROPF',
      tipo: 'Curso',
      tituloAcao: 'Formação Continuada em Política Social e Estágio Supervisionado',
      coordenacao: 'PAULA DOS SANTOS KROPF',
      periodoAcao: '2027.1',
      docentesExternos: '',
      possuiBolsistas: 'Não',
      tipoBolsa: ''
    }
  ],
  licencas: [
    {
      id: 'lc27-1',
      semestre: '2027.1',
      timestamp: '05/11/2026 14:15:30',
      docente: 'LENAURA DE VASCONCELOS COSTA LOBATO',
      modalidade: 'Capacitação',
      ano: '2027',
      especificacaoOutro: ''
    },
    {
      id: 'lc27-2',
      semestre: '2027.1',
      timestamp: '13/11/2026 15:10:55',
      docente: 'JACQUELINE ALINE BOTELHO LIMA',
      modalidade: 'Não tenho interesse ou possibilidade de licença para o ano de 2027',
      ano: '2027',
      especificacaoOutro: ''
    }
  ],
  sugestoes: [
    {
      id: 'sg27-1',
      semestre: '2027.1',
      timestamp: '06/11/2026 10:22:08',
      docente: 'MARCO MARQUES PESTANA DE AGUIAR GUEDES',
      sugestao: 'Manter a reserva das quartas-feiras 14h–18h na sala 207 para Plenária Departamental e Colegiado em 2027.1.'
    },
    {
      id: 'sg27-2',
      semestre: '2027.1',
      timestamp: '07/11/2026 16:04:19',
      docente: 'CAMILA CARDUZ ROCHA',
      sugestao: 'Usar a base confirmada de 2026.2 para agilizar a alocação de optativas noturnas sem choque de salas em 2027.1.'
    },
    {
      id: 'sg27-3',
      semestre: '2027.1',
      timestamp: '15/11/2026 09:28:11',
      docente: 'PAULA DOS SANTOS KROPF',
      sugestao: 'Emitir quadro de ensalamento por sala e agenda individual docente em PDF logo após fechamento do Mapa 2027.1.'
    }
  ],
  validacoes: [
    {
      nome: 'ADRIANA SOARES DUTRA',
      semestre: '2027.1',
      dataValidacao: '17/11/2026 11:20:00',
      cargo: 'Coordenação de Pós-Graduação'
    }
  ]
};

/**
 * Constrói a Grade inicial de 2027.1 PRIORITARIAMENTE a partir das respostas do Formulário 2027.1,
 * usando dados específicos de 2026.2 APENAS para sugerir sala/dia/período quando o formulário não especifica sala.
 */
function buildInitialFormFirstGrade2027(gradeBase2026_2: AlocacaoGrade[]): AlocacaoGrade[] {
  const result: AlocacaoGrade[] = [];
  let nextId = 2001;
  const usedKeys = new Set<string>();

  for (const reg of INITIAL_MAPA_2027_1.disciplinas) {
    const codFull = toCodCompleto(reg.codDisciplina);
    const codC = toCodCurto(codFull);
    if (!codC || codC === 'DISPENSADO') continue;

    const apelido = getApelidoDocente(reg.docente);
    const wantVesp = reg.turno === 'Vespertino' || reg.turno === 'Ambas';
    const wantNot = reg.turno === 'Noturno' || reg.turno === 'Ambas';

    const matchTemplates = gradeBase2026_2.filter(g => {
      if (toCodCurto(g.cod) !== codC) return false;
      const isVesp = /^1[46]/.test(g.hor);
      if (wantVesp && wantNot) return true;
      if (wantVesp) return isVesp;
      if (wantNot) return !isVesp;
      return true;
    });

    const chosen = matchTemplates.length > 0 ? matchTemplates : [null];
    for (const tpl of chosen) {
      const hor = tpl
        ? tpl.hor
        : reg.turno === 'Noturno'
        ? '18-22'
        : '14-18';
      const dedupKey = `${codFull}|${chaveNormalizada(apelido)}|${hor}`;
      if (usedKeys.has(dedupKey)) continue;
      usedKeys.add(dedupKey);

      result.push({
        id: nextId++,
        cod: codFull,
        turma: tpl?.turma || `${apelido[0] || 'T'}1`,
        sala: tpl?.sala || '207',
        dia: tpl?.dia || ((result.length % 5) + 1 as 1 | 2 | 3 | 4 | 5),
        hor,
        prof: apelido,
        per: tpl?.per || (hor.startsWith('18') ? '3N' : '3V'),
        x: tpl?.x || '',
        origem: 'formulario'
      });
    }
  }

  // Optativas confirmadas no Formulário 2027.1
  let opIdx = 0;
  for (const op of INITIAL_MAPA_2027_1.optativas) {
    if (op.confirmado !== 'Sim' || /não tenho interesse|nao tenho interesse/i.test(op.nucleo)) continue;
    const apelido = getApelidoDocente(op.docente);
    const isNot = /noturno/i.test(op.turno);
    const codOpt = /políticas sociais/i.test(op.nucleo)
      ? 'SSN00282'
      : /vida social/i.test(op.nucleo)
      ? 'SSN00280'
      : 'SSN00281';
    const turmaCod = gerarCodigoTurmaOptativa(op.docente, INITIAL_DOCENTES, result, codOpt);
    result.push({
      id: nextId++,
      cod: codOpt,
      turma: turmaCod,
      sala: isNot ? '216' : '218',
      dia: ((opIdx % 4) + 2) as 1 | 2 | 3 | 4 | 5,
      hor: isNot ? '18-22' : '14-18',
      prof: apelido,
      per: 'OP',
      x: op.disciplinaProposta || op.nucleo,
      origem: 'formulario'
    });
    opIdx++;
  }

  // Reservas institucionais (Plenária / EV) herdadas pontualmente
  for (const ev of gradeBase2026_2.filter(g => g.per === 'EV')) {
    result.push({
      ...ev,
      id: nextId++,
      origem: 'lacuna_anterior'
    });
  }

  return result;
}

export const INITIAL_SALAS: SalaCadastro[] = [
  // Graduação exclusiva (Quadro ESS — Posição 2025/2)
  { nome: '201', bloco: 'Bloco E — ESS (Graduação)', capacidade: 51, ventiladores: true, arCondicionado: true, semArCondicionado: false, datashow: 'SIM, S/HDMI', caixaSom: false, contingencialPos: false, infraestrutura: 'Ventiladores · AC · Datashow S/HDMI · Sem Som' },
  { nome: '203', bloco: 'Bloco E — ESS (Graduação)', capacidade: 49, ventiladores: true, arCondicionado: true, semArCondicionado: false, datashow: 'SIM, S/HDMI', caixaSom: true, contingencialPos: false, infraestrutura: 'Ventiladores · AC · Datashow S/HDMI · Caixa de Som' },
  { nome: '205', bloco: 'Bloco E — ESS (Graduação)', capacidade: 49, ventiladores: true, arCondicionado: true, semArCondicionado: false, datashow: 'SIM, S/HDMI', caixaSom: true, contingencialPos: false, infraestrutura: 'Ventiladores · AC · Datashow S/HDMI · Caixa de Som' },
  { nome: '207', bloco: 'Bloco E — ESS (Graduação)', capacidade: 62, ventiladores: true, arCondicionado: true, semArCondicionado: false, datashow: 'SIM, S/HDMI', caixaSom: true, contingencialPos: false, infraestrutura: 'Ventiladores · AC · Datashow S/HDMI · Caixa de Som' },
  { nome: '214', bloco: 'Bloco E — ESS (Graduação)', capacidade: 45, ventiladores: true, arCondicionado: true, semArCondicionado: false, datashow: 'SIM, C/HDMI', caixaSom: true, contingencialPos: false, infraestrutura: 'Ventiladores · AC · Datashow C/HDMI · Caixa de Som' },
  { nome: '216', bloco: 'Bloco E — ESS (Graduação)', capacidade: 45, ventiladores: true, arCondicionado: true, semArCondicionado: false, datashow: 'SIM, C/HDMI', caixaSom: true, contingencialPos: false, infraestrutura: 'Ventiladores · AC · Datashow C/HDMI · Caixa de Som' },
  { nome: '218', bloco: 'Bloco E — ESS (Graduação)', capacidade: 51, ventiladores: true, arCondicionado: true, semArCondicionado: false, datashow: 'SIM, S/HDMI', caixaSom: true, contingencialPos: false, infraestrutura: 'Ventiladores · AC · Datashow S/HDMI · Caixa de Som' },
  { nome: '401', bloco: 'Bloco E — ESS (Graduação)', capacidade: 52, ventiladores: true, arCondicionado: true, semArCondicionado: false, datashow: 'N', caixaSom: false, contingencialPos: false, infraestrutura: 'Ventiladores · AC · Sem Datashow · Sem Som' },
  { nome: '410', bloco: 'Bloco E — ESS (Graduação)', capacidade: 33, ventiladores: true, arCondicionado: true, semArCondicionado: false, datashow: 'N', caixaSom: false, contingencialPos: false, infraestrutura: 'Ventiladores · AC · Sem Datashow · Sem Som' },
  { nome: '414', bloco: 'Bloco E — ESS (Graduação)', capacidade: 55, ventiladores: true, arCondicionado: true, semArCondicionado: false, datashow: 'SIM, S/HDMI', caixaSom: true, contingencialPos: false, infraestrutura: 'Ventiladores · AC · Datashow S/HDMI · Caixa de Som' },
  // Pós-Graduação (caráter contingencial)
  { nome: '303', bloco: 'Bloco E — Pós-Graduação (Contingencial)', capacidade: 55, ventiladores: true, arCondicionado: true, semArCondicionado: false, datashow: 'N', caixaSom: false, contingencialPos: true, infraestrutura: 'Pós Contingencial · AC · Sem Datashow · Sem Som' },
  { nome: '313', bloco: 'Bloco E — Pós-Graduação (Contingencial)', capacidade: 16, ventiladores: true, arCondicionado: false, semArCondicionado: true, datashow: 'N', caixaSom: false, contingencialPos: true, infraestrutura: 'Pós Contingencial · Sem Ar-Condicionado · Sem Datashow' },
  { nome: '315', bloco: 'Bloco E — Pós-Graduação (Contingencial)', capacidade: 18, ventiladores: true, arCondicionado: true, semArCondicionado: false, datashow: 'N', caixaSom: false, contingencialPos: true, infraestrutura: 'Pós Contingencial · AC · Sem Datashow · Sem Som' },
  { nome: '317', bloco: 'Bloco E — Pós-Graduação (Contingencial)', capacidade: 15, ventiladores: true, arCondicionado: true, semArCondicionado: false, datashow: 'N', caixaSom: false, contingencialPos: true, infraestrutura: 'Pós Contingencial · AC · Sem Datashow · Sem Som' },
  { nome: '319', bloco: 'Bloco E — Pós-Graduação (Contingencial)', capacidade: 33, ventiladores: true, arCondicionado: true, semArCondicionado: false, datashow: 'N', caixaSom: false, contingencialPos: true, infraestrutura: 'Pós Contingencial · AC · Sem Datashow · Sem Som' },
  // Outras salas preservadas na grade
  { nome: '310', bloco: 'Bloco E — ESS', capacidade: 30, ventiladores: true, arCondicionado: false, semArCondicionado: true, datashow: 'N', caixaSom: false, contingencialPos: false, infraestrutura: 'Ventiladores · Sem Ar-Condicionado · Sem Datashow' },
  { nome: '312', bloco: 'Bloco E — ESS', capacidade: 20, ventiladores: true, arCondicionado: true, semArCondicionado: false, datashow: 'N', caixaSom: false, contingencialPos: false, infraestrutura: 'Climatizada · seminários' },
  {
    nome: 'Espaço Avançado',
    bloco: 'Campus Gragoatá',
    capacidade: 80,
    ventiladores: true,
    arCondicionado: true,
    semArCondicionado: false,
    datashow: 'SIM, C/HDMI',
    caixaSom: true,
    contingencialPos: false,
    infraestrutura: '20 lugares cadeiras brancas (com mesas) e 60 cadeiras pretas',
    detalheMobiliario: '20 cadeiras brancas c/ mesa + 60 cadeiras pretas'
  }
];

export const INITIAL_PROJECAO_COORDENACAO_2027_1: ProjecaoDisciplinaCurso[] = [
  // 1º Período
  { id: 'pr-1', semestre: '2027.1', periodoCurso: '1º Período', codigo: 'SSN00321', disciplina: 'Universidade e Produção do Conhecimento', previsaoTotal: 60, turmasVespPrevistas: 0, turmasNotPrevistas: 1, alunosPorTurmaNot: '60' },
  { id: 'pr-2', semestre: '2027.1', periodoCurso: '1º Período', codigo: 'SSN00298', disciplina: 'Introdução ao Serviço Social', previsaoTotal: 60, turmasVespPrevistas: 0, turmasNotPrevistas: 1, alunosPorTurmaNot: '60' },
  { id: 'pr-3', semestre: '2027.1', periodoCurso: '1º Período', codigo: 'SSN00299', disciplina: 'Introdução aos Estudos Filosóficos', previsaoTotal: 60, turmasVespPrevistas: 0, turmasNotPrevistas: 1, alunosPorTurmaNot: '60' },
  { id: 'pr-4', semestre: '2027.1', periodoCurso: '1º Período', codigo: 'GHT00365', disciplina: 'História da Sociedade Contemporânea', previsaoTotal: 60, turmasVespPrevistas: 0, turmasNotPrevistas: 1, alunosPorTurmaNot: '60', observacoes: 'Departamento de História (GHT)' },
  { id: 'pr-5', semestre: '2027.1', periodoCurso: '1º Período', codigo: 'GSO00247', disciplina: 'Introdução à Sociologia', previsaoTotal: 60, turmasVespPrevistas: 0, turmasNotPrevistas: 1, alunosPorTurmaNot: '60', observacoes: 'Departamento de Sociologia (GSO)' },
  // 2º Período
  { id: 'pr-6', semestre: '2027.1', periodoCurso: '2º Período', codigo: 'SSN00291', disciplina: 'Fundamentos Históricos e Teórico-Metodológicos do Serviço Social I-A', previsaoTotal: 110, turmasVespPrevistas: 1, turmasNotPrevistas: 1, alunosPorTurmaVesp: '55', alunosPorTurmaNot: '55' },
  { id: 'pr-7', semestre: '2027.1', periodoCurso: '2º Período', codigo: 'SSN00296', disciplina: 'Introdução à Crítica da Economia Política', previsaoTotal: 110, turmasVespPrevistas: 1, turmasNotPrevistas: 1, alunosPorTurmaVesp: '55', alunosPorTurmaNot: '55' },
  { id: 'pr-8', semestre: '2027.1', periodoCurso: '2º Período', codigo: 'SSN00320', disciplina: 'Teoria Política', previsaoTotal: 110, turmasVespPrevistas: 1, turmasNotPrevistas: 1, alunosPorTurmaVesp: '55', alunosPorTurmaNot: '55', excedentesNoturno: true, observacoes: 'Sinalização de excedentes no Noturno (60–65).' },
  { id: 'pr-9', semestre: '2027.1', periodoCurso: '2º Período', codigo: 'GSI00253', disciplina: 'Psicologia Social', previsaoTotal: 120, turmasVespPrevistas: 1, turmasNotPrevistas: 1, alunosPorTurmaVesp: 'Até 60', alunosPorTurmaNot: 'Até 60', observacoes: 'Departamento de Psicologia (GSI)' },
  // 3º Período
  { id: 'pr-10', semestre: '2027.1', periodoCurso: '3º Período', codigo: 'SSN00284', disciplina: 'Acumulação Capitalista e Questão Social-A', previsaoTotal: 55, turmasVespPrevistas: 0, turmasNotPrevistas: 1, alunosPorTurmaNot: '55' },
  { id: 'pr-11', semestre: '2027.1', periodoCurso: '3º Período', codigo: 'SSN00292', disciplina: 'Fundamentos Históricos e Teórico-Metodológicos do Serviço Social II-A', previsaoTotal: 55, turmasVespPrevistas: 0, turmasNotPrevistas: 1, alunosPorTurmaNot: '55' },
  { id: 'pr-12', semestre: '2027.1', periodoCurso: '3º Período', codigo: 'SSN00306', disciplina: 'Pensamento Social I-A', previsaoTotal: 55, turmasVespPrevistas: 0, turmasNotPrevistas: 1, alunosPorTurmaNot: '55' },
  { id: 'pr-13', semestre: '2027.1', periodoCurso: '3º Período', codigo: 'SSN00309', disciplina: 'Política Social I - A', previsaoTotal: 55, turmasVespPrevistas: 0, turmasNotPrevistas: 1, alunosPorTurmaNot: '55' },
  { id: 'pr-14', semestre: '2027.1', periodoCurso: '3º Período', codigo: 'SSN00290', disciplina: 'Formação Social Brasileira', previsaoTotal: 55, turmasVespPrevistas: 0, turmasNotPrevistas: 1, alunosPorTurmaNot: '55', excedentesNoturno: true, observacoes: 'Atenção a excedentes do noturno (próximo ao limite 60–65).' },
  // 4º Período
  { id: 'pr-15', semestre: '2027.1', periodoCurso: '4º Período', codigo: 'SSN00310', disciplina: 'Política Social II - A', previsaoTotal: 110, turmasVespPrevistas: 1, turmasNotPrevistas: 1, alunosPorTurmaVesp: '55', alunosPorTurmaNot: '55' },
  { id: 'pr-16', semestre: '2027.1', periodoCurso: '4º Período', codigo: 'SSN00311', disciplina: 'Pensamento Social II - A', previsaoTotal: 110, turmasVespPrevistas: 1, turmasNotPrevistas: 1, alunosPorTurmaVesp: '55', alunosPorTurmaNot: '55' },
  { id: 'pr-17', semestre: '2027.1', periodoCurso: '4º Período', codigo: 'SSN00293', disciplina: 'Fundamentos Históricos e Teórico-Metodológicos do Serviço Social III-A', previsaoTotal: 110, turmasVespPrevistas: 1, turmasNotPrevistas: 1, alunosPorTurmaVesp: '55', alunosPorTurmaNot: '55' },
  { id: 'pr-18', semestre: '2027.1', periodoCurso: '4º Período', codigo: 'SSN00315', codigoAlternativoPdf: 'SSN00295', disciplina: 'Relações Sociais de Gênero, Questão Social e Serviço Social', previsaoTotal: 110, turmasVespPrevistas: 1, turmasNotPrevistas: 1, alunosPorTurmaVesp: '55', alunosPorTurmaNot: '55', observacoes: 'PDF da Coordenação grafou SSN00295; código oficial no catálogo é SSN00315.' },
  { id: 'pr-19', semestre: '2027.1', periodoCurso: '4º Período', codigo: 'SSN00313', disciplina: 'Questão Étnico-Racial no Brasil e Serviço Social', previsaoTotal: 110, turmasVespPrevistas: 1, turmasNotPrevistas: 1, alunosPorTurmaVesp: '55', alunosPorTurmaNot: '55' },
  // 5º Período
  { id: 'pr-20', semestre: '2027.1', periodoCurso: '5º Período', codigo: 'SSN00308', disciplina: 'Planejamento Social e Serviço Social', previsaoTotal: 55, turmasVespPrevistas: 0, turmasNotPrevistas: 1, alunosPorTurmaNot: '55' },
  { id: 'pr-21', semestre: '2027.1', periodoCurso: '5º Período', codigo: 'SSN00316', disciplina: 'Serviço Social e os Espaços Sócio-Ocupacionais', previsaoTotal: 55, turmasVespPrevistas: 0, turmasNotPrevistas: 1, alunosPorTurmaNot: '55' },
  { id: 'pr-22', semestre: '2027.1', periodoCurso: '5º Período', codigo: 'SSN00294', disciplina: 'Fundamentos Históricos Teóricos e Metodológicos do Serviço Social - IV', previsaoTotal: 55, turmasVespPrevistas: 0, turmasNotPrevistas: 1, alunosPorTurmaNot: '55' },
  { id: 'pr-23', semestre: '2027.1', periodoCurso: '5º Período', codigo: 'SSN00295', disciplina: 'Fundamentos Ontológicos da Ética e Ética Profissional', previsaoTotal: 55, turmasVespPrevistas: 0, turmasNotPrevistas: 1, alunosPorTurmaNot: '55' },
  { id: 'pr-24', semestre: '2027.1', periodoCurso: '5º Período', codigo: 'SSN00307', disciplina: 'Pesquisa Social e Serviço Social', previsaoTotal: 55, turmasVespPrevistas: 0, turmasNotPrevistas: 1, alunosPorTurmaNot: '55' },
  // 6º Período
  { id: 'pr-25', semestre: '2027.1', periodoCurso: '6º Período', codigo: 'SSN00287', disciplina: 'Estágio Supervisionado I-A', previsaoTotal: 90, turmasVespPrevistas: 0, turmasNotPrevistas: 1, alunosPorTurmaNot: '90 (campo)', observacoes: 'Agrupamento por campo/supervisão vinculado à SAE I e Oficina.' },
  { id: 'pr-26', semestre: '2027.1', periodoCurso: '6º Período', codigo: 'SSN00317', disciplina: 'Supervisão Acadêmica de Estágio I-A (SAE I)', previsaoTotal: 65, turmasVespPrevistas: 1, turmasNotPrevistas: 3, alunosPorTurmaVesp: '20', alunosPorTurmaNot: '45 (3t)' },
  { id: 'pr-27', semestre: '2027.1', periodoCurso: '6º Período', codigo: 'SSN00301', disciplina: 'Oficina Teórico-Prática do Serviço Social I-A (OTP I)', previsaoTotal: 60, turmasVespPrevistas: 1, turmasNotPrevistas: 2, alunosPorTurmaVesp: '30', alunosPorTurmaNot: '30 (2t)' },
  { id: 'pr-28', semestre: '2027.1', periodoCurso: '6º Período', codigo: 'SSN00285', disciplina: 'Direitos Humanos e Legislação Social', previsaoTotal: 110, turmasVespPrevistas: 1, turmasNotPrevistas: 1, alunosPorTurmaVesp: '55', alunosPorTurmaNot: '55' },
  { id: 'pr-29', semestre: '2027.1', periodoCurso: '6º Período', codigo: 'SSN00289', codigoAlternativoPdf: 'SSN00295', disciplina: 'Famílias, Políticas Sociais e Serviço Social no Brasil', previsaoTotal: 110, turmasVespPrevistas: 1, turmasNotPrevistas: 1, alunosPorTurmaVesp: '55', alunosPorTurmaNot: '55', observacoes: 'PDF da Coordenação grafou SSN00295; código oficial no catálogo é SSN00289.' },
  // 7º Período
  { id: 'pr-30', semestre: '2027.1', periodoCurso: '7º Período', codigo: 'SSN00287', disciplina: 'Estágio Supervisionado II-A', previsaoTotal: 90, turmasVespPrevistas: 0, turmasNotPrevistas: 1, alunosPorTurmaNot: '90 (campo)', observacoes: 'Agrupamento por campo/supervisão vinculado à SAE II.' },
  { id: 'pr-31', semestre: '2027.1', periodoCurso: '7º Período', codigo: 'SSN00318', disciplina: 'Supervisão Acadêmica de Estágio II-A (SAE II)', previsaoTotal: 60, turmasVespPrevistas: 1, turmasNotPrevistas: 3, alunosPorTurmaVesp: '15', alunosPorTurmaNot: '45 (3t)' },
  { id: 'pr-32', semestre: '2027.1', periodoCurso: '7º Período', codigo: 'SSN00302', disciplina: 'Oficina Teórico-Prática do Serviço Social II-A (OTP II)', previsaoTotal: 60, turmasVespPrevistas: 1, turmasNotPrevistas: 2, alunosPorTurmaVesp: '30', alunosPorTurmaNot: '30 (2t)' },
  { id: 'pr-33', semestre: '2027.1', periodoCurso: '7º Período', codigo: 'SSN00300', disciplina: 'Movimentos Sociais e Serviço Social', previsaoTotal: 110, turmasVespPrevistas: 1, turmasNotPrevistas: 1, alunosPorTurmaVesp: '55', alunosPorTurmaNot: '55' },
  { id: 'pr-34', semestre: '2027.1', periodoCurso: '7º Período', codigo: 'SSN00314', disciplina: 'Questão Urbana, Agrária e Ambiental', previsaoTotal: 110, turmasVespPrevistas: 1, turmasNotPrevistas: 1, alunosPorTurmaVesp: '55', alunosPorTurmaNot: '55' },
  // 8º Período
  { id: 'pr-35', semestre: '2027.1', periodoCurso: '8º Período', codigo: 'SSN00288', disciplina: 'Estágio Supervisionado III-A', previsaoTotal: 90, turmasVespPrevistas: 0, turmasNotPrevistas: 1, alunosPorTurmaNot: '90 (campo)', observacoes: 'Agrupamento por campo/supervisão vinculado à SAE III.' },
  { id: 'pr-36', semestre: '2027.1', periodoCurso: '8º Período', codigo: 'SSN00319', disciplina: 'Supervisão Acadêmica de Estágio III-A (SAE III)', previsaoTotal: 75, turmasVespPrevistas: 1, turmasNotPrevistas: 4, alunosPorTurmaVesp: '15', alunosPorTurmaNot: '60 (4t)' },
  { id: 'pr-37', semestre: '2027.1', periodoCurso: '8º Período', codigo: 'SSN00307', disciplina: 'Pesquisa Social e Serviço Social (currículo antigo)', previsaoTotal: 55, turmasVespPrevistas: 0, turmasNotPrevistas: 1, alunosPorTurmaNot: '55', observacoes: 'Oferta complementar de transição do currículo antigo vigente.' },
  // 9º Período
  { id: 'pr-40', semestre: '2027.1', periodoCurso: '9º Período', codigo: 'SSN00322', disciplina: 'Oficina de Supervisão de Estágio em Serviço Social I', previsaoTotal: 15, turmasVespPrevistas: 0, turmasNotPrevistas: 1, alunosPorTurmaNot: '15' },
  // 10º Período
  { id: 'pr-42', semestre: '2027.1', periodoCurso: '10º Período', codigo: 'SSN00323', disciplina: 'Oficina de Supervisão de Estágio II', previsaoTotal: 15, turmasVespPrevistas: 0, turmasNotPrevistas: 1, alunosPorTurmaNot: '15' }
];

export const INITIAL_EMENTAS: EmentaRegistro[] = [
  {
    id: 'em-1',
    codigo: 'SSN00298',
    disciplina: 'Introdução ao Serviço Social-A',
    tipo: 'Obrigatoria',
    semestreReferencia: '2027.1',
    ementa: 'O Serviço Social na divisão social e técnica do trabalho; gênese e institucionalização da profissão no Brasil e seus fundamentos contemporâneos.',
    objetivos: 'Situar criticamente a profissão na sociedade capitalista e os pressupostos do projeto ético-político.',
    bibliografia: 'IAMAMOTO, M. V.; CARVALHO, R. Relações Sociais e Serviço Social no Brasil. Cortez; NETTO, J. P. Ditadura e Serviço Social.',
    atualizadoEm: '18/11/2026'
  },
  {
    id: 'em-2',
    codigo: 'SSN00280',
    disciplina: 'Tópicos Variáveis da Vida Social e da Formação Social Brasileira — Ecossocialismo e direitos socioambientais',
    tipo: 'Optativa',
    semestreReferencia: '2027.1',
    docenteAutor: 'Gustavo França Gomes',
    ementa: 'Crise estrutural do capital e crise ecológica; justiça ambiental, territórios tradicionais e Serviço Social frente às emergências climáticas.',
    objetivos: 'Analisar os conflitos socioambientais contemporâneos e as respostas das políticas públicas.',
    bibliografia: 'LÖWY, M. O que é o ecossocialismo?; SILVA, M. G. Questão Ambiental e Desenvolvimento Sustentável.',
    atualizadoEm: '10/11/2026'
  },
  {
    id: 'em-3',
    codigo: 'SSN00281',
    disciplina: 'Tópicos Variáveis em Fundamentos — Tecnologia, sociedade e educação',
    tipo: 'Optativa',
    semestreReferencia: '2027.1',
    docenteAutor: 'Andréa Araujo do Vale',
    ementa: 'Transformações no mundo do trabalho, plataformização, trabalho docente e impactos das tecnologias digitais na educação superior.',
    objetivos: 'Debater crítica e historicamente o avanço tecnológico e seus rebatimentos na formação profissional.',
    bibliografia: 'ANTUNES, R. O Privilégio da Servidão; LIMA, K. Contrarreforma na educação superior.',
    atualizadoEm: '08/11/2026'
  }
];

export const INITIAL_HISTORICO_SEMESTRES: HistoricoSemestreSnapshot[] = [
  {
    semestre: '2026.2',
    capturadoEm: '14/08/2026 11:50:00',
    totalRespondentes: 10,
    totalAlocacoes: 83,
    preferenciasDias: { Seg: 4, Ter: 5, Qua: 4, Qui: 3, Sex: 2, 'Comissão': 3 },
    turnoPreferidoCounts: { vespertino: 5, noturno: 9, ambas: 1 },
    optativasConfirmadas: 3,
    licencasPrevistas: 1,
    observacoes: 'Base confirmada de 2026.2; início do histórico sistemático de dias preferenciais.'
  },
  {
    semestre: '2027.1',
    capturadoEm: '18/11/2026 10:15:00',
    totalRespondentes: 10,
    totalAlocacoes: 29,
    preferenciasDias: { Seg: 5, Ter: 6, Qua: 4, Qui: 4, Sex: 2, 'Comissão': 4 },
    turnoPreferidoCounts: { vespertino: 6, noturno: 9, ambas: 2 },
    optativasConfirmadas: 4,
    licencasPrevistas: 1,
    observacoes: 'Ciclo 2027.1 iniciado prioritariamente pelo Formulário Externo e projeção da Coordenação.'
  }
];

export const INITIAL_DOSSIES_ANUAIS: DossieAnualRegistro[] = [
  {
    id: 'dos-2026-katia',
    ano: '2026',
    docente: 'KATIA REGINA DE SOUZA LIMA',
    apelido: 'Kátia Lima',
    nivel: 'Titular',
    cargo: 'Não exercendo cargo',
    semestresPresentes: ['2026.1', '2026.2'],
    chAnualEstimada: 16,
    turmasMinistradas: ['SSN00321 K1 (1N · 2026.2)', 'SSN00321 K2 (1V · 2026.2)'],
    orientacoesResumo: '3 orientandos graduação · 4 pós-graduação · +2 vagas ofertadas',
    pesquisasResumo: ['Grupo: Núcleo de Estudos sobre Trabalho, Educação e Serviço Social (NETESS)'],
    extensoesResumo: [],
    bolsistasCreditados: [],
    licencasAno: ['Sem licença solicitada em 2026.2']
  }
];

export function createInitialPlatformState(): UnifiedPlatformState {
  const grade2026_2 = parseRawGrade(RAW_GRADE_2026_2).map(g => ({ ...g, origem: 'manual' as const }));
  // 2027.1 é construído prioritariamente a partir das respostas do Formulário 2027.1 (sem clonagem em bloco de 2026.2)
  const grade2027_1 = buildInitialFormFirstGrade2027(grade2026_2);
  // Seed a 2026.1 snapshot for comparison demos
  const grade2026_1 = grade2026_2.slice(0, 62).map((item, idx) => ({
    ...item,
    id: 1000 + idx
  }));

  return {
    versaoSistema: '2.9.0',
    semestreAtivo: '2027.1',
    semestreComparacao: '2026.2',
    semestresDisponiveis: ['2027.1', '2026.2', '2026.1', '2025.2'],
    docentes: INITIAL_DOCENTES,
    catalogoDisciplinas: INITIAL_CATALOGO_DISCIPLINAS,
    salas: INITIAL_SALAS.map(s => ({ ...s })),
    regrasCH: [
      { cargo: 'Direção ESS', chMax: '4' },
      { cargo: 'Vice-Direção ESS', chMax: '4' },
      { cargo: 'Chefia de Departamento SSN', chMax: '4' },
      { cargo: 'Subchefia de Departamento SSN', chMax: '8' },
      { cargo: 'Coordenação de Curso ESS', chMax: '8' },
      { cargo: 'Coordenação de Pós-Graduação', chMax: '8' }
    ],
    padraoCH: '12',
    mapaPorSemestre: {
      '2027.1': INITIAL_MAPA_2027_1,
      '2026.2': INITIAL_MAPA_2026_2,
      '2026.1': {
        identificacao: INITIAL_MAPA_2026_2.identificacao.slice(0, 6).map(x => ({ ...x, semestre: '2026.1' })),
        disciplinas: INITIAL_MAPA_2026_2.disciplinas.slice(0, 8).map(x => ({ ...x, semestre: '2026.1' })),
        optativas: [],
        orientacao: INITIAL_MAPA_2026_2.orientacao.slice(0, 2).map(x => ({ ...x, semestre: '2026.1' })),
        pesquisa: [],
        extensao: [],
        licencas: [],
        sugestoes: [],
        validacoes: []
      }
    },
    gradesPorSemestre: {
      '2027.1': grade2027_1,
      '2026.2': grade2026_2,
      '2026.1': grade2026_1
    },
    statusGrades: {
      '2027.1': 'rascunho',
      '2026.2': 'confirmado',
      '2026.1': 'confirmado'
    },
    origemGrades: {
      '2027.1': 'Formulário 2027.1 (agregação seletiva 2026.2)'
    },
    docentesOcultosSemestre: {},
    afastamentos: INITIAL_AFASTAMENTOS,
    filaOptativas: INITIAL_FILA,
    criterioFila: 'Departamento SSN e Comissão de Planejamento definem o quantitativo semestral de disciplinas optativas ofertadas. Vigência do pedido (ano seguinte), interstício mínimo de 4 semestres, ausência de licença e disponibilidade em grade (Tabela de Pontuação + Minuta Art. 1º–3º).',
    criteriosFila: INITIAL_CRITERIOS_FILA,
    cenarioOptativas: 'padrao_7',
    qtdOptativasPlanejamento: 7,
    optativasTurmasPorSemestre: { '2027.1': 7, '2026.2': 7 },
    driveLinks: INITIAL_DRIVE_LINKS,
    alertasResolvidos: {},
    gruposVisuaisPesquisa: [],
    projecaoCoordenacao: {
      '2027.1': INITIAL_PROJECAO_COORDENACAO_2027_1
    },
    bancoEmentas: INITIAL_EMENTAS,
    historicoSemestres: INITIAL_HISTORICO_SEMESTRES,
    dossiesAnuais: INITIAL_DOSSIES_ANUAIS,
    auditoria: [
      {
        id: 'aud-29-1',
        timestamp: '27/11/2026 12:00:00',
        usuario: 'coordenacao.ssn@id.uff.br',
        aba: 'Plataforma Integrada v2.9.0',
        campo: 'Infraestrutura 2025/2 · Projeção 2027.1 · Memória Plurianual',
        antigo: 'Versão 2.8.0',
        novo: '18 salas c/ infra 2025/2 (+8 tolerância), Espaço Avançado modular, Projeção Coordenação (60/65), Dossiê Anual e Acervo de Ementas',
        operacao: 'sync_bridge'
      },
      {
        id: 'aud-27-1',
        timestamp: '18/11/2026 10:15:00',
        usuario: 'coordenacao.ssn@id.uff.br',
        aba: 'Planejamento 2027.1',
        campo: 'Construção pelo Formulário 2027.1',
        antigo: 'Coleta aberta (Mapa SSN)',
        novo: 'Grade 2027.1 iniciada a partir das respostas do Formulário (2026.2 apenas em lacunas específicas)',
        operacao: 'sync_bridge'
      },
      {
        id: 'aud-1',
        timestamp: '14/08/2026 11:50:00',
        usuario: 'coordenacao.ssn@id.uff.br',
        aba: 'Integração SSN',
        campo: 'Base Unificada',
        antigo: '2 bases separadas',
        novo: '54 docentes canônicos equalizados (SIAPE protegido em servidor)',
        operacao: 'sync_bridge'
      }
    ]
  };
}

