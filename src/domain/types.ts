/**
 * Unified Domain Types for SSN/UFF Integrated Planning Platform
 * Consolidates Project 1 (Mapa de Produção Docente) + Project 2 (Planejamento Acadêmico / Grade & Ensalamento)
 */

export type TurnoPreferencia = 'Vespertino' | 'Noturno' | 'Ambas' | '—' | '';
export type TurnoGrade = 'V' | 'N';
export type VinculoDocente = 'Docente' | 'Substituto';
export type TipoDisciplina = 'Obrigatoria' | 'Optativa' | 'Legado' | 'ext' | 'ev';

/** Canonical faculty member (single source of truth, ZERO PII in client state) */
export interface DocenteUnificado {
  id: string; // Opaque slug id, never SIAPE
  nome: string; // Canonical uppercase name
  apelido: string; // Short display name used in timetable grid
  nivel?: string; // Career rank (Adjunto I-IV, Associado I-IV, Titular, Substituto)
  tipo: VinculoDocente;
  ativo: boolean;
  confirmado: boolean;
  cargo: string;
  chMax: string; // Custom CH override (optional)
  temEmailCadastrado: boolean; // Boolean flag only, email never sent to public client
}

export interface DisciplinaCatalogo {
  codigo: string; // Canonical uppercase SSN00298 or EV/EXT
  codCurto: string; // e.g. '298' or 'EV'
  nome: string;
  tipo: TipoDisciplina;
  enfase?: string;
  fixa?: boolean;
}

export interface IdentificacaoRegistro {
  id: string;
  semestre: string;
  timestamp: string;
  docente: string;
  nivel: string;
  cargo: string;
  cargoOutro?: string;
  cargoFuncao?: string;
  licencaProxSem?: 'Sim' | 'Não' | '';
  dispensadoChefia?: boolean;
}

export interface DisciplinaEscolhaRegistro {
  id: string;
  semestre: string;
  timestamp: string;
  docente: string;
  codDisciplina: string;
  disciplina: string;
  turno: TurnoPreferencia;
  diasPreferenciais?: string[];
  criterioComissao?: boolean;
  dispensaMotivo?: 'chefia' | 'licenca' | '';
}

export interface OptativaInteresseRegistro {
  id: string;
  semestre: string;
  timestamp: string;
  docente: string;
  nucleo: string;
  outro?: string;
  disciplinaProposta: string;
  turno: string;
  turnoHoraPref?: string;
  diasSemana?: string[];
  confirmado: 'Sim' | 'Não';
}

export interface OrientacaoRegistro {
  id: string;
  semestre: string;
  timestamp: string;
  docente: string;
  vagasProximoPeriodo: string;
  justificativa: string;
  orientandosAtuais: string;
  temas: string;
  orientandosPosGraduacao: string;
}

export interface PesquisaRegistro {
  id: string;
  semestre: string;
  timestamp: string;
  docente: string;
  tipoPesquisa?: 'Grupo' | 'Projeto Isolado';
  nucleoGrupo: string;
  pesquisadores: string;
  docentesExternos: string;
  linhasPesquisa: string;
  possuiBolsistas: string;
  tipoBolsa: string;
  qtdBolsistas?: string;
  nomesBolsistas?: string;
  possuiNaoBolsistas?: string;
  qtdNaoBolsistas?: string;
}

export interface ExtensaoRegistro {
  id: string;
  semestre: string;
  timestamp: string;
  docente: string;
  tipo: 'Curso' | 'Programa' | 'Projeto';
  tituloAcao: string;
  coordenacao: string;
  periodoAcao: string;
  docentesExternos: string;
  possuiBolsistas: string;
  tipoBolsa: string;
}

export interface LicencaRegistro {
  id: string;
  semestre: string;
  timestamp: string;
  docente: string;
  modalidade: string;
  ano: string;
  especificacaoOutro?: string;
}

export interface SugestaoRegistro {
  id: string;
  semestre: string;
  timestamp: string;
  docente: string;
  sugestao: string;
}

export interface ValidacaoManualRegistro {
  nome: string;
  semestre: string;
  dataValidacao: string;
  cargo: string;
  cargoOutro?: string;
  cargoFuncao?: string;
}

export interface AlertaMapa {
  chave: string;
  tipo:
    | 'codigo_invalido'
    | 'novo_docente_confirmacao'
    | 'substituto'
    | 'nome_nao_casado'
    | 'nucleo_parecido'
    | 'nucleo_duplicado_compartilhado'
    | 'acao_duplicada_compartilhada'
    | 'licenca_conflito_grade'
    | 'optativa_fora_fila'
    | 'cargo_divergente';
  severidade: 'erro' | 'aviso' | 'info';
  aba: string;
  docente: string;
  detalhe: string;
  validado?: boolean;
  origemIntegracao?: boolean;
}

export interface AlocacaoGrade {
  id: number;
  cod: string; // e.g. '298', 'EV'
  turma: string;
  sala: string;
  dia: 1 | 2 | 3 | 4 | 5;
  hor: string; // '14-18', '18-22', '14-16', '16-18'
  prof: string; // '/' separated
  per: string; // '1V', '2N', 'OP', 'EX', 'EV'
  x: string; // ênfase or obs
  vagasEstimadas?: number; // Demanda/vagas estimadas para checagem de capacidade da sala
  moduloSala?: 'completo' | 'cadeiras_brancas' | 'cadeiras_pretas'; // Modulação Espaço Avançado (80 / 20 / 60)
  origem?: 'formulario' | 'fila_optativas' | 'lacuna_anterior' | 'manual';
}

export interface AfastamentoRow {
  id: string;
  ano: string;
  professor: string;
  inicio: string;
  fim: string;
  plenaria: string;
  modalidade: string;
  origem?: 'Planilha Afastamentos' | 'Previsto no Mapa';
}

export type FilaStatusCode = 'afastamento' | 'bloco1' | 'apto' | 'verificar' | 'fora_fila';

export interface FilaOptativaItem {
  id: string;
  posicao?: number;
  docente: string;
  prioridade: string;
  observacoes: string;
  statusFila?: FilaStatusCode;
  optativaNaGrade?: string;
  situacaoPrevisao?: string;
  solicitadoNoMapa?: boolean;
  disciplinaMapa?: string;
  turnoMapa?: string;
}

export type CriterioFilaCategoria = 'vigente' | 'gestao' | 'pontuacao' | 'prograd' | 'minuta';

export interface CriterioFilaItem {
  id: string;
  codigo: string;
  categoria: CriterioFilaCategoria;
  titulo: string;
  descricao: string;
  pontuacao?: string;
  fonteAuditavel?: string;
  ativo: boolean;
}

export interface DriveLinkItem {
  id: string;
  titulo: string;
  tipo: 'sheet' | 'doc';
  url: string;
  modulo: 'mapa' | 'grade' | 'ensalamento' | 'afastamentos' | 'fila' | 'cadastros';
  descricao: string;
}

export interface SalaCadastro {
  nome: string;
  bloco: string;
  capacidade?: number;
  infraestrutura?: string;
  semArCondicionado?: boolean;
  detalheMobiliario?: string;
  ventiladores?: boolean;
  arCondicionado?: boolean;
  datashow?: string; // 'SIM, C/HDMI' | 'SIM, S/HDMI' | 'N'
  caixaSom?: boolean;
  contingencialPos?: boolean;
}

export interface RegraCH {
  cargo: string;
  chMax: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  usuario: string;
  aba: string;
  campo: string;
  antigo: string;
  novo: string;
  operacao:
    | 'insert'
    | 'update'
    | 'delete'
    | 'replace'
    | 'sync_bridge'
    | 'validate_alert'
    | 'reorder_fila'
    | 'manual_validation';
}

export interface MapaSemestreData {
  identificacao: IdentificacaoRegistro[];
  disciplinas: DisciplinaEscolhaRegistro[];
  optativas: OptativaInteresseRegistro[];
  orientacao: OrientacaoRegistro[];
  pesquisa: PesquisaRegistro[];
  extensao: ExtensaoRegistro[];
  licencas: LicencaRegistro[];
  sugestoes: SugestaoRegistro[];
  validacoes: ValidacaoManualRegistro[];
}

export interface FormFeederPayload {
  semestre: string;
  identificacao: {
    email: string;
    nome: string;
    nivel: string;
    substNome?: string;
    substSiape?: string;
    cress?: string;
    cargo: string;
    cargoOutro?: string;
    cargoFuncao?: string;
    licencaProxSem?: 'Sim' | 'Não' | '';
  };
  disciplinasDispensado: boolean;
  disciplinasDispensaMotivo?: 'chefia' | 'licenca' | '';
  disciplinasGraduacao: Array<{
    codigo: string;
    nome: string;
    turno: TurnoPreferencia;
    diasPreferenciais?: string[];
    criterioComissao?: boolean;
  }>;
  optativas: {
    nucleo: string;
    outro?: string;
    disciplina?: string;
    turno?: string;
    turnoHoraPref?: string;
    diasSemana?: string[];
    confirmado: boolean;
  };
  orientacao: {
    possibilidades: string;
    justificativa?: string;
    orientandosAtual: string;
    temasInteresse: string[];
    orientandosPosAtual: string;
  };
  pesquisa: Array<{
    tipoPesquisa?: 'Grupo' | 'Projeto Isolado';
    nucleo: string;
    pesquisadores: string;
    docentesExternos: string;
    linhas: string;
    possuiBolsistas: string;
    tipoBolsa: string;
    qtdBolsistas?: string;
    nomesBolsistas?: string;
    possuiNaoBolsistas?: string;
    qtdNaoBolsistas?: string;
  }>;
  extensao: Array<{
    tipo: string;
    titulo: string;
    coordenacao: string[];
    docentesExternos: string;
    periodo: string;
    possuiBolsistas: string;
    tipoBolsa: string;
  }>;
  licenca: {
    resposta: string;
    ano: number | string;
    outro?: string;
  };
  sugestoes: string;
}

export interface ProjecaoDisciplinaCurso {
  id: string;
  semestre: string;
  periodoCurso: string;
  codigo: string;
  codigoAlternativoPdf?: string;
  disciplina: string;
  previsaoTotal: number;
  turmasVespPrevistas: number;
  turmasNotPrevistas: number;
  alunosPorTurmaVesp?: string;
  alunosPorTurmaNot?: string;
  excedentesNoturno?: boolean;
  observacoes?: string;
}

export interface EmentaRegistro {
  id: string;
  codigo: string;
  disciplina: string;
  tipo: TipoDisciplina;
  semestreReferencia: string;
  docenteAutor?: string;
  ementa: string;
  objetivos?: string;
  bibliografia?: string;
  atualizadoEm: string;
}

export interface HistoricoSemestreSnapshot {
  semestre: string;
  capturadoEm: string;
  totalRespondentes: number;
  totalAlocacoes: number;
  preferenciasDias: Record<'Seg' | 'Ter' | 'Qua' | 'Qui' | 'Sex' | 'Comissão', number>;
  turnoPreferidoCounts: { vespertino: number; noturno: number; ambas: number };
  optativasConfirmadas: number;
  licencasPrevistas: number;
  observacoes?: string;
}

export interface DossieAnualRegistro {
  id: string;
  ano: string;
  docente: string;
  apelido: string;
  nivel: string;
  cargo: string;
  semestresPresentes: string[];
  chAnualEstimada: number;
  turmasMinistradas: string[];
  orientacoesResumo: string;
  pesquisasResumo: string[];
  extensoesResumo: string[];
  bolsistasCreditados: string[];
  licencasAno: string[];
  observacoesComissao?: string;
}

export type PrintMode =
  | 'dossie_unificado'
  | 'grade_turmas'
  | 'grade_salas'
  | 'grade_docente'
  | 'grade_eventos'
  | 'mapa_aba'
  | 'mapa_entregas'
  | 'mapa_rel6'
  | 'resumo_docente'
  | 'afastamentos'
  | 'fila_optativas'
  | 'historico'
  | 'dossie_anual_docente'
  | 'previsao_formulario'
  | 'projecao_coordenacao';

export interface PrintRequest {
  mode: PrintMode;
  titulo?: string;
  abaMapa?: string;
  docenteNome?: string;
  salaFiltro?: string;
  anoDossie?: string;
  rel6Id?:
    | 'alocacao'
    | 'cobertura'
    | 'orientacao'
    | 'dossie'
    | 'pesquisa'
    | 'extensao'
    | 'comparacao'
    | 'ata'
    | 'todos';
  oriModo?: 'vagas' | 'indisp' | 'todos';
  pesqAnchor?: 'nucleo' | 'pesquisadores' | 'linhas';
  extOrder?: 'tipo_projeto' | 'curso_primeiro' | 'titulo' | 'coordenacao';
  ocultarSemInteresse?: boolean;
  gradeLayout?: 'matriz_completa' | 'matriz_turno' | 'lista';
  ensalamentoLayout?: 'legado_completo' | 'legado_turno' | 'cards';
  somenteComTurmas?: boolean;
  agrupamentoMapa?: 'nenhum' | 'docente' | 'codigo' | 'disciplina';
  sortCol?: string;
  sortDir?: 'asc' | 'desc';
  filterDocente?: string;
  filterTurno?: string;
  searchQuery?: string;
}

export interface UnifiedPlatformState {
  versaoSistema: string;
  semestreAtivo: string;
  semestreComparacao: string;
  semestresDisponiveis: string[];
  docentes: DocenteUnificado[];
  catalogoDisciplinas: DisciplinaCatalogo[];
  salas: SalaCadastro[];
  regrasCH: RegraCH[];
  padraoCH: string;
  mapaPorSemestre: Record<string, MapaSemestreData>;
  gradesPorSemestre: Record<string, AlocacaoGrade[]>;
  statusGrades: Record<string, 'confirmado' | 'rascunho'>;
  origemGrades: Record<string, string>;
  docentesOcultosSemestre: Record<string, string[]>;
  afastamentos: AfastamentoRow[];
  filaOptativas: FilaOptativaItem[];
  criterioFila: string;
  criteriosFila: CriterioFilaItem[];
  cenarioOptativas: 'padrao_7' | 'prograd_9' | 'ampliado_10';
  qtdOptativasPlanejamento?: number;
  optativasTurmasPorSemestre?: Record<string, number>;
  driveLinks: DriveLinkItem[];
  alertasResolvidos: Record<string, 'validado' | 'excluido'>;
  gruposVisuaisPesquisa: Array<{ id: string; titulo: string; titulos: string[] }>;
  projecaoCoordenacao: Record<string, ProjecaoDisciplinaCurso[]>;
  bancoEmentas: EmentaRegistro[];
  historicoSemestres: HistoricoSemestreSnapshot[];
  dossiesAnuais: DossieAnualRegistro[];
  auditoria: AuditEntry[];
}


