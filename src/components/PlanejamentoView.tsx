import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  CopyCheck,
  Download,
  ExternalLink,
  FileSpreadsheet,
  GitCompare,
  Layers,
  ListOrdered,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import { SortableTh } from './SortableTh';
import {
  avaliarCapacidadeAlocacao,
  buildSafeCsv,
  computeActiveAfastamentos,
  computeDemandaMapa,
  computeFilaCrossCheck,
  computeGradeConflicts,
  computeHorasDocente,
  computeOptativasSimulacaoOculta,
  computeProjecaoVsGrade,
  getCapacidadeModuloSala,
  getNomeDisciplinaGrade,
  getSalaInfo,
  isAfastamentoAtivoNoSemestre,
  sugerirAcoesSalaAlocacao,
  sugerirSalasPorCapacidade,
  TOLERANCIA_CADEIRAS_LUGARES
} from '../domain/integration';
import {
  chaveNormalizada,
  encontrarDocenteCanonico,
  gerarCodigoTurmaOptativa,
  sliceProgressive,
  sortRecords,
  toCodCompleto,
  toCodCurto
} from '../domain/normalization';
import { INITIAL_CRITERIOS_FILA } from '../domain/seedData';
import type {
  AfastamentoRow,
  AlocacaoGrade,
  CriterioFilaCategoria,
  CriterioFilaItem,
  DisciplinaCatalogo,
  DocenteUnificado,
  FilaStatusCode,
  PrintRequest,
  ProjecaoDisciplinaCurso,
  SalaCadastro,
  TipoDisciplina,
  TurnoGrade,
  UnifiedPlatformState,
  VinculoDocente
} from '../domain/types';

export type PlanejamentoSubTab =
  | 'grade'
  | 'docentes'
  | 'ensalamento'
  | 'lista'
  | 'afastamentos'
  | 'fila'
  | 'cadastros'
  | 'projecao'
  | 'pendencias';

interface PlanejamentoViewProps {
  state: UnifiedPlatformState;
  semestre: string;
  filterDocente: string;
  filterTurno: string;
  searchQuery: string;
  initialSubTab?: PlanejamentoSubTab;
  quickAddNonce?: number;
  onClearFilters?: () => void;
  onSaveAlocacao: (item: AlocacaoGrade) => void;
  onDeleteAlocacao: (id: number) => void;
  onToggleStatusGrade: () => void;
  onToggleDocenteProp: (docId: string, field: 'ativo' | 'confirmado') => void;
  onUpdateDocente: (docente: DocenteUnificado) => void;
  onSaveDisciplinaCatalogo: (disc: DisciplinaCatalogo) => void;
  onSaveSala: (sala: SalaCadastro, originalNome?: string) => void;
  onAddAfastamento: (row: AfastamentoRow) => void;
  onUpdateAfastamento: (row: AfastamentoRow) => void;
  onReorderFila: (id: string, action: 'up' | 'down' | 'remove') => void;
  onCloneBase: (origem: string, destino: string) => void;
  onConstruirPeloFormulario: () => void;
  onAgregarLacunas: (
    origem: string,
    modo: 'obrigatorias_sem_cobertura' | 'eventos_ev' | 'codigos_especificos',
    codigosSelecionados?: string[]
  ) => void;
  onSaveCriteriosFila: (criterios: CriterioFilaItem[]) => void;
  onChangeOptativasPlanejamento: (qtd: number, targetSem?: string) => void;
  onSaveProjecao?: (semestre: string, item: ProjecaoDisciplinaCurso) => void;
  onQuickPrint: (req: PrintRequest) => void;
  onToast: (msg: string, kind?: 'ok' | 'err' | 'info') => void;
}

const DIAS_LABEL: Array<{ dia: 1 | 2 | 3 | 4 | 5; label: string }> = [
  { dia: 1, label: '2ª feira' },
  { dia: 2, label: '3ª feira' },
  { dia: 3, label: '4ª feira' },
  { dia: 4, label: '5ª feira' },
  { dia: 5, label: '6ª feira' }
];

const PERIODOS_OPCOES = [
  '1V', '1N', '2V', '2N', '3V', '3N', '4V', '4N',
  '5V', '5N', '6V', '6N', '7V', '7N', '8V', '8N',
  'OP', 'EX', 'EV'
];

const CATEGORIA_CRITERIO_LABEL: Record<CriterioFilaCategoria, string> = {
  vigente: 'Critério Vigente',
  gestao: 'Gestão & Adiamentos',
  pontuacao: 'Pontuação Objetiva',
  prograd: 'Oferta Departamental',
  minuta: 'Minuta Colegiado'
};

export const PlanejamentoView: React.FC<PlanejamentoViewProps> = ({
  state,
  semestre,
  filterDocente,
  filterTurno,
  searchQuery,
  initialSubTab = 'grade',
  quickAddNonce = 0,
  onClearFilters,
  onSaveAlocacao,
  onDeleteAlocacao,
  onToggleStatusGrade,
  onToggleDocenteProp,
  onUpdateDocente,
  onSaveDisciplinaCatalogo,
  onSaveSala,
  onAddAfastamento,
  onUpdateAfastamento,
  onReorderFila,
  onConstruirPeloFormulario,
  onAgregarLacunas,
  onSaveCriteriosFila,
  onChangeOptativasPlanejamento,
  onSaveProjecao,
  onQuickPrint,
  onToast
}) => {
  const [subTab, setSubTab] = useState<PlanejamentoSubTab>(initialSubTab);
  const [turnoGrade, setTurnoGrade] = useState<TurnoGrade>('V');
  const [onlyConflicts, setOnlyConflicts] = useState<boolean>(false);
  const [somenteComTurmas, setSomenteComTurmas] = useState<boolean>(false);
  const [ensalamentoView, setEnsalamentoView] = useState<'legado' | 'cards'>('legado');
  const [capFilter, setCapFilter] = useState<'todas' | 'pequena' | 'media' | 'grande' | 'sem_ac'>('todas');
  const [cadastroView, setCadastroView] = useState<'docentes' | 'disciplinas' | 'salas'>('docentes');
  const [showToolsMenu, setShowToolsMenu] = useState<boolean>(false);
  const [openRoomAlertKey, setOpenRoomAlertKey] = useState<string | null>(null);
  const [editingProjecao, setEditingProjecao] = useState<ProjecaoDisciplinaCurso | null>(null);
  const [chunkLimit, setChunkLimit] = useState<number>(30);
  const [editing, setEditing] = useState<AlocacaoGrade | null>(null);
  const [edCodManual, setEdCodManual] = useState<boolean>(false);
  const [edSalaManual, setEdSalaManual] = useState<boolean>(false);
  const [edPerManual, setEdPerManual] = useState<boolean>(false);
  const [edProfManual, setEdProfManual] = useState<boolean>(false);

  const [sortCol, setSortCol] = useState<string>('cod');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  // Selective Gap Aggregation Modal state
  const [showGapModal, setShowGapModal] = useState<boolean>(false);
  const [gapModo, setGapModo] = useState<
    'codigos_especificos' | 'obrigatorias_sem_cobertura' | 'eventos_ev'
  >('codigos_especificos');
  const [gapSelectedCodes, setGapSelectedCodes] = useState<Record<string, boolean>>({});

  // Optative Queue Criteria Modal & Editable Offer List state
  const [showCriteriosModal, setShowCriteriosModal] = useState<boolean>(false);
  const [criterioCatFilter, setCriterioCatFilter] = useState<'todos' | CriterioFilaCategoria>('todos');
  const [draftCriterios, setDraftCriterios] = useState<CriterioFilaItem[]>(state.criteriosFila);
  const [showOptListaEditor, setShowOptListaEditor] = useState<boolean>(false);
  const [novoOptSem, setNovoOptSem] = useState<string>('');
  const [novoOptQtd, setNovoOptQtd] = useState<number>(7);

  // Add / Edit Afastamento state
  const [afProf, setAfProf] = useState('');
  const [afMod, setAfMod] = useState('Licença Capacitação');
  const [afAno, setAfAno] = useState(semestre.split('.')[0] || '2027');
  const [afInicio, setAfInicio] = useState('');
  const [afFim, setAfFim] = useState('');
  const [afPlenaria, setAfPlenaria] = useState('');
  const [editingAf, setEditingAf] = useState<AfastamentoRow | null>(null);

  // Edit Docente / Disciplina / Sala modals
  const [editingDocente, setEditingDocente] = useState<DocenteUnificado | null>(null);
  const [editingDisciplina, setEditingDisciplina] = useState<DisciplinaCatalogo | null>(null);
  const [editingSala, setEditingSala] = useState<{ data: SalaCadastro; originalNome?: string } | null>(null);

  const handleSort = (col: string) => {
    if (sortCol === col) {
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir(col === 'ano' ? 'desc' : 'asc');
    }
  };

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    setAfAno(semestre.split('.')[0] || '2027');
  }, [semestre]);

  useEffect(() => {
    const defaultColMap: Record<PlanejamentoSubTab, string> = {
      grade: 'sala',
      docentes: 'docente',
      ensalamento: 'sala',
      lista: 'cod',
      afastamentos: 'ano',
      fila: 'posicao',
      cadastros: 'nome',
      projecao: 'cod',
      pendencias: 'cod'
    };
    setSortCol(defaultColMap[subTab]);
    setSortDir(subTab === 'afastamentos' ? 'desc' : 'asc');
    setChunkLimit(30);
    setOpenRoomAlertKey(null);
  }, [subTab, semestre]);

  useEffect(() => {
    setDraftCriterios(state.criteriosFila);
  }, [state.criteriosFila]);

  useEffect(() => {
    setEdCodManual(false);
    setEdSalaManual(false);
    setEdPerManual(false);
    setEdProfManual(false);
  }, [editing?.id]);

  useEffect(() => {
    if (quickAddNonce > 0) {
      openNewModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickAddNonce]);

  useEffect(() => {
    const anyOpen =
      Boolean(editing) ||
      showGapModal ||
      showCriteriosModal ||
      Boolean(editingAf) ||
      Boolean(editingDocente) ||
      Boolean(editingDisciplina) ||
      Boolean(editingSala) ||
      Boolean(editingProjecao) ||
      Boolean(openRoomAlertKey) ||
      showToolsMenu;
    if (!anyOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (editing) setEditing(null);
      else if (showGapModal) setShowGapModal(false);
      else if (showCriteriosModal) setShowCriteriosModal(false);
      else if (editingAf) setEditingAf(null);
      else if (editingDocente) setEditingDocente(null);
      else if (editingDisciplina) setEditingDisciplina(null);
      else if (editingSala) setEditingSala(null);
      else if (editingProjecao) setEditingProjecao(null);
      else if (openRoomAlertKey) setOpenRoomAlertKey(null);
      else if (showToolsMenu) setShowToolsMenu(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    editing,
    showGapModal,
    showCriteriosModal,
    editingAf,
    editingDocente,
    editingDisciplina,
    editingSala,
    editingProjecao,
    openRoomAlertKey,
    showToolsMenu
  ]);

  const grade = state.gradesPorSemestre[semestre] || [];
  const mapa = state.mapaPorSemestre[semestre];
  const statusGrade = state.statusGrades[semestre] || 'rascunho';
  const semBase = state.semestreComparacao || '2026.2';

  const conflicts = useMemo(
    () => computeGradeConflicts(grade, state.docentes),
    [grade, state.docentes]
  );

  const demanda = useMemo(
    () => computeDemandaMapa(mapa, state.docentes),
    [mapa, state.docentes]
  );

  const cargasDocentesRaw = useMemo(
    () =>
      computeHorasDocente(
        grade,
        state.docentes,
        state.regrasCH,
        state.padraoCH,
        state.docentesOcultosSemestre[semestre] || []
      ),
    [grade, state.docentes, state.regrasCH, state.padraoCH, state.docentesOcultosSemestre, semestre]
  );

  const cargasDocentesSorted = useMemo(() => {
    const filtered = cargasDocentesRaw.filter(
      c =>
        (!somenteComTurmas || c.turmas.length > 0) &&
        (!filterDocente || chaveNormalizada(c.docente.nome) === chaveNormalizada(filterDocente)) &&
        (!searchQuery ||
          chaveNormalizada(`${c.docente.nome} ${c.docente.apelido} ${c.docente.cargo}`).includes(
            chaveNormalizada(searchQuery)
          ))
    );
    return sortRecords(
      filtered,
      c =>
        sortCol === 'cargo'
          ? c.docente.cargo || ''
          : sortCol === 'horas'
          ? c.horas
          : sortCol === 'turmas'
          ? c.turmas.map(t => t.cod).join(', ')
          : c.docente.apelido,
      sortDir
    );
  }, [cargasDocentesRaw, somenteComTurmas, filterDocente, searchQuery, sortCol, sortDir]);

  const afastamentosUnificados = useMemo(() => {
    const base = computeActiveAfastamentos(state.afastamentos, mapa, semestre, state.docentes).filter(
      a =>
        (!filterDocente ||
          chaveNormalizada(a.professor).includes(chaveNormalizada(filterDocente.split(' ')[0]))) &&
        (!searchQuery ||
          chaveNormalizada(`${a.ano} ${a.professor} ${a.modalidade} ${a.plenaria}`).includes(
            chaveNormalizada(searchQuery)
          ))
    );
    return sortRecords(
      base,
      a =>
        sortCol === 'ano'
          ? Number(String(a.ano || '').replace(/\D/g, '')) || 0
          : sortCol === 'modalidade'
          ? a.modalidade
          : sortCol === 'inicio'
          ? a.inicio
          : sortCol === 'fim'
          ? a.fim
          : sortCol === 'plenaria'
          ? a.plenaria
          : sortCol === 'ativo'
          ? isAfastamentoAtivoNoSemestre(a, semestre)
            ? '1'
            : '2'
          : a.professor,
      sortDir
    );
  }, [state.afastamentos, mapa, semestre, state.docentes, filterDocente, searchQuery, sortCol, sortDir]);

  const afastamentosAtivosSet = useMemo(() => {
    const set = new Set<string>();
    for (const a of afastamentosUnificados) {
      if (!isAfastamentoAtivoNoSemestre(a, semestre)) continue;
      set.add(chaveNormalizada(a.professor));
      const canon = encontrarDocenteCanonico(a.professor, state.docentes);
      if (canon) {
        set.add(chaveNormalizada(canon.nome));
        set.add(chaveNormalizada(canon.apelido));
      }
    }
    return set;
  }, [afastamentosUnificados, semestre, state.docentes]);

  const isProfAfastado = (profStr: string): boolean => {
    if (!profStr) return false;
    return profStr
      .split('/')
      .map(s => s.trim())
      .filter(Boolean)
      .some(p => {
        if (afastamentosAtivosSet.has(chaveNormalizada(p))) return true;
        const canon = encontrarDocenteCanonico(p, state.docentes);
        return canon ? afastamentosAtivosSet.has(chaveNormalizada(canon.nome)) : false;
      });
  };

  const filaCruzada = useMemo(() => {
    const base = computeFilaCrossCheck(state.filaOptativas, grade, mapa, state.docentes).filter(
      f =>
        (!filterDocente ||
          chaveNormalizada(f.docente).includes(chaveNormalizada(filterDocente.split(' ')[0]))) &&
        (!searchQuery ||
          chaveNormalizada(
            `${f.docente} ${f.prioridade} ${f.observacoes} ${f.situacaoPrevisao || ''} ${f.disciplinaMapa || ''}`
          ).includes(chaveNormalizada(searchQuery)))
    );
    return sortRecords(
      base,
      f =>
        sortCol === 'docente'
          ? f.docente
          : sortCol === 'prioridade'
          ? f.prioridade
          : sortCol === 'status'
          ? f.statusFila || f.observacoes
          : f.posicao || 999,
      sortDir
    );
  }, [state.filaOptativas, grade, mapa, state.docentes, filterDocente, searchQuery, sortCol, sortDir]);

  const cadastrosSorted = useMemo(() => {
    const filtered = state.docentes.filter(
      d =>
        (!filterDocente || chaveNormalizada(d.nome) === chaveNormalizada(filterDocente)) &&
        (!searchQuery ||
          chaveNormalizada(`${d.nome} ${d.apelido} ${d.tipo} ${d.cargo}`).includes(
            chaveNormalizada(searchQuery)
          ))
    );
    return sortRecords(
      filtered,
      d =>
        sortCol === 'apelido'
          ? d.apelido
          : sortCol === 'tipo'
          ? d.tipo
          : sortCol === 'cargo'
          ? d.cargo
          : sortCol === 'ativo'
          ? d.ativo
            ? 'Ativo'
            : 'Inativo'
          : d.nome,
      sortDir
    );
  }, [state.docentes, filterDocente, searchQuery, sortCol, sortDir]);

  const effectiveTurno: TurnoGrade =
    filterTurno === 'Noturno' ? 'N' : filterTurno === 'Vespertino' ? 'V' : turnoGrade;

  const matchRowFilter = (r: AlocacaoGrade) => {
    if (filterDocente) {
      const targetDoc = state.docentes.find(
        d => chaveNormalizada(d.nome) === chaveNormalizada(filterDocente)
      );
      const apelidoKey = targetDoc ? chaveNormalizada(targetDoc.apelido) : '';
      const nomeKey = chaveNormalizada(filterDocente);
      const profKey = chaveNormalizada(r.prof);
      if (!profKey.includes(apelidoKey) && !profKey.includes(nomeKey)) return false;
    }
    if (searchQuery) {
      const q = chaveNormalizada(searchQuery);
      const hay = chaveNormalizada(`${r.cod} ${r.turma} ${r.sala} ${r.prof} ${r.per} ${r.x}`);
      if (!hay.includes(q)) return false;
    }
    if (onlyConflicts && !conflicts.has(r.id)) return false;
    return true;
  };

  const gradeListaSorted = useMemo(() => {
    const filtered = grade.filter(matchRowFilter);
    return sortRecords(
      filtered,
      r =>
        sortCol === 'turma'
          ? r.turma
          : sortCol === 'per'
          ? r.per
          : sortCol === 'sala'
          ? r.sala
          : sortCol === 'dia'
          ? `${r.dia}-${r.hor}`
          : sortCol === 'prof'
          ? r.prof || r.x || '—'
          : sortCol === 'origem'
          ? r.origem || 'manual'
          : r.cod,
      sortDir
    );
  }, [grade, filterDocente, searchQuery, onlyConflicts, conflicts, sortCol, sortDir]);

  const gradeTurno = useMemo(() => {
    return grade.filter(r => {
      const isVesp = /^1[46]/.test(r.hor);
      if (effectiveTurno === 'V' && !isVesp) return false;
      if (effectiveTurno === 'N' && isVesp) return false;
      return matchRowFilter(r);
    });
  }, [grade, effectiveTurno, filterDocente, searchQuery, onlyConflicts, conflicts]);

  const salasGrid = useMemo(() => {
    return sortRecords(
      Array.from(new Set(gradeTurno.map(r => r.sala).filter(Boolean))),
      s => s,
      'asc'
    );
  }, [gradeTurno]);

  const openNewModal = (preset?: Partial<AlocacaoGrade>) => {
    const nextId = Math.max(0, ...grade.map(g => g.id)) + 1;
    setEditing({
      id: nextId,
      cod: preset?.cod || '',
      turma: preset?.turma || '',
      sala: preset?.sala || '207',
      dia: preset?.dia || 1,
      hor: preset?.hor || (effectiveTurno === 'V' ? '14-18' : '18-22'),
      prof: preset?.prof || '',
      per: preset?.per || (effectiveTurno === 'V' ? '1V' : '1N'),
      x: preset?.x || '',
      origem: 'manual'
    });
  };

  const handleExportGradeCsv = () => {
    const headers = ['Semestre', 'Código', 'Turma', 'Período', 'Sala', 'Dia', 'Horário', 'Docente(s)', 'Ênfase', 'Origem'];
    const rows = gradeListaSorted.map(r => [
      semestre,
      r.cod,
      r.turma,
      r.per,
      r.sala,
      DIAS_LABEL.find(d => d.dia === r.dia)?.label || r.dia,
      r.hor,
      r.prof,
      r.x,
      r.origem || 'manual'
    ]);
    const csv = buildSafeCsv(headers, rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `grade_ssn_${semestre}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`Grade ${semestre} exportada na ordem atual com proteção anti-fórmula.`, 'ok');
  };

  const obrigatoriasGaps = useMemo(() => {
    const allocated = new Set(grade.map(g => toCodCurto(g.cod)));
    return sortRecords(
      state.catalogoDisciplinas.filter(
        c => c.tipo === 'Obrigatoria' && c.codCurto !== 'DISPENSADO' && !allocated.has(c.codCurto)
      ),
      c => c.codCurto,
      'asc'
    );
  }, [grade, state.catalogoDisciplinas]);

  const prevSemestre = semBase && semBase !== semestre ? semBase : state.semestresDisponiveis[1] || '';
  const prevGrade = prevSemestre ? state.gradesPorSemestre[prevSemestre] || [] : [];

  const driveModuloMap: Record<PlanejamentoSubTab, 'grade' | 'ensalamento' | 'afastamentos' | 'fila' | 'cadastros'> = {
    grade: 'grade',
    docentes: 'grade',
    lista: 'grade',
    ensalamento: 'ensalamento',
    afastamentos: 'afastamentos',
    fila: 'fila',
    cadastros: 'cadastros',
    projecao: 'grade',
    pendencias: 'cadastros'
  };
  const activeDriveLink = state.driveLinks.find(d => d.modulo === driveModuloMap[subTab]);

  const subTabMeta: Record<PlanejamentoSubTab, { label: string; subtitle: string; icon: React.ReactNode }> = {
    grade: {
      label: 'Grade Unificada',
      subtitle: 'Grade semanal construída prioritariamente pelo Formulário Externo com indicadores do Mapa.',
      icon: <CalendarDays className="w-4 h-4" />
    },
    docentes: {
      label: 'Docentes & CH',
      subtitle: 'Cálculo de carga horária respeitando chefia/direção (4h), coordenações (8h) e padrão (12h).',
      icon: <Users className="w-4 h-4" />
    },
    ensalamento: {
      label: 'Ensalamento por Sala',
      subtitle: 'Ocupação semanal das salas 2025/2 com tolerância +8 cadeiras, alertas AV/AC e folha de porta.',
      icon: <Building2 className="w-4 h-4" />
    },
    lista: {
      label: 'Lista Editável (A–Z)',
      subtitle: 'Clique no cabeçalho de qualquer coluna para ordenar; a impressão segue exatamente a tela.',
      icon: <FileSpreadsheet className="w-4 h-4" />
    },
    afastamentos: {
      label: 'Afastamentos & Licenças',
      subtitle: 'Planilha oficial combinada às previsões de licença declaradas no Formulário do Mapa.',
      icon: <Layers className="w-4 h-4" />
    },
    fila: {
      label: 'Fila de Optativas & Critérios',
      subtitle: 'Ordem de prioridade, opção do planejamento por período e critérios departamentais.',
      icon: <ListOrdered className="w-4 h-4" />
    },
    cadastros: {
      label: 'Cadastros Unificados',
      subtitle: 'Catálogo de docentes, disciplinas e quadro oficial de salas ESS 2025/2 (Zero PII no cliente).',
      icon: <BookOpen className="w-4 h-4" />
    },
    projecao: {
      label: 'Projeção da Coordenação',
      subtitle: 'Previsão de demanda discente (padrão 60 alunos, alerta até 65, 2ª turma acima de 65).',
      icon: <BarChart3 className="w-4 h-4" />
    },
    pendencias: {
      label: 'Pendências Cruzadas',
      subtitle: 'Obrigatórias sem alocação, dispensas por chefia e agregação seletiva de lacunas.',
      icon: <GitCompare className="w-4 h-4" />
    }
  };
  const currentMeta = subTabMeta[subTab];

  const editingDemanda = editing ? demanda.porCodigo[toCodCurto(editing.cod)] : undefined;
  const sortedDocentesModal = useMemo(
    () => sortRecords(state.docentes.filter(d => d.ativo), d => d.apelido, 'asc'),
    [state.docentes]
  );
  const sortedCatalogoModal = useMemo(
    () => sortRecords(state.catalogoDisciplinas, c => c.codigo, 'asc'),
    [state.catalogoDisciplinas]
  );
  const catalogoDisciplinasSorted = useMemo(() => {
    const filtered = state.catalogoDisciplinas.filter(
      c =>
        !searchQuery ||
        chaveNormalizada(`${c.codigo} ${c.nome} ${c.tipo} ${c.enfase || ''}`).includes(
          chaveNormalizada(searchQuery)
        )
    );
    return sortRecords(
      filtered,
      c =>
        sortCol === 'nome'
          ? c.nome
          : sortCol === 'tipo'
          ? c.tipo
          : sortCol === 'enfase'
          ? c.enfase || ''
          : c.codigo,
      sortDir
    );
  }, [state.catalogoDisciplinas, searchQuery, sortCol, sortDir]);

  const statusFilaStyle = (code?: FilaStatusCode) => {
    if (code === 'bloco1') {
      return { label: 'Prioritário', bg: 'var(--brand-soft)', fg: 'var(--brand-text)' };
    }
    if (code === 'afastamento') {
      return { label: 'Afastamento', bg: 'var(--paper-3)', fg: 'var(--ink-2)' };
    }
    if (code === 'verificar') {
      return { label: 'VERIFICAR', bg: 'var(--danger-bg)', fg: 'var(--danger)' };
    }
    if (code === 'fora_fila') {
      return { label: 'Fora da fila', bg: 'var(--danger-bg)', fg: 'var(--danger)' };
    }
    return { label: 'Apto na fila', bg: 'var(--gold-soft)', fg: 'var(--gold-2)' };
  };

  const hiddenOptLimit =
    state.optativasTurmasPorSemestre?.[semestre] ??
    state.qtdOptativasPlanejamento ??
    7;

  const simulacaoOcultaIds = useMemo(
    () => computeOptativasSimulacaoOculta(state.filaOptativas, hiddenOptLimit),
    [state.filaOptativas, hiddenOptLimit]
  );

  const optativasSemestresLista = useMemo(() => {
    const keys = new Set<string>([
      ...state.semestresDisponiveis,
      ...Object.keys(state.optativasTurmasPorSemestre || {})
    ]);
    return sortRecords(Array.from(keys), s => s, 'desc');
  }, [state.semestresDisponiveis, state.optativasTurmasPorSemestre]);

  const filaResumo = useMemo(() => {
    const selecionados = filaCruzada.filter(f => simulacaoOcultaIds.has(f.id)).length;
    const afast = filaCruzada.filter(f => f.statusFila === 'afastamento').length;
    const verif = filaCruzada.filter(f => f.statusFila === 'verificar').length;
    const solicitados = filaCruzada.filter(f => f.solicitadoNoMapa).length;
    return { selecionados, afast, verif, solicitados };
  }, [filaCruzada, simulacaoOcultaIds]);

  const filteredDraftCriterios = useMemo(
    () =>
      criterioCatFilter === 'todos'
        ? draftCriterios
        : draftCriterios.filter(c => c.categoria === criterioCatFilter),
    [draftCriterios, criterioCatFilter]
  );

  return (
    <div className="space-y-4">
      {/* Slim Single-Row Contextual Action Bar */}
      <div className="panel" style={{ overflow: 'visible' }}>
        <div className="panel-head">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="ic">{currentMeta.icon}</span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-semibold m-0 leading-tight">
                  {currentMeta.label} · {semestre}
                </h2>
                <button
                  type="button"
                  onClick={onToggleStatusGrade}
                  className="px-2 py-0.5 rounded text-[10.5px] font-semibold tracking-wide cursor-pointer border whitespace-nowrap"
                  style={{
                    backgroundColor: statusGrade === 'confirmado' ? 'var(--brand-soft)' : 'var(--gold-soft)',
                    borderColor: statusGrade === 'confirmado' ? 'var(--brand)' : 'var(--gold)',
                    color: statusGrade === 'confirmado' ? 'var(--brand-text)' : 'var(--gold-2)'
                  }}
                  title="Clique para alternar entre Em Rascunho e Quadro Confirmado"
                >
                  {statusGrade === 'confirmado' ? 'Quadro Confirmado' : 'Em Rascunho'}
                </button>
                {conflicts.size > 0 && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-semibold whitespace-nowrap"
                    style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger)' }}
                  >
                    <AlertTriangle className="w-3 h-3" />
                    {conflicts.size} choque(s)
                  </span>
                )}
              </div>
              <p className="text-[11px] m-0 mt-0.5 truncate" style={{ color: 'var(--ink-3)' }}>
                {currentMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <button
                type="button"
                aria-expanded={showToolsMenu}
                aria-haspopup="menu"
                onClick={() => setShowToolsMenu(v => !v)}
                className="btn btn-sm"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Ferramentas</span>
              </button>
              {showToolsMenu && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-60 rounded-xl border p-1.5 shadow-lg z-30 space-y-1 text-xs popover-enter"
                  style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-2)' }}
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowToolsMenu(false);
                      onConstruirPeloFormulario();
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-lg flex items-center gap-2 hover:bg-[var(--paper-2)] cursor-pointer"
                    style={{ color: 'var(--brand-text)' }}
                  >
                    <CopyCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>Construir pelo Formulário</span>
                  </button>
                  {prevSemestre && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowToolsMenu(false);
                        setShowGapModal(true);
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg flex items-center gap-2 hover:bg-[var(--paper-2)] cursor-pointer"
                      style={{ color: 'var(--ink-1)' }}
                    >
                      <GitCompare className="w-3.5 h-3.5 shrink-0" />
                      <span>Agregar Lacunas ({prevSemestre})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowToolsMenu(false);
                      handleExportGradeCsv();
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-lg flex items-center gap-2 hover:bg-[var(--paper-2)] cursor-pointer"
                    style={{ color: 'var(--ink-1)' }}
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>Exportar CSV ({semestre})</span>
                  </button>
                  {activeDriveLink && (
                    <a
                      role="menuitem"
                      href={activeDriveLink.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setShowToolsMenu(false)}
                      className="w-full text-left px-2.5 py-2 rounded-lg flex items-center gap-2 hover:bg-[var(--paper-2)]"
                      style={{ color: 'var(--brand-text)' }}
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{activeDriveLink.titulo}</span>
                    </a>
                  )}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                const modeMap: Record<PlanejamentoSubTab, PrintRequest> = {
                  grade: { mode: 'grade_turmas', gradeLayout: 'matriz_completa', sortCol, sortDir, filterDocente, filterTurno, searchQuery },
                  docentes: { mode: 'grade_docente', somenteComTurmas, sortCol, sortDir, filterDocente, filterTurno, searchQuery },
                  ensalamento: {
                    mode: 'grade_salas',
                    ensalamentoLayout: ensalamentoView === 'legado' ? 'legado_completo' : 'cards',
                    sortCol,
                    sortDir,
                    filterDocente,
                    filterTurno,
                    searchQuery
                  },
                  lista: { mode: 'grade_turmas', gradeLayout: 'lista', sortCol, sortDir, filterDocente, filterTurno, searchQuery },
                  afastamentos: { mode: 'afastamentos', sortCol, sortDir, filterDocente, filterTurno, searchQuery },
                  fila: { mode: 'fila_optativas', sortCol, sortDir, filterDocente, filterTurno, searchQuery },
                  cadastros: { mode: 'dossie_unificado', sortCol, sortDir, filterDocente, filterTurno, searchQuery },
                  projecao: { mode: 'projecao_coordenacao', sortCol, sortDir, filterDocente, filterTurno, searchQuery },
                  pendencias: { mode: 'dossie_unificado', sortCol, sortDir, filterDocente, filterTurno, searchQuery }
                };
                onQuickPrint(modeMap[subTab]);
              }}
              className="btn btn-gold btn-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir Aba
            </button>
            <button
              type="button"
              onClick={() => openNewModal()}
              className="btn btn-primary btn-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              Nova Alocação
            </button>
          </div>
        </div>
      </div>

      {/* GRADE UNIFICADA */}
      {subTab === 'grade' && (
        <div
          className="rounded-2xl border overflow-hidden shadow-xs"
          style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
        >
          <div
            className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-3"
            style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--line-1)' }}
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTurnoGrade('V')}
                className="px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{
                  backgroundColor: effectiveTurno === 'V' ? 'var(--brand-soft)' : 'var(--paper-1)',
                  borderColor: effectiveTurno === 'V' ? 'var(--brand)' : 'var(--line-1)',
                  color: effectiveTurno === 'V' ? 'var(--brand-text)' : 'var(--ink-2)'
                }}
              >
                Vespertino (14h–18h)
              </button>
              <button
                type="button"
                onClick={() => setTurnoGrade('N')}
                className="px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{
                  backgroundColor: effectiveTurno === 'N' ? 'var(--brand-soft)' : 'var(--paper-1)',
                  borderColor: effectiveTurno === 'N' ? 'var(--brand)' : 'var(--line-1)',
                  color: effectiveTurno === 'N' ? 'var(--brand-text)' : 'var(--ink-2)'
                }}
              >
                Noturno (18h–22h)
              </button>
              <button
                type="button"
                onClick={() => setOnlyConflicts(v => !v)}
                className="px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{
                  backgroundColor: onlyConflicts ? 'var(--danger-bg)' : 'var(--paper-1)',
                  borderColor: onlyConflicts ? 'var(--danger)' : 'var(--line-1)',
                  color: onlyConflicts ? 'var(--danger)' : 'var(--ink-2)'
                }}
              >
                Apenas choques ({conflicts.size})
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onQuickPrint({
                    mode: 'grade_turmas',
                    gradeLayout: 'matriz_completa',
                    sortCol,
                    sortDir,
                    filterDocente,
                    filterTurno,
                    searchQuery
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer"
                style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-2)', color: 'var(--brand-text)' }}
              >
                <Printer className="w-3 h-3" />
                Imprimir Matriz Completa (V+N)
              </button>
              <span className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                Origem ativa: <strong>{state.origemGrades[semestre] || 'Formulário Externo'}</strong> · Clique em um cartão para editar.
              </span>
            </div>
          </div>

          <div className="p-3">
            {salasGrid.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-xs m-0" style={{ color: 'var(--ink-3)' }}>
                  Nenhuma alocação encontrada para o turno e filtros selecionados.
                </p>
                {(onlyConflicts || filterDocente || filterTurno || searchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setOnlyConflicts(false);
                      onClearFilters?.();
                    }}
                    className="btn btn-sm"
                  >
                    Limpar filtros e mostrar todas as salas
                  </button>
                )}
              </div>
            ) : (
              <div className="grid-scroll">
                <table className="w-full border-collapse text-xs min-w-[780px]">
                  <thead>
                    <tr>
                      <th
                        className="p-2.5 text-left border w-28"
                        style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1', borderColor: 'var(--line-1)' }}
                      >
                        Sala / Cap.
                      </th>
                      {DIAS_LABEL.map(d => (
                        <th
                          key={d.dia}
                          className="p-2.5 text-left border"
                          style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1', borderColor: 'var(--line-1)' }}
                        >
                          {d.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {salasGrid.map(sala => {
                      const salaMeta = getSalaInfo(sala, state.salas);
                      const roomCards = gradeTurno.filter(x => chaveNormalizada(x.sala) === chaveNormalizada(sala));
                      const roomCapItems = roomCards
                        .map(c => ({ card: c, eval: avaliarCapacidadeAlocacao(c, state.salas) }))
                        .filter(item => item.eval.temAtencao);
                      const hasRoomAttention =
                        roomCapItems.length > 0 ||
                        (roomCards.length > 0 &&
                          Boolean(
                            salaMeta?.semArCondicionado ||
                              salaMeta?.arCondicionado === false ||
                              salaMeta?.contingencialPos ||
                              salaMeta?.datashow === 'N' ||
                              salaMeta?.caixaSom === false
                          ));
                      const popKey = `grade-${sala}`;
                      const isPopOpen = openRoomAlertKey === popKey;
                      return (
                        <tr key={sala}>
                          <td
                            className="p-2 align-top border tabular-nums relative"
                            style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--line-1)' }}
                          >
                            <div className="font-bold" style={{ color: 'var(--ink-0)' }}>
                              {sala}
                            </div>
                            {salaMeta?.capacidade ? (
                              <div className="text-[10.5px] mt-0.5" style={{ color: 'var(--ink-3)' }}>
                                {salaMeta.capacidade} lug.{salaMeta.semArCondicionado ? ' · Sem AC' : ''}
                              </div>
                            ) : null}
                            {hasRoomAttention && (
                              <div className="mt-1.5">
                                <button
                                  type="button"
                                  onClick={() => setOpenRoomAlertKey(isPopOpen ? null : popKey)}
                                  className="px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer"
                                  style={{
                                    backgroundColor: '#EFF6FF',
                                    borderColor: '#93C5FD',
                                    color: '#1D4ED8'
                                  }}
                                  title="Ver lembretes não-bloqueantes de temperatura, capacidade e infraestrutura"
                                >
                                  Atenção
                                </button>
                              </div>
                            )}
                            {isPopOpen && (
                              <div
                                className="absolute left-1 top-full mt-1 z-30 w-80 rounded-xl border p-3 shadow-xl text-[11px] space-y-2 popover-enter"
                                style={{ backgroundColor: 'var(--paper-1)', borderColor: '#93C5FD', color: 'var(--ink-1)' }}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <strong style={{ color: '#1D4ED8' }}>
                                    Lembrete Sala {sala} (Não-bloqueante)
                                  </strong>
                                  <button
                                    type="button"
                                    onClick={() => setOpenRoomAlertKey(null)}
                                    className="p-0.5 rounded border cursor-pointer"
                                    style={{ borderColor: 'var(--line-1)' }}
                                    aria-label="Fechar atenção"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                                {salaMeta && (
                                  <div className="text-[10.5px] space-y-0.5" style={{ color: 'var(--ink-2)' }}>
                                    {(salaMeta.semArCondicionado || salaMeta.arCondicionado === false) && (
                                      <div>• Temperatura: Sem ar-condicionado (somente ventiladores).</div>
                                    )}
                                    {(salaMeta.datashow === 'N' || salaMeta.datashow === 'SIM, S/HDMI' || salaMeta.caixaSom === false) && (
                                      <div>
                                        • Audiovisual: Datashow {salaMeta.datashow || 'N'} · Som {salaMeta.caixaSom ? 'S' : 'N'}.
                                      </div>
                                    )}
                                    {salaMeta.contingencialPos && (
                                      <div>• Uso Pós: Sala disponibilizada em caráter contingencial.</div>
                                    )}
                                  </div>
                                )}
                                {roomCapItems.map(({ card, eval: ev }) => {
                                  const acoes = sugerirAcoesSalaAlocacao(card, grade, state.salas).slice(0, 3);
                                  return (
                                    <div
                                      key={card.id}
                                      className="border-t pt-1.5 space-y-1"
                                      style={{ borderColor: 'var(--line-1)' }}
                                    >
                                      <div className="font-semibold">
                                        {toCodCompleto(card.cod)} {card.turma} ({card.hor})
                                      </div>
                                      <div style={{ color: ev.status === 'critica' ? 'var(--danger)' : 'var(--ink-2)' }}>
                                        {ev.mensagem}
                                      </div>
                                      {acoes.length > 0 && (
                                        <div className="flex flex-wrap gap-1 pt-0.5">
                                          {acoes.map((ac, idx) => (
                                            <button
                                              key={idx}
                                              type="button"
                                              onClick={() => {
                                                if (ac.tipo === 'trocar_sala' && ac.salaDestino) {
                                                  onSaveAlocacao({ ...card, sala: ac.salaDestino });
                                                  setOpenRoomAlertKey(null);
                                                } else if (ac.tipo === 'permutar_turma' && ac.alocacaoParceiraId) {
                                                  const partner = grade.find(x => x.id === ac.alocacaoParceiraId);
                                                  if (partner) {
                                                    onSaveAlocacao({ ...card, sala: partner.sala });
                                                    onSaveAlocacao({ ...partner, sala: card.sala });
                                                    onToast(`Permuta aplicada: ${toCodCompleto(card.cod)} ↔ ${toCodCompleto(partner.cod)}`, 'ok');
                                                    setOpenRoomAlertKey(null);
                                                  }
                                                } else {
                                                  setEditing(card);
                                                  setOpenRoomAlertKey(null);
                                                }
                                              }}
                                              className="px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer"
                                              style={{
                                                backgroundColor: '#EFF6FF',
                                                borderColor: '#93C5FD',
                                                color: '#1D4ED8'
                                              }}
                                              title={ac.detalhe}
                                            >
                                              {ac.titulo}
                                            </button>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                          {DIAS_LABEL.map(d => {
                            const cards = gradeTurno.filter(x => x.sala === sala && x.dia === d.dia);
                            return (
                              <td
                                key={d.dia}
                                className="p-1.5 align-top border min-w-[140px]"
                                style={{ borderColor: 'var(--line-1)' }}
                              >
                                <div className="space-y-1.5">
                                  {cards.map(c => {
                                    const hasConf = conflicts.has(c.id);
                                    const afastado = isProfAfastado(c.prof);
                                    const dem = demanda.porCodigo[toCodCurto(c.cod)];
                                    const capCheck = avaliarCapacidadeAlocacao(c, state.salas);
                                    const isCritCap = capCheck.status === 'critica';
                                    const isTolCap = capCheck.status === 'tolerancia';
                                    const isWarnInfra = capCheck.status === 'alerta_infra';
                                    const metaParts: string[] = [];
                                    if (afastado) metaParts.push('Afastamento');
                                    if (isCritCap) metaParts.push(`Excede >+${TOLERANCIA_CADEIRAS_LUGARES}`);
                                    else if (isTolCap && capCheck.excesso) metaParts.push(`Tol. +${capCheck.excesso} lug.`);
                                    else if (isWarnInfra) metaParts.push('Infra/AC');
                                    if (dem && dem.interessados.length > 0) metaParts.push(`${dem.interessados.length} no Mapa`);
                                    if (c.origem === 'lacuna_anterior') metaParts.push(`Lacuna ${semBase}`);

                                    return (
                                      <button
                                        key={c.id}
                                        type="button"
                                        onClick={() => setEditing(c)}
                                        className="w-full text-left p-2 rounded-lg border cursor-pointer grade-card-btn"
                                        style={{
                                          backgroundColor:
                                            hasConf || isCritCap
                                              ? 'var(--danger-bg)'
                                              : afastado || c.per === 'EV' || isTolCap || isWarnInfra
                                              ? 'var(--gold-soft)'
                                              : 'var(--paper-0)',
                                          borderColor:
                                            hasConf || isCritCap
                                              ? 'var(--danger)'
                                              : c.per === 'EV' || afastado || isTolCap || isWarnInfra
                                              ? 'var(--gold)'
                                              : 'var(--line-1)'
                                        }}
                                      >
                                        <div className="flex items-center justify-between gap-1">
                                          <span className="font-bold tabular-nums" style={{ color: 'var(--ink-0)' }}>
                                            {toCodCompleto(c.cod)} {c.turma}
                                          </span>
                                          <span
                                            className="text-[10px] font-semibold px-1.5 py-0.5 rounded tabular-nums"
                                            style={{ backgroundColor: 'var(--paper-2)', color: 'var(--ink-2)' }}
                                          >
                                            {c.per} · {c.hor}
                                          </span>
                                        </div>
                                        {(() => {
                                          const discNome = getNomeDisciplinaGrade(c, state.catalogoDisciplinas);
                                          return (
                                            <>
                                              {discNome && c.per !== 'EV' && (
                                                <div
                                                  className="text-[10.5px] font-medium mt-0.5 line-clamp-2 leading-snug"
                                                  style={{ color: 'var(--ink-1)' }}
                                                  title={discNome}
                                                >
                                                  {discNome}
                                                </div>
                                              )}
                                              <div className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--ink-2)' }}>
                                                {c.prof || c.x || 'A definir'}
                                                {c.vagasEstimadas ? ` · ${c.vagasEstimadas} vag.` : ''}
                                              </div>
                                            </>
                                          );
                                        })()}
                                        {metaParts.length > 0 && (
                                          <div
                                            className="mt-1 text-[10px] font-medium leading-tight"
                                            style={{
                                              color:
                                                hasConf || isCritCap
                                                  ? 'var(--danger)'
                                                  : afastado || isWarnInfra
                                                  ? 'var(--gold-2)'
                                                  : 'var(--brand-text)'
                                            }}
                                          >
                                            {metaParts.join(' · ')}
                                          </div>
                                        )}
                                      </button>
                                    );
                                  })}
                                  {cards.length === 0 && (
                                    <button
                                      type="button"
                                      onClick={() => openNewModal({ sala, dia: d.dia })}
                                      aria-label={`Adicionar alocação na sala ${sala} em ${d.label}`}
                                      className="w-full py-2 text-[10px] rounded border border-dashed opacity-45 hover:opacity-100 cursor-pointer transition-opacity"
                                      style={{ borderColor: 'var(--line-2)', color: 'var(--ink-3)' }}
                                    >
                                      + Alocar
                                    </button>
                                  )}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* DOCENTES & CH */}
      {subTab === 'docentes' && (
        <div
          className="rounded-2xl border p-4 shadow-xs space-y-3"
          style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold m-0">
                Carga Horária Docente × Regras de Cargo ({semestre})
              </h3>
              <p className="text-xs m-0" style={{ color: 'var(--ink-3)' }}>
                Ordenado alfabeticamente (clique na 1ª linha para reordenar). Teto: Direção/Chefia 4h · Coordenações 8h · Padrão {state.padraoCH}h.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={somenteComTurmas}
                  onChange={e => setSomenteComTurmas(e.target.checked)}
                />
                Somente docentes com turmas
              </label>
              <button
                type="button"
                onClick={() =>
                  onQuickPrint({
                    mode: 'grade_docente',
                    somenteComTurmas,
                    sortCol,
                    sortDir,
                    filterDocente,
                    filterTurno,
                    searchQuery
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--line-2)' }}
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir Agenda &amp; CH
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                  <SortableTh label="Docente" colKey="docente" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="Cargo Sincronizado" colKey="cargo" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="CH Alocada / Teto" colKey="horas" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="Turmas" colKey="turmas" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <th className="py-2 px-3 text-right">Ficha</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
                {sliceProgressive(cargasDocentesSorted, chunkLimit).visible.map(c => {
                  const pct = Math.min(100, Math.round((c.horas / Math.max(1, c.limiteCH)) * 100));
                  return (
                    <tr key={c.docente.id}>
                      <td className="py-2 px-3 font-medium">
                        {c.docente.apelido}{' '}
                        <span className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                          ({c.docente.nome})
                        </span>
                      </td>
                      <td className="py-2 px-3">{c.docente.cargo || '—'}</td>
                      <td className="py-2 px-3 w-48">
                        <div className="flex items-center gap-2 tabular-nums">
                          <span
                            className="font-bold w-14"
                            style={{ color: c.overLimit ? 'var(--danger)' : 'var(--brand-text)' }}
                          >
                            {c.horas}h / {c.limiteCH}h
                          </span>
                          <div
                            className="flex-1 h-2 rounded-full overflow-hidden"
                            style={{ backgroundColor: 'var(--paper-3)' }}
                          >
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: c.overLimit ? 'var(--danger)' : 'var(--brand)'
                              }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-2 px-3">
                        {c.turmas.length > 0 ? (
                          <div className="space-y-0.5">
                            {c.turmas.map(t => {
                              const discNome = getNomeDisciplinaGrade(t, state.catalogoDisciplinas);
                              return (
                                <div key={t.id} className="text-[11px] leading-snug">
                                  <span className="font-mono font-semibold">{toCodCompleto(t.cod)} {t.turma}</span>
                                  {discNome ? ` — ${discNome}` : ''}{' '}
                                  <span style={{ color: 'var(--ink-3)' }}>({t.hor})</span>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <span style={{ color: 'var(--ink-3)' }}>Sem turmas</span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onQuickPrint({
                              mode: 'resumo_docente',
                              docenteNome: c.docente.nome
                            })
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] cursor-pointer"
                          style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                        >
                          <Printer className="w-3 h-3" />
                          Dossiê
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {cargasDocentesSorted.length > chunkLimit && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => setChunkLimit(l => l + 25)}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--line-2)' }}
              >
                Carregar mais docentes
              </button>
            </div>
          )}
        </div>
      )}

      {/* ENSALAMENTO */}
      {subTab === 'ensalamento' && (() => {
        const salasFiltered = sortRecords(
          state.salas.filter(s => {
            if (searchQuery) {
              const nq = chaveNormalizada(searchQuery);
              const matchesRoom = chaveNormalizada(
                `${s.nome} ${s.bloco} ${s.infraestrutura || ''}`
              ).includes(nq);
              const matchesAloc = grade.some(
                g =>
                  chaveNormalizada(g.sala) === chaveNormalizada(s.nome) &&
                  chaveNormalizada(`${g.cod} ${toCodCompleto(g.cod)} ${g.prof} ${g.turma}`).includes(nq)
              );
              if (!matchesRoom && !matchesAloc) return false;
            }
            const cap = s.capacidade || 0;
            if (capFilter === 'pequena') return cap > 0 && cap <= 20;
            if (capFilter === 'media') return cap >= 30 && cap <= 45;
            if (capFilter === 'grande') return cap >= 49;
            if (capFilter === 'sem_ac') return Boolean(s.semArCondicionado);
            return true;
          }),
          s => (sortCol === 'capacidade' ? s.capacidade || 0 : s.nome),
          sortDir
        );
        const capTotalSalas = state.salas.reduce((acc, s) => acc + (s.capacidade || 0), 0);
        const semAcCount = state.salas.filter(s => s.semArCondicionado).length;
        const salasOverflow = grade.filter(g => avaliarCapacidadeAlocacao(g, state.salas).status === 'critica').length;

        return (
          <div
            className="rounded-2xl border p-4 shadow-xs space-y-3"
            style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold m-0">
                  Ensalamento, Capacidades &amp; Infraestrutura ({semestre})
                </h3>
                <div
                  className="inline-flex rounded-lg border overflow-hidden text-[11px]"
                  style={{ borderColor: 'var(--line-2)' }}
                >
                  <button
                    type="button"
                    onClick={() => setEnsalamentoView('legado')}
                    className="px-2.5 py-1 font-semibold cursor-pointer"
                    style={{
                      backgroundColor: ensalamentoView === 'legado' ? 'var(--brand)' : 'var(--paper-0)',
                      color: ensalamentoView === 'legado' ? '#F3F8F1' : 'var(--ink-2)'
                    }}
                  >
                    Tabela Ocupação
                  </button>
                  <button
                    type="button"
                    onClick={() => setEnsalamentoView('cards')}
                    className="px-2.5 py-1 font-semibold cursor-pointer"
                    style={{
                      backgroundColor: ensalamentoView === 'cards' ? 'var(--brand)' : 'var(--paper-0)',
                      color: ensalamentoView === 'cards' ? '#F3F8F1' : 'var(--ink-2)'
                    }}
                  >
                    Cartões por Sala
                  </button>
                </div>

                <select
                  aria-label="Filtrar salas por capacidade ou infraestrutura"
                  value={capFilter}
                  onChange={e => setCapFilter(e.target.value as typeof capFilter)}
                  className="ssn-input px-2.5 py-1 text-xs font-medium cursor-pointer"
                >
                  <option value="todas">Todas as salas ({state.salas.length})</option>
                  <option value="pequena">Pequenas (15–20 lug.)</option>
                  <option value="media">Médias (30–45 lug.)</option>
                  <option value="grande">Grandes (49–80 lug.)</option>
                  <option value="sem_ac">Sem ar-condicionado ({semAcCount})</option>
                </select>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => onQuickPrint({ mode: 'grade_eventos' })}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer"
                  style={{ backgroundColor: 'var(--gold-soft)', borderColor: 'var(--gold)', color: 'var(--gold-2)' }}
                >
                  <Printer className="w-3.5 h-3.5" />
                  Eventos EV
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onQuickPrint({
                      mode: 'grade_salas',
                      ensalamentoLayout: 'legado_turno',
                      filterTurno: 'Vespertino'
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-2)' }}
                >
                  <Printer className="w-3.5 h-3.5" />
                  Vespertino
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onQuickPrint({
                      mode: 'grade_salas',
                      ensalamentoLayout: 'legado_turno',
                      filterTurno: 'Noturno'
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-2)' }}
                >
                  <Printer className="w-3.5 h-3.5" />
                  Noturno
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onQuickPrint({
                      mode: 'grade_salas',
                      ensalamentoLayout: 'legado_completo'
                    })
                  }
                  className="btn btn-gold btn-sm"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Imprimir Completo
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}>
                <div className="text-[10.5px] font-semibold" style={{ color: 'var(--ink-3)' }}>Salas Mapeadas</div>
                <strong className="text-base tabular-nums">{state.salas.length} espaços</strong>
              </div>
              <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}>
                <div className="text-[10.5px] font-semibold" style={{ color: 'var(--ink-3)' }}>Capacidade Total</div>
                <strong className="text-base tabular-nums" style={{ color: 'var(--brand-text)' }}>{capTotalSalas} lugares</strong>
              </div>
              <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}>
                <div className="text-[10.5px] font-semibold" style={{ color: 'var(--ink-3)' }}>Climatização</div>
                <strong className="text-base tabular-nums" style={{ color: semAcCount > 0 ? 'var(--gold-2)' : 'var(--brand-text)' }}>
                  {state.salas.length - semAcCount} c/ AC · {semAcCount} sem AC
                </strong>
              </div>
              <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}>
                <div className="text-[10.5px] font-semibold" style={{ color: 'var(--ink-3)' }}>Alertas de Lotação</div>
                <strong className="text-base tabular-nums" style={{ color: salasOverflow > 0 ? 'var(--danger)' : 'var(--brand-text)' }}>
                  {salasOverflow} excesso(s)
                </strong>
              </div>
            </div>

            {ensalamentoView === 'legado' ? (
              <div className="grid-scroll">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                      <SortableTh label="SALA / LOCAL" colKey="sala" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                      <SortableTh label="CAP. ESTIMADA" colKey="capacidade" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                      <th className="py-2 px-3 text-left">INFRAESTRUTURA</th>
                      <th className="py-2 px-3 text-left w-32">OCUPAÇÃO</th>
                      <th className="py-2 px-3 text-left">DISCIPLINAS NA SALA (CLIQUE PARA EDITAR)</th>
                      <th className="py-2 px-3 text-right">Porta</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
                    {salasFiltered.map(s => {
                      const alocs = sortRecords(
                        grade.filter(g => chaveNormalizada(g.sala) === chaveNormalizada(s.nome)),
                        a => `${a.dia}-${a.hor}`,
                        'asc'
                      );
                      const pct = Math.min(100, Math.round((alocs.length / 10) * 100));
                      const ensPopKey = `ens-${s.nome}`;
                      const isEnsPopOpen = openRoomAlertKey === ensPopKey;
                      const ensAlocAlerts = alocs
                        .map(a => ({ aloc: a, eval: avaliarCapacidadeAlocacao(a, state.salas) }))
                        .filter(x => x.eval.temAtencao);
                      const hasEnsAttention =
                        ensAlocAlerts.length > 0 ||
                        (alocs.length > 0 &&
                          Boolean(
                            s.semArCondicionado ||
                              s.arCondicionado === false ||
                              s.contingencialPos ||
                              s.datashow === 'N' ||
                              s.caixaSom === false
                          ));
                      return (
                        <tr key={s.nome}>
                          <td
                            className="py-2.5 px-3 font-bold tabular-nums align-top border-r"
                            style={{ backgroundColor: 'var(--gold-soft)', borderColor: 'var(--line-1)', color: 'var(--gold-2)' }}
                          >
                            <div>Sala {s.nome}</div>
                            <div className="text-[10px] font-normal mt-0.5" style={{ color: 'var(--ink-2)' }}>
                              {s.bloco}{s.contingencialPos ? ' · Pós Contingencial' : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 align-top tabular-nums whitespace-nowrap relative">
                            <div>
                              <strong className="text-sm" style={{ color: 'var(--ink-0)' }}>
                                {s.capacidade ?? '—'}
                              </strong>{' '}
                              <span style={{ color: 'var(--ink-3)' }}>lug.</span>
                            </div>
                            {hasEnsAttention && (
                              <div className="mt-1">
                                <button
                                  type="button"
                                  onClick={() => setOpenRoomAlertKey(isEnsPopOpen ? null : ensPopKey)}
                                  className="px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer"
                                  style={{
                                    backgroundColor: '#EFF6FF',
                                    borderColor: '#93C5FD',
                                    color: '#1D4ED8'
                                  }}
                                >
                                  Atenção
                                </button>
                              </div>
                            )}
                            {isEnsPopOpen && (
                              <div
                                className="absolute left-2 top-full mt-1 z-30 w-80 rounded-xl border p-3 shadow-xl text-[11px] whitespace-normal space-y-2"
                                style={{ backgroundColor: 'var(--paper-1)', borderColor: '#93C5FD', color: 'var(--ink-1)' }}
                              >
                                <div className="flex items-center justify-between">
                                  <strong style={{ color: '#1D4ED8' }}>Atenção Sala {s.nome}</strong>
                                  <button
                                    type="button"
                                    onClick={() => setOpenRoomAlertKey(null)}
                                    className="p-0.5 rounded border cursor-pointer"
                                    style={{ borderColor: 'var(--line-1)' }}
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                                <div className="text-[10.5px] space-y-0.5" style={{ color: 'var(--ink-2)' }}>
                                  {(s.semArCondicionado || s.arCondicionado === false) && (
                                    <div>• Sem ar-condicionado (somente ventiladores).</div>
                                  )}
                                  <div>
                                    • AV: Datashow {s.datashow || 'N'} · Som {s.caixaSom ? 'S' : 'N'}.
                                  </div>
                                  {s.contingencialPos && (
                                    <div>• Disponível na Pós em caráter contingencial.</div>
                                  )}
                                </div>
                                {ensAlocAlerts.map(({ aloc, eval: ev }) => {
                                  const acoes = sugerirAcoesSalaAlocacao(aloc, grade, state.salas).slice(0, 2);
                                  return (
                                    <div key={aloc.id} className="border-t pt-1.5 space-y-1" style={{ borderColor: 'var(--line-1)' }}>
                                      <div className="font-semibold">
                                        {toCodCompleto(aloc.cod)} {aloc.turma} ({aloc.hor})
                                      </div>
                                      <div style={{ color: ev.status === 'critica' ? 'var(--danger)' : 'var(--ink-2)' }}>
                                        {ev.mensagem}
                                      </div>
                                      {acoes.length > 0 && (
                                        <div className="flex flex-wrap gap-1">
                                          {acoes.map((ac, i) => (
                                            <button
                                              key={i}
                                              type="button"
                                              onClick={() => {
                                                if (ac.tipo === 'trocar_sala' && ac.salaDestino) {
                                                  onSaveAlocacao({ ...aloc, sala: ac.salaDestino });
                                                  setOpenRoomAlertKey(null);
                                                } else if (ac.tipo === 'permutar_turma' && ac.alocacaoParceiraId) {
                                                  const partner = grade.find(x => x.id === ac.alocacaoParceiraId);
                                                  if (partner) {
                                                    onSaveAlocacao({ ...aloc, sala: partner.sala });
                                                    onSaveAlocacao({ ...partner, sala: aloc.sala });
                                                    onToast(`Permuta aplicada: ${toCodCompleto(aloc.cod)} ↔ ${toCodCompleto(partner.cod)}`, 'ok');
                                                    setOpenRoomAlertKey(null);
                                                  }
                                                }
                                              }}
                                              className="px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer"
                                              style={{ backgroundColor: '#EFF6FF', borderColor: '#93C5FD', color: '#1D4ED8' }}
                                            >
                                              {ac.titulo}
                                            </button>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 align-top text-[11px]" style={{ color: 'var(--ink-2)' }}>
                            <div>
                              AC: <strong>{s.semArCondicionado || s.arCondicionado === false ? 'Não' : 'Sim'}</strong> · Vent.:{' '}
                              <strong>{s.ventiladores === false ? 'N' : 'S'}</strong>
                            </div>
                            <div>
                              Datashow: <strong>{s.datashow || 'N'}</strong> · Som: <strong>{s.caixaSom ? 'S' : 'N'}</strong>
                            </div>
                            {s.infraestrutura && <div className="text-[10px] mt-0.5">{s.infraestrutura}</div>}
                          </td>
                          <td className="py-2.5 px-3 align-top">
                            <div className="text-[11px] font-semibold tabular-nums mb-1">
                              {alocs.length} de 10 turnos
                            </div>
                            <div className="w-full h-1.5 rounded overflow-hidden" style={{ backgroundColor: 'var(--paper-3)' }}>
                              <div
                                className="h-full"
                                style={{ width: `${pct}%`, backgroundColor: 'var(--brand)' }}
                              />
                            </div>
                          </td>
                          <td className="py-2.5 px-3 align-top">
                            {alocs.length === 0 ? (
                              <span className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                                Disponível em todos os turnos
                              </span>
                            ) : (
                              <ul className="m-0 pl-0 list-none space-y-1 text-[11px]">
                                {alocs.map(a => {
                                  const diaLabel = DIAS_LABEL.find(d => d.dia === a.dia)?.label || `${a.dia}ª`;
                                  const discName = state.catalogoDisciplinas.find(
                                    c => toCodCurto(c.codigo) === toCodCurto(a.cod)
                                  )?.nome;
                                  const capEv = avaliarCapacidadeAlocacao(a, state.salas);
                                  return (
                                    <li key={a.id}>
                                      <button
                                        type="button"
                                        onClick={() => setEditing(a)}
                                        className="text-left hover:underline cursor-pointer"
                                        style={{
                                          color:
                                            capEv.status === 'critica'
                                              ? 'var(--danger)'
                                              : capEv.status === 'tolerancia'
                                              ? 'var(--gold-2)'
                                              : 'var(--ink-1)'
                                        }}
                                      >
                                        <span className="font-semibold">{diaLabel} {a.hor}</span> ·{' '}
                                        <span className="font-mono font-bold">{toCodCompleto(a.cod)}</span>{' '}
                                        {discName ? `${discName} ` : ''}
                                        <span className="px-1 rounded text-[10px]" style={{ backgroundColor: 'var(--paper-2)' }}>
                                          {a.per}
                                        </span>{' '}
                                        · {a.prof || a.x || 'EV'}
                                        {a.turma ? ` · ${a.turma}` : ''}
                                        {a.vagasEstimadas ? ` (${a.vagasEstimadas}/${capEv.moduloCapacidade || s.capacidade || '?'})` : ''}
                                      </button>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </td>
                          <td className="py-2.5 px-3 align-top text-right">
                            <button
                              type="button"
                              onClick={() =>
                                onQuickPrint({
                                  mode: 'grade_salas',
                                  salaFiltro: s.nome,
                                  ensalamentoLayout: 'legado_completo'
                                })
                              }
                              title={`Imprimir folha de porta da Sala ${s.nome}`}
                              className="p-1.5 rounded border cursor-pointer"
                              style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {salasFiltered.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 px-4 text-center text-xs" style={{ color: 'var(--ink-3)' }}>
                          <p className="m-0 mb-2.5">Nenhuma sala encontrada para os filtros aplicados.</p>
                          <button
                            type="button"
                            onClick={() => {
                              onClearFilters?.();
                              setCapFilter('todas');
                            }}
                            className="btn btn-sm"
                          >
                            Limpar filtros e mostrar todas as salas
                          </button>
                        </td>
                      </tr>
                    )}
                    <tr className="total-row-gold">
                      <td colSpan={3} className="py-2 px-3">
                        Total das {salasFiltered.length} sala(s) exibida(s)
                      </td>
                      <td colSpan={3} className="py-2 px-3 text-right tabular-nums">
                        {salasFiltered.reduce((acc, s) => acc + (s.capacidade || 0), 0)} lugares estimados
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {salasFiltered.length === 0 && (
                  <div
                    className="col-span-full rounded-xl border p-6 text-center text-xs"
                    style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)', color: 'var(--ink-3)' }}
                  >
                    <p className="m-0 mb-2.5">Nenhuma sala encontrada para os filtros aplicados.</p>
                    <button
                      type="button"
                      onClick={() => {
                        onClearFilters?.();
                        setCapFilter('todas');
                      }}
                      className="btn btn-sm"
                    >
                      Limpar filtros e mostrar todas as salas
                    </button>
                  </div>
                )}
                {salasFiltered.map(s => {
                  const alocs = grade.filter(g => chaveNormalizada(g.sala) === chaveNormalizada(s.nome));
                  const ensCardAlerts = alocs
                    .map(a => ({ aloc: a, eval: avaliarCapacidadeAlocacao(a, state.salas) }))
                    .filter(x => x.eval.temAtencao);
                  const hasCardAtt =
                    ensCardAlerts.length > 0 ||
                    (alocs.length > 0 && Boolean(s.semArCondicionado || s.contingencialPos || s.datashow === 'N'));
                  const cardPopKey = `card-${s.nome}`;
                  return (
                    <div
                      key={s.nome}
                      className="rounded-xl border p-3.5 text-xs space-y-2 relative"
                      style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <strong className="text-sm">Sala {s.nome}</strong>
                          <div className="text-[11px] font-semibold tabular-nums" style={{ color: 'var(--brand-text)' }}>
                            {s.capacidade ? `${s.capacidade} lug.` : 'Cap. N/D'}
                          </div>
                          {hasCardAtt && (
                            <button
                              type="button"
                              onClick={() => setOpenRoomAlertKey(openRoomAlertKey === cardPopKey ? null : cardPopKey)}
                              className="mt-1 px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer"
                              style={{ backgroundColor: '#EFF6FF', borderColor: '#93C5FD', color: '#1D4ED8' }}
                            >
                              Atenção
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className="px-2 py-0.5 rounded text-[10.5px] font-semibold tabular-nums"
                            style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-text)' }}
                          >
                            {alocs.length} hor.
                          </span>
                          <button
                            type="button"
                            onClick={() => onQuickPrint({ mode: 'grade_salas', salaFiltro: s.nome, ensalamentoLayout: 'cards' })}
                            title={`Imprimir folha de porta da Sala ${s.nome}`}
                            className="p-1 rounded border cursor-pointer"
                            style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
                          >
                            <Printer className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      {openRoomAlertKey === cardPopKey && (
                        <div
                          className="rounded-lg border p-2 text-[10.5px] space-y-1"
                          style={{ backgroundColor: '#EFF6FF', borderColor: '#93C5FD', color: '#1D4ED8' }}
                        >
                          <div>
                            AC: {s.semArCondicionado ? 'Sem AC' : 'Sim'} · Datashow: {s.datashow || 'N'} · Som: {s.caixaSom ? 'S' : 'N'}
                            {s.contingencialPos ? ' · Contingencial Pós' : ''}
                          </div>
                          {ensCardAlerts.map(x => (
                            <div key={x.aloc.id}>
                              • {toCodCompleto(x.aloc.cod)}: {x.eval.mensagem}
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                        {s.bloco} · Datashow {s.datashow || 'N'} · Som {s.caixaSom ? 'S' : 'N'}
                        {s.semArCondicionado && (
                          <span className="ml-1.5 font-semibold" style={{ color: 'var(--gold-2)' }}>
                            · Sem AC
                          </span>
                        )}
                      </div>
                      <div className="space-y-1 max-h-36 overflow-y-auto">
                        {alocs.map(a => (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => setEditing(a)}
                            className="w-full text-left flex justify-between gap-2 border-t pt-1 hover:underline cursor-pointer"
                            style={{ borderColor: 'var(--line-1)' }}
                          >
                            <span>
                              {DIAS_LABEL.find(d => d.dia === a.dia)?.label} · {a.hor}
                            </span>
                            <span className="font-semibold truncate">{toCodCompleto(a.cod)} {a.turma}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* LISTA EDITAVEL */}
      {subTab === 'lista' && (
        <div
          className="rounded-2xl border p-4 shadow-xs space-y-3"
          style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: 'var(--ink-2)' }}>
            <span>
              Clique em qualquer linha da tabela para abrir a <strong>edição modal segura</strong> com verificação de conflitos, capacidade da sala e demanda do Mapa.
            </span>
          </div>
          <div className="grid-scroll">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                  <SortableTh label="Cód" colKey="cod" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="Turma" colKey="turma" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="Período" colKey="per" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="Sala / Cap." colKey="sala" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="Dia / Horário" colKey="dia" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="Docente(s)" colKey="prof" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="Origem" colKey="origem" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <th className="py-2 px-3 text-left">Validação</th>
                  <th className="py-2 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
                {sliceProgressive(gradeListaSorted, chunkLimit).visible.map(r => {
                  const hasConf = conflicts.has(r.id);
                  const capEval = avaliarCapacidadeAlocacao(r, state.salas);
                  const salaMeta = getSalaInfo(r.sala, state.salas);
                  return (
                    <tr
                      key={r.id}
                      onClick={() => setEditing(r)}
                      className="row-clickable"
                      style={{ backgroundColor: hasConf || capEval.status === 'critica' ? 'var(--danger-bg)' : undefined }}
                    >
                      <td className="py-2 px-3">
                        <div className="font-bold tabular-nums">{toCodCompleto(r.cod)}</div>
                        {getNomeDisciplinaGrade(r, state.catalogoDisciplinas) && (
                          <div className="text-[10.5px]" style={{ color: 'var(--ink-3)' }}>
                            {getNomeDisciplinaGrade(r, state.catalogoDisciplinas)}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-3 tabular-nums">{r.turma}</td>
                      <td className="py-2 px-3">{r.per}</td>
                      <td className="py-2 px-3 tabular-nums">
                        <div className="font-semibold">{r.sala}</div>
                        {salaMeta?.capacidade ? (
                          <div className="text-[10.5px]" style={{ color: 'var(--ink-3)' }}>
                            {r.vagasEstimadas ? `${r.vagasEstimadas}/` : ''}{salaMeta.capacidade} lug.
                          </div>
                        ) : null}
                      </td>
                      <td className="py-2 px-3 tabular-nums">
                        {DIAS_LABEL.find(d => d.dia === r.dia)?.label} · {r.hor}
                      </td>
                      <td className="py-2 px-3">{r.prof || r.x || '—'}</td>
                      <td className="py-2 px-3">
                        <span
                          className="text-[11px] font-medium"
                          style={{
                            color:
                              r.origem === 'formulario'
                                ? 'var(--brand-text)'
                                : r.origem === 'lacuna_anterior'
                                ? 'var(--gold-2)'
                                : 'var(--ink-2)'
                          }}
                        >
                          {r.origem === 'formulario'
                            ? 'Formulário'
                            : r.origem === 'lacuna_anterior'
                            ? `Lacuna ${semBase}`
                            : r.origem === 'fila_optativas'
                            ? 'Fila OP'
                            : 'Manual'}
                        </span>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        {hasConf ? (
                          <span className="text-[11px] font-bold" style={{ color: 'var(--danger)' }}>
                            Choque
                          </span>
                        ) : capEval.status === 'critica' ? (
                          <span className="text-[11px] font-bold" style={{ color: 'var(--danger)' }}>
                            Lotação &gt;+{TOLERANCIA_CADEIRAS_LUGARES} ({capEval.moduloCapacidade || capEval.capacidadeSala})
                          </span>
                        ) : capEval.status === 'tolerancia' ? (
                          <span className="text-[11px] font-semibold" style={{ color: 'var(--gold-2)' }}>
                            Tol. +{capEval.excesso} lug.
                          </span>
                        ) : capEval.status === 'alerta_infra' ? (
                          <span className="text-[11px] font-semibold" style={{ color: 'var(--gold-2)' }}>
                            Infra / Sem AC
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold" style={{ color: 'var(--brand-text)' }}>
                            OK
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            setEditing(r);
                          }}
                          className="text-xs font-semibold underline cursor-pointer"
                          style={{ color: 'var(--brand)' }}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            onDeleteAlocacao(r.id);
                          }}
                          className="text-xs font-semibold underline cursor-pointer"
                          style={{ color: 'var(--danger)' }}
                        >
                          Excluir
                        </button>
                      </td>
                    </tr>
                  );
                })}
                <tr className="total-row-gold">
                  <td colSpan={7} className="py-2 px-3">
                    Total de alocações filtradas ({semestre}) · Ordem: {sortCol} ({sortDir})
                  </td>
                  <td colSpan={2} className="py-2 px-3 text-right tabular-nums">
                    {gradeListaSorted.length} célula(s)
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          {gradeListaSorted.length > chunkLimit && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => setChunkLimit(c => c + 30)}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--line-2)' }}
              >
                Carregar mais alocações ({gradeListaSorted.length - chunkLimit} restantes)
              </button>
            </div>
          )}
        </div>
      )}

      {/* AFASTAMENTOS & LICENCAS */}
      {subTab === 'afastamentos' && (
        <div
          className="rounded-2xl border p-4 shadow-xs space-y-4"
          style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
        >
          <div className="flex flex-wrap items-end gap-2 p-3 rounded-xl border" style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}>
            <div>
              <label htmlFor="af-prof" className="block text-[11px] font-semibold mb-1">Professor/a</label>
              <select
                id="af-prof"
                value={afProf}
                onChange={e => setAfProf(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-lg border"
                style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
              >
                <option value="">Selecione...</option>
                {sortedDocentesModal.map(d => (
                  <option key={d.id} value={d.apelido}>{d.apelido}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="af-mod" className="block text-[11px] font-semibold mb-1">Modalidade</label>
              <select
                id="af-mod"
                value={afMod}
                onChange={e => setAfMod(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-lg border"
                style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
              >
                <option>Licença Capacitação</option>
                <option>Pós-Doutorado</option>
                <option>Licença Saúde</option>
                <option>Licença Prêmio</option>
              </select>
            </div>
            <div>
              <label htmlFor="af-ano" className="block text-[11px] font-semibold mb-1">Ano</label>
              <input
                id="af-ano"
                value={afAno}
                onChange={e => setAfAno(e.target.value)}
                className="w-18 px-2.5 py-1.5 text-xs rounded-lg border tabular-nums"
                style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
              />
            </div>
            <div>
              <label htmlFor="af-ini" className="block text-[11px] font-semibold mb-1">Início da Licença</label>
              <input
                id="af-ini"
                value={afInicio}
                onChange={e => setAfInicio(e.target.value)}
                placeholder="dd.mm.aaaa"
                className="w-28 px-2.5 py-1.5 text-xs rounded-lg border tabular-nums"
                style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
              />
            </div>
            <div>
              <label htmlFor="af-fim" className="block text-[11px] font-semibold mb-1">Fim da Licença</label>
              <input
                id="af-fim"
                value={afFim}
                onChange={e => setAfFim(e.target.value)}
                placeholder="dd.mm.aaaa"
                className="w-28 px-2.5 py-1.5 text-xs rounded-lg border tabular-nums"
                style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
              />
            </div>
            <div>
              <label htmlFor="af-plen" className="block text-[11px] font-semibold mb-1">Plenária</label>
              <input
                id="af-plen"
                value={afPlenaria}
                onChange={e => setAfPlenaria(e.target.value)}
                placeholder="dd.mm.aaaa"
                className="w-28 px-2.5 py-1.5 text-xs rounded-lg border tabular-nums"
                style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
              />
            </div>
            <button
              type="button"
              disabled={!afProf}
              onClick={() => {
                if (!afProf) return;
                onAddAfastamento({
                  id: `af-${Date.now()}`,
                  ano: afAno,
                  professor: afProf,
                  inicio: afInicio.trim(),
                  fim: afFim.trim(),
                  plenaria: afPlenaria.trim() || 'Registro Portal',
                  modalidade: afMod,
                  origem: 'Planilha Afastamentos'
                });
                setAfProf('');
                setAfInicio('');
                setAfFim('');
                setAfPlenaria('');
              }}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[#F3F8F1] cursor-pointer disabled:opacity-45"
              style={{ backgroundColor: 'var(--brand)' }}
            >
              + Registrar Afastamento
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                  <SortableTh label="ANO" colKey="ano" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="PROFESSOR/A" colKey="professor" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="INÍCIO DA LICENÇA" colKey="inicio" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="FIM DA LICENÇA" colKey="fim" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="PLENÁRIA" colKey="plenaria" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="MODALIDADE" colKey="modalidade" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label={`ATIVO EM ${semestre}`} colKey="ativo" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <th className="py-2 px-3 text-right">AÇÕES</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
                {afastamentosUnificados.map(a => {
                  const ativo = isAfastamentoAtivoNoSemestre(a, semestre);
                  return (
                    <tr key={a.id}>
                      <td className="py-2 px-3 tabular-nums font-semibold">{a.ano}</td>
                      <td className="py-2 px-3 font-medium">{a.professor}</td>
                      <td className="py-2 px-3 tabular-nums">{a.inicio || '—'}</td>
                      <td className="py-2 px-3 tabular-nums">{a.fim || '—'}</td>
                      <td className="py-2 px-3 tabular-nums">{a.plenaria || '—'}</td>
                      <td className="py-2 px-3">{a.modalidade}</td>
                      <td className="py-2 px-3">
                        <span
                          className="px-2 py-0.5 rounded text-[11px] font-semibold inline-block whitespace-nowrap"
                          style={{
                            backgroundColor: ativo ? 'var(--gold-soft)' : 'var(--brand-soft)',
                            color: ativo ? 'var(--gold-2)' : 'var(--brand-text)'
                          }}
                        >
                          {ativo ? 'Ativo' : 'Fora do período'}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right">
                        {!a.id.startsWith('af-mapa-') && (
                          <button
                            type="button"
                            onClick={() => setEditingAf(a)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] cursor-pointer"
                            style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                          >
                            <Pencil className="w-3 h-3" />
                            Editar
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* FILA DE OPTATIVAS & CRITÉRIOS */}
      {subTab === 'fila' && (
        <div className="space-y-4">
          <div
            className="rounded-2xl border p-4 shadow-xs space-y-3"
            style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 max-w-2xl">
                <div className="text-xs font-semibold" style={{ color: 'var(--brand-text)' }}>
                  Opção do Planejamento — Oferta de Optativas ({semestre})
                </div>
                <p className="text-xs m-0" style={{ color: 'var(--ink-2)' }}>
                  {state.criterioFila}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowOptListaEditor(v => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: showOptListaEditor ? 'var(--paper-2)' : 'var(--paper-0)',
                    borderColor: 'var(--line-2)',
                    color: 'var(--ink-1)'
                  }}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  {showOptListaEditor ? 'Fechar Lista Semestral' : 'Lista & Edição por Semestre'}
                </button>

                <button
                  type="button"
                  onClick={() => setShowCriteriosModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#F3F8F1] cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: 'var(--brand)' }}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Critérios ({state.criteriosFila.filter(c => c.ativo).length} ativos · Editar / Adicionar)
                </button>
              </div>
            </div>

            <div
              className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-3"
              style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
            >
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--brand-text)' }}>
                  Opção do planejamento — disciplinas no período
                </div>
                <div className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                  Simulação em cálculo oculto para definição de turmas optativas no semestre {semestre}.
                </div>
              </div>
              <div
                className="inline-flex flex-wrap rounded-lg border overflow-hidden text-xs"
                style={{ borderColor: 'var(--line-2)' }}
                role="group"
                aria-label="Opção do planejamento de disciplinas optativas no período"
              >
                {[5, 6, 7, 8, 9, 10, 11, 12].map(qtd => {
                  const active = hiddenOptLimit === qtd;
                  return (
                    <button
                      key={qtd}
                      type="button"
                      onClick={() => onChangeOptativasPlanejamento(qtd, semestre)}
                      aria-pressed={active}
                      className="px-2.5 py-1.5 font-semibold tabular-nums cursor-pointer border-r last:border-r-0"
                      style={{
                        borderColor: 'var(--line-2)',
                        backgroundColor: active ? 'var(--brand)' : 'var(--paper-1)',
                        color: active ? '#F3F8F1' : 'var(--ink-2)'
                      }}
                    >
                      {qtd}
                    </button>
                  );
                })}
              </div>
            </div>

            {showOptListaEditor && (
              <div
                className="rounded-xl border p-3 space-y-3 text-xs"
                style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-2)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong style={{ color: 'var(--brand-text)' }}>
                      Lista &amp; Edição de Turmas Optativas por Semestre
                    </strong>
                    <p className="text-[11px] m-0" style={{ color: 'var(--ink-3)' }}>
                      Ajuste quantas turmas optativas serão disponibilizadas em cada semestre (cálculo oculto aplicado automaticamente).
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={novoOptSem}
                      onChange={e => setNovoOptSem(e.target.value)}
                      placeholder="Ex.: 2027.2"
                      aria-label="Novo semestre para oferta de optativas"
                      className="w-24 px-2 py-1 rounded border text-xs"
                      style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-2)' }}
                    />
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={novoOptQtd}
                      onChange={e => setNovoOptQtd(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                      aria-label="Quantidade de turmas optativas para o novo semestre"
                      className="w-16 px-2 py-1 rounded border text-xs tabular-nums"
                      style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-2)' }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const semClean = novoOptSem.trim();
                        if (!/^\d{4}\.[12]$/.test(semClean)) {
                          onToast('Informe o semestre no padrão AAAA.1 ou AAAA.2.', 'err');
                          return;
                        }
                        onChangeOptativasPlanejamento(novoOptQtd, semClean);
                        setNovoOptSem('');
                        onToast(`Oferta de ${novoOptQtd} disciplina(s) salva para ${semClean}.`, 'ok');
                      }}
                      className="px-2.5 py-1 rounded font-semibold text-[#F3F8F1] cursor-pointer whitespace-nowrap"
                      style={{ backgroundColor: 'var(--brand)' }}
                    >
                      + Registrar
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {optativasSemestresLista.map(semItem => {
                    const currentVal =
                      state.optativasTurmasPorSemestre?.[semItem] ??
                      (semItem === semestre ? state.qtdOptativasPlanejamento ?? 7 : 7);
                    return (
                      <div
                        key={semItem}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border"
                        style={{
                          backgroundColor: semItem === semestre ? 'var(--brand-soft)' : 'var(--paper-1)',
                          borderColor: semItem === semestre ? 'var(--brand)' : 'var(--line-1)'
                        }}
                      >
                        <div>
                          <div className="font-semibold tabular-nums">{semItem}</div>
                          <div className="text-[10.5px]" style={{ color: 'var(--ink-3)' }}>
                            {semItem === semestre ? 'Semestre ativo' : 'Planejamento'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <label htmlFor={`opt-sem-qtd-${semItem}`} className="sr-only">
                            Turmas em {semItem}
                          </label>
                          <input
                            id={`opt-sem-qtd-${semItem}`}
                            type="number"
                            min={1}
                            max={20}
                            value={currentVal}
                            onChange={e => {
                              const n = Math.max(1, Math.min(20, Number(e.target.value) || 5));
                              onChangeOptativasPlanejamento(n, semItem);
                            }}
                            className="w-16 px-2 py-1 rounded border text-xs font-semibold tabular-nums text-right"
                            style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-2)' }}
                          />
                          <span className="text-[11px]" style={{ color: 'var(--ink-3)' }}>turmas</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}>
                <div className="text-[10px] uppercase font-bold" style={{ color: 'var(--ink-3)' }}>Selecionados na Simulação</div>
                <strong className="text-base tabular-nums">{filaResumo.selecionados} docente(s)</strong>
              </div>
              <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}>
                <div className="text-[10px] uppercase font-bold" style={{ color: 'var(--ink-3)' }}>Pedidos no Mapa</div>
                <strong className="text-base tabular-nums">{filaResumo.solicitados} solicitação(ões)</strong>
              </div>
              <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}>
                <div className="text-[10px] uppercase font-bold" style={{ color: 'var(--ink-3)' }}>Afastamentos</div>
                <strong className="text-base tabular-nums">{filaResumo.afast} suspenso(s)</strong>
              </div>
              <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}>
                <div className="text-[10px] uppercase font-bold" style={{ color: 'var(--ink-3)' }}>Cálculo Oculto</div>
                <strong className="text-sm font-semibold" style={{ color: 'var(--brand-text)' }}>
                  Simulação ativa ({semestre})
                </strong>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                    <SortableTh label="POS." colKey="posicao" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                    <SortableTh label="DOCENTE" colKey="docente" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                    <SortableTh label="PRIORIDADE NA FILA" colKey="prioridade" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                    <SortableTh label={`SITUAÇÃO / GRADE ${semestre}`} colKey="status" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                    <th className="py-2 px-3 text-right">ORDENAÇÃO</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
                  {filaCruzada.map((f, idx) => {
                    const st = statusFilaStyle(f.statusFila);
                    const selecionadaNaSimulacao = simulacaoOcultaIds.has(f.id);
                    return (
                      <tr
                        key={f.id}
                        style={{
                          backgroundColor: selecionadaNaSimulacao ? 'var(--brand-soft)' : undefined
                        }}
                      >
                        <td className="py-2 px-3 tabular-nums font-bold">{f.posicao || idx + 1}</td>
                        <td className="py-2 px-3 font-medium">
                          <div>{f.docente}</div>
                          {f.optativaNaGrade && (
                            <div className="text-[10.5px]" style={{ color: 'var(--ink-3)' }}>
                              Grade Optativa: {f.optativaNaGrade}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3">{f.prioridade}</td>
                        <td className="py-2 px-3">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span
                              className="font-semibold text-[11px]"
                              style={{
                                color: f.statusFila === 'afastamento' ? 'var(--gold-2)' : st.fg
                              }}
                            >
                              {f.statusFila === 'afastamento' ? 'Afastamento ativo' : st.label}
                            </span>
                            {selecionadaNaSimulacao && (
                              <span
                                className="text-[11px] font-semibold"
                                style={{ color: 'var(--brand-text)' }}
                              >
                                · Selecionada na simulação
                              </span>
                            )}
                            {f.situacaoPrevisao && (
                              <span className="text-[11px]" style={{ color: 'var(--ink-2)' }}>
                                · {f.situacaoPrevisao}
                              </span>
                            )}
                            {f.solicitadoNoMapa && (
                              <span
                                className="text-[11px] font-semibold"
                                style={{ color: 'var(--gold-2)' }}
                              >
                                · Mapa: {f.disciplinaMapa} ({f.turnoMapa})
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => onReorderFila(f.id, 'up')}
                              aria-label={`Subir ${f.docente} na fila`}
                              className="px-2 py-1 rounded border text-[11px] cursor-pointer disabled:opacity-35"
                              style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === filaCruzada.length - 1}
                              onClick={() => onReorderFila(f.id, 'down')}
                              aria-label={`Descer ${f.docente} na fila`}
                              className="px-2 py-1 rounded border text-[11px] cursor-pointer disabled:opacity-35"
                              style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onReorderFila(f.id, 'remove')}
                              className="px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer"
                              style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)', color: 'var(--danger)' }}
                            >
                              Remover
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] m-0" style={{ color: 'var(--ink-3)' }}>
              Registro de auditoria fora da tabela: <strong>Áurea Dias</strong> — verificar desligamento/situação funcional antes da próxima oferta.
            </p>
          </div>
        </div>
      )}

      {/* CADASTROS UNIFICADOS */}
      {subTab === 'cadastros' && (
        <div
          className="rounded-2xl border p-4 shadow-xs space-y-3"
          style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold m-0">
                Catálogos Únicos do Departamento (Zero SIAPE no Navegador)
              </h3>
              <p className="text-xs m-0" style={{ color: 'var(--ink-3)' }}>
                Edite docentes, disciplinas SSN00... e capacidades/infraestrutura das salas na base unificada.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex rounded-lg border overflow-hidden text-xs"
                style={{ borderColor: 'var(--line-2)' }}
              >
                <button
                  type="button"
                  onClick={() => setCadastroView('docentes')}
                  className="px-3 py-1.5 font-semibold cursor-pointer"
                  style={{
                    backgroundColor: cadastroView === 'docentes' ? 'var(--brand)' : 'var(--paper-0)',
                    color: cadastroView === 'docentes' ? '#F3F8F1' : 'var(--ink-2)'
                  }}
                >
                  Docentes ({state.docentes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCadastroView('disciplinas')}
                  className="px-3 py-1.5 font-semibold cursor-pointer"
                  style={{
                    backgroundColor: cadastroView === 'disciplinas' ? 'var(--brand)' : 'var(--paper-0)',
                    color: cadastroView === 'disciplinas' ? '#F3F8F1' : 'var(--ink-2)'
                  }}
                >
                  Disciplinas ({state.catalogoDisciplinas.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCadastroView('salas')}
                  className="px-3 py-1.5 font-semibold cursor-pointer"
                  style={{
                    backgroundColor: cadastroView === 'salas' ? 'var(--brand)' : 'var(--paper-0)',
                    color: cadastroView === 'salas' ? '#F3F8F1' : 'var(--ink-2)'
                  }}
                >
                  Salas ({state.salas.length})
                </button>
              </div>
              {cadastroView === 'disciplinas' && (
                <button
                  type="button"
                  onClick={() =>
                    setEditingDisciplina({
                      codigo: 'SSN00',
                      codCurto: '',
                      nome: '',
                      tipo: 'Obrigatoria',
                      enfase: ''
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#F3F8F1] cursor-pointer"
                  style={{ backgroundColor: 'var(--brand)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Nova Disciplina
                </button>
              )}
              {cadastroView === 'salas' && (
                <button
                  type="button"
                  onClick={() =>
                    setEditingSala({
                      data: {
                        nome: '',
                        bloco: 'Bloco E — ESS',
                        capacidade: 40,
                        infraestrutura: 'Climatizada',
                        semArCondicionado: false
                      }
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#F3F8F1] cursor-pointer"
                  style={{ backgroundColor: 'var(--brand)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Nova Sala
                </button>
              )}
            </div>
          </div>

          {cadastroView === 'docentes' ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                      <SortableTh label="Docente" colKey="nome" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                      <SortableTh label="Apelido na Grade" colKey="apelido" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                      <SortableTh label="Vínculo" colKey="tipo" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                      <th className="py-2 px-3 text-left">Nível</th>
                      <SortableTh label="Cargo" colKey="cargo" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                      <SortableTh label="Status" colKey="ativo" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                      <th className="py-2 px-3 text-right">Editar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
                    {sliceProgressive(cadastrosSorted, chunkLimit).visible.map(d => (
                      <tr key={d.id}>
                        <td className="py-2 px-3 font-medium">{d.nome}</td>
                        <td className="py-2 px-3">{d.apelido}</td>
                        <td className="py-2 px-3">{d.tipo === 'Docente' ? 'Efetivo' : d.tipo}</td>
                        <td className="py-2 px-3">{d.nivel || '—'}</td>
                        <td className="py-2 px-3">{d.cargo || '—'}</td>
                        <td className="py-2 px-3 space-x-2">
                          <button
                            type="button"
                            onClick={() => onToggleDocenteProp(d.id, 'ativo')}
                            className="px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer"
                            style={{
                              backgroundColor: d.ativo ? 'var(--brand-soft)' : 'var(--danger-bg)',
                              color: d.ativo ? 'var(--brand-text)' : 'var(--danger)'
                            }}
                          >
                            {d.ativo ? 'Ativo' : 'Inativo'}
                          </button>
                          {!d.confirmado && (
                            <button
                              type="button"
                              onClick={() => onToggleDocenteProp(d.id, 'confirmado')}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer"
                              style={{ backgroundColor: 'var(--gold-soft)', color: 'var(--gold-2)' }}
                            >
                              <UserCheck className="w-3 h-3" />
                              Confirmar
                            </button>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => setEditingDocente(d)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] cursor-pointer"
                            style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                          >
                            <Pencil className="w-3 h-3" />
                            Editar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {cadastrosSorted.length > chunkLimit && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => setChunkLimit(c => c + 30)}
                    className="px-4 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                    style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--line-2)' }}
                  >
                    Carregar mais cadastros ({cadastrosSorted.length - chunkLimit} restantes)
                  </button>
                </div>
              )}
            </>
          ) : cadastroView === 'disciplinas' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                    <SortableTh label="Código" colKey="codigo" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                    <SortableTh label="Disciplina" colKey="nome" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                    <SortableTh label="Tipo" colKey="tipo" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                    <SortableTh label="Ênfase" colKey="enfase" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                    <th className="py-2 px-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
                  {catalogoDisciplinasSorted.map(c => (
                    <tr key={c.codigo}>
                      <td className="py-2 px-3 font-mono font-bold">{c.codigo}</td>
                      <td className="py-2 px-3 font-medium">{c.nome}</td>
                      <td className="py-2 px-3">{c.tipo}</td>
                      <td className="py-2 px-3">{c.enfase || '—'}</td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => setEditingDisciplina(c)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] cursor-pointer"
                          style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                        >
                          <Pencil className="w-3 h-3" />
                          Editar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                    <th className="py-2 px-3 text-left">Sala / Espaço</th>
                    <th className="py-2 px-3 text-left">Bloco / Regime</th>
                    <th className="py-2 px-3 text-left">Carteiras</th>
                    <th className="py-2 px-3 text-left">AC / Vent.</th>
                    <th className="py-2 px-3 text-left">Datashow / Som</th>
                    <th className="py-2 px-3 text-left">Mobiliário / Notas</th>
                    <th className="py-2 px-3 text-right">Editar</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
                  {sortRecords(state.salas, s => s.nome, 'asc').map(s => (
                    <tr key={s.nome}>
                      <td className="py-2 px-3 font-bold tabular-nums">{s.nome}</td>
                      <td className="py-2 px-3">
                        <div>{s.bloco}</div>
                        {s.contingencialPos && (
                          <div className="text-[10.5px] font-semibold" style={{ color: 'var(--gold-2)' }}>
                            Contingencial Pós
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-3 tabular-nums font-semibold">
                        {s.capacidade ? `${s.capacidade} lugares` : '—'}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className="text-[11px] font-semibold"
                          style={{ color: s.semArCondicionado || s.arCondicionado === false ? 'var(--gold-2)' : 'var(--brand-text)' }}
                        >
                          {s.semArCondicionado || s.arCondicionado === false ? 'Sem AC' : 'AC: S'} · Vent.: {s.ventiladores === false ? 'N' : 'S'}
                        </span>
                      </td>
                      <td className="py-2 px-3 tabular-nums">
                        {s.datashow || 'N'} · Som: {s.caixaSom ? 'S' : 'N'}
                      </td>
                      <td className="py-2 px-3">{s.infraestrutura || 'Padrão'}</td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => setEditingSala({ data: { ...s }, originalNome: s.nome })}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] cursor-pointer"
                          style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                        >
                          <Pencil className="w-3 h-3" />
                          Editar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* PROJECAO DA COORDENACAO DE CURSO */}
      {subTab === 'projecao' && (() => {
        const projListRaw =
          state.projecaoCoordenacao[semestre] ||
          state.projecaoCoordenacao['2027.1'] ||
          [];
        const analise = computeProjecaoVsGrade(projListRaw, grade, state.catalogoDisciplinas);
        const totalAlert60 = analise.filter(a => a.statusLimite === 'alerta_60').length;
        const totalSegTurma = analise.filter(a => a.statusLimite === 'abrir_segunda_turma').length;
        const totalExcNot = analise.filter(a => a.projecao.excedentesNoturno).length;
        return (
          <div
            className="rounded-2xl border p-4 shadow-xs space-y-4"
            style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold m-0">
                  Projeção da Coordenação de Curso ({semestre}) — Parâmetro de Turmas &amp; Salas
                </h3>
                <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--ink-2)' }}>
                  Limite padrão de 60 alunos por turma, alerta entre 61–65 e sugestão de abertura de 2ª turma acima de 65 alunos (exceto Estágio Supervisionado em campo).
                </p>
              </div>
              <button
                type="button"
                onClick={() => onQuickPrint({ mode: 'projecao_coordenacao' })}
                className="btn btn-gold btn-sm"
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir Projeção
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}>
                <div className="text-[10.5px] font-semibold" style={{ color: 'var(--ink-3)' }}>Disciplinas Projetadas</div>
                <strong className="text-base tabular-nums">{analise.length} disciplinas</strong>
              </div>
              <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}>
                <div className="text-[10.5px] font-semibold" style={{ color: 'var(--ink-3)' }}>Alerta 61–65 alunos</div>
                <strong className="text-base tabular-nums" style={{ color: 'var(--gold-2)' }}>{totalAlert60} disciplina(s)</strong>
              </div>
              <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}>
                <div className="text-[10.5px] font-semibold" style={{ color: 'var(--ink-3)' }}>Abrir 2ª Turma (&gt;65)</div>
                <strong className="text-base tabular-nums" style={{ color: totalSegTurma > 0 ? 'var(--danger)' : 'var(--brand-text)' }}>
                  {totalSegTurma} recomendação(ões)
                </strong>
              </div>
              <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}>
                <div className="text-[10.5px] font-semibold" style={{ color: 'var(--ink-3)' }}>Excedentes Noturno</div>
                <strong className="text-base tabular-nums" style={{ color: '#1D4ED8' }}>{totalExcNot} aviso(s)</strong>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                    <th className="py-2 px-2.5 text-left">Código (PDF / Cat.)</th>
                    <th className="py-2 px-2.5 text-left">Disciplina</th>
                    <th className="py-2 px-2.5 text-right">Prev. Alunos</th>
                    <th className="py-2 px-2.5 text-center">Prev. V/N vs Grade</th>
                    <th className="py-2 px-2.5 text-right">Alunos/Turma</th>
                    <th className="py-2 px-2.5 text-left">Diagnóstico &amp; Sugestão</th>
                    {onSaveProjecao && <th className="py-2 px-2.5 text-right">Editar</th>}
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
                  {analise.map(it => {
                    const p = it.projecao;
                    const badgeColor =
                      it.statusLimite === 'abrir_segunda_turma' || it.statusLimite === 'sem_alocacao'
                        ? 'var(--danger)'
                        : it.statusLimite === 'alerta_60'
                        ? 'var(--gold-2)'
                        : 'var(--brand-text)';
                    return (
                      <tr key={p.id}>
                        <td className="py-2 px-2.5 font-mono font-bold">
                          <div>{p.codigo}</div>
                          {p.codigoAlternativoPdf && (
                            <div className="text-[10px] font-normal" style={{ color: 'var(--ink-3)' }}>
                              Alt. PDF: {p.codigoAlternativoPdf}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-2.5 font-medium">
                          <div>{p.disciplina}</div>
                          {p.excedentesNoturno && (
                            <div className="text-[10.5px] font-semibold" style={{ color: '#1D4ED8' }}>
                              Destaque Noturno: previsão de excedentes
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-2.5 text-right tabular-nums font-bold">{p.previsaoTotal}</td>
                        <td className="py-2 px-2.5 text-center tabular-nums">
                          Prev: {p.turmasVespPrevistas}V / {p.turmasNotPrevistas}N
                          <div className="text-[10px]" style={{ color: 'var(--ink-3)' }}>
                            Grade: {it.turmasAlocadasVesp.length}V / {it.turmasAlocadasNot.length}N
                          </div>
                        </td>
                        <td className="py-2 px-2.5 text-right tabular-nums font-semibold" style={{ color: badgeColor }}>
                          {it.statusLimite === 'campo_estagio' ? 'Campo' : `${it.alunosPorTurmaMax}/turma`}
                        </td>
                        <td className="py-2 px-2.5">
                          <span className="font-semibold" style={{ color: badgeColor }}>
                            {it.recomendacao}
                          </span>
                        </td>
                        {onSaveProjecao && (
                          <td className="py-2 px-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => setEditingProjecao({ ...p })}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] cursor-pointer"
                              style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                            >
                              <Pencil className="w-3 h-3" />
                              Ajustar
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* PENDENCIAS CRUZADAS */}
      {subTab === 'pendencias' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div
            className="rounded-2xl border p-4 shadow-xs space-y-2.5"
            style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold m-0">
                Disciplinas Obrigatórias ainda não alocadas ({obrigatoriasGaps.length})
              </h3>
              {prevSemestre && obrigatoriasGaps.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowGapModal(true)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer"
                  style={{ backgroundColor: 'var(--gold-soft)', borderColor: 'var(--gold)', color: 'var(--gold-2)' }}
                >
                  Agregar seletivamente de {prevSemestre}
                </button>
              )}
            </div>
            {obrigatoriasGaps.length === 0 ? (
              <p className="text-xs flex items-center gap-1.5" style={{ color: 'var(--brand-text)' }}>
                <CheckCircle2 className="w-4 h-4" />
                Todas as obrigatórias do catálogo constam na Grade {semestre}.
              </p>
            ) : (
              <div className="space-y-2">
                {obrigatoriasGaps.map(g => {
                  const dem = demanda.porCodigo[g.codCurto];
                  return (
                    <div
                      key={g.codigo}
                      className="p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs"
                      style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                    >
                      <div>
                        <strong>{g.codigo}</strong> — {g.nome}
                        {dem && (
                          <div className="text-[11px]" style={{ color: 'var(--brand-text)' }}>
                            Interessados no Mapa: {dem.interessados.map(i => `${i.apelido} (${i.turno})`).join(', ')}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openNewModal({ cod: g.codCurto })}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#F3F8F1] cursor-pointer"
                        style={{ backgroundColor: 'var(--brand)' }}
                      >
                        Alocar agora
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div
            className="rounded-2xl border p-4 shadow-xs space-y-3"
            style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
          >
            <h3 className="text-sm font-semibold m-0">
              Dispensas por Chefia &amp; Origem da Grade ({prevSemestre || 'semestre anterior'})
            </h3>
            <div className="p-3 rounded-xl border text-xs" style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}>
              <strong>Docentes dispensados no Mapa ({demanda.dispensados.length}):</strong>
              <ul className="mt-1 mb-0 pl-4 space-y-0.5">
                {demanda.dispensados.length === 0 ? (
                  <li>Nenhuma dispensa formal registrada.</li>
                ) : (
                  demanda.dispensados.map(d => (
                    <li key={d.docente}>
                      <strong>{d.apelido}</strong> — {d.cargo}
                    </li>
                  ))
                )}
              </ul>
            </div>
            <div className="p-3 rounded-xl border text-xs tabular-nums space-y-1" style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--line-1)' }}>
              <div>Origem ativa ({semestre}): <strong>{state.origemGrades[semestre] || 'Formulário Externo'}</strong></div>
              <div>Alocações em {semestre}: <strong>{grade.length}</strong></div>
              {prevSemestre && (
                <div>Alocações em {prevSemestre}: <strong>{prevGrade.length}</strong> (diferença: {grade.length - prevGrade.length >= 0 ? `+${grade.length - prevGrade.length}` : grade.length - prevGrade.length})</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SELECTIVE PREVIOUS-SEMESTER GAP AGGREGATION MODAL */}
      {showGapModal && prevSemestre && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 modal-backdrop-enter"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gap-modal-title"
          onClick={e => {
            if (e.target === e.currentTarget) setShowGapModal(false);
          }}
        >
          <div
            className="w-full max-w-xl rounded-2xl border p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto modal-panel-enter"
            style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 id="gap-modal-title" className="text-base font-semibold m-0">
                  Agregar Lacunas Específicas de {prevSemestre} → {semestre}
                </h3>
                <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--ink-3)' }}>
                  Nunca substitui as respostas do Formulário Externo: importa apenas as partes faltantes selecionadas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGapModal(false)}
                aria-label="Fechar agregação seletiva"
                className="p-1 rounded-lg hover:bg-[var(--paper-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <label className="flex items-start gap-2 p-2.5 rounded-xl border cursor-pointer" style={{ backgroundColor: 'var(--paper-0)', borderColor: gapModo === 'codigos_especificos' ? 'var(--brand)' : 'var(--line-1)' }}>
                <input
                  type="radio"
                  name="gapModo"
                  checked={gapModo === 'codigos_especificos'}
                  onChange={() => setGapModo('codigos_especificos')}
                />
                <span>
                  <strong>Selecionar disciplinas específicas</strong> ({obrigatoriasGaps.length} obrigatória(s) ainda descobertas em {semestre})
                </span>
              </label>
              <label className="flex items-start gap-2 p-2.5 rounded-xl border cursor-pointer" style={{ backgroundColor: 'var(--paper-0)', borderColor: gapModo === 'obrigatorias_sem_cobertura' ? 'var(--brand)' : 'var(--line-1)' }}>
                <input
                  type="radio"
                  name="gapModo"
                  checked={gapModo === 'obrigatorias_sem_cobertura'}
                  onChange={() => setGapModo('obrigatorias_sem_cobertura')}
                />
                <span>
                  <strong>Todas as obrigatórias sem cobertura</strong> no Formulário atual de {semestre}
                </span>
              </label>
              <label className="flex items-start gap-2 p-2.5 rounded-xl border cursor-pointer" style={{ backgroundColor: 'var(--paper-0)', borderColor: gapModo === 'eventos_ev' ? 'var(--brand)' : 'var(--line-1)' }}>
                <input
                  type="radio"
                  name="gapModo"
                  checked={gapModo === 'eventos_ev'}
                  onChange={() => setGapModo('eventos_ev')}
                />
                <span>
                  <strong>Somente reservas institucionais (EV)</strong> (Plenária, UFFESPA, Pré-Vestibular)
                </span>
              </label>
            </div>

            {gapModo === 'codigos_especificos' && (
              <div className="max-h-56 overflow-y-auto rounded-xl border divide-y text-xs" style={{ borderColor: 'var(--line-1)', backgroundColor: 'var(--paper-0)' }}>
                {obrigatoriasGaps.length === 0 ? (
                  <div className="p-4 text-center" style={{ color: 'var(--ink-3)' }}>
                    Nenhuma obrigatória descoberta no momento. Você pode usar Eventos EV se desejar.
                  </div>
                ) : (
                  obrigatoriasGaps.map(g => (
                    <label key={g.codigo} className="flex items-center gap-2.5 px-3 py-2 cursor-pointer hover:bg-[var(--paper-2)]">
                      <input
                        type="checkbox"
                        checked={Boolean(gapSelectedCodes[g.codCurto])}
                        onChange={() =>
                          setGapSelectedCodes(prev => ({
                            ...prev,
                            [g.codCurto]: !prev[g.codCurto]
                          }))
                        }
                      />
                      <span className="font-mono font-bold">{g.codCurto}</span>
                      <span className="flex-1">{g.nome}</span>
                    </label>
                  ))
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowGapModal(false)}
                className="px-3.5 py-1.5 rounded-lg text-xs border cursor-pointer"
                style={{ borderColor: 'var(--line-2)' }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const codes = Object.keys(gapSelectedCodes).filter(k => gapSelectedCodes[k]);
                  if (gapModo === 'codigos_especificos' && codes.length === 0) {
                    onToast('Marque ao menos uma disciplina para agregar.', 'err');
                    return;
                  }
                  onAgregarLacunas(prevSemestre, gapModo, codes);
                  setGapSelectedCodes({});
                  setShowGapModal(false);
                }}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold text-[#F3F8F1] cursor-pointer"
                style={{ backgroundColor: 'var(--brand)' }}
              >
                Agregar Lacunas Selecionadas
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OPTATIVE QUEUE CRITERIA MODAL (READ / EDIT / ADD) */}
      {showCriteriosModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 modal-backdrop-enter"
          role="dialog"
          aria-modal="true"
          aria-labelledby="criterios-modal-title"
          onClick={e => {
            if (e.target === e.currentTarget) setShowCriteriosModal(false);
          }}
        >
          <div
            className="w-full max-w-4xl rounded-2xl border p-5 shadow-2xl space-y-4 max-h-[92vh] flex flex-col modal-panel-enter"
            style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 id="criterios-modal-title" className="text-base font-semibold m-0">
                  Critérios da Fila de Optativas (Leitura, Edição &amp; Adição)
                </h3>
                <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--ink-3)' }}>
                  Regras vigentes, gestão &amp; adiamentos, pontuação objetiva, oferta departamental e Minuta Art. 1º–3º.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCriteriosModal(false)}
                aria-label="Fechar janela de critérios"
                className="p-1 rounded-lg hover:bg-[var(--paper-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap gap-1.5">
                {(['todos', 'vigente', 'gestao', 'pontuacao', 'prograd', 'minuta'] as const).map(cat => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCriterioCatFilter(cat)}
                    className="px-2.5 py-1 rounded-lg font-semibold border cursor-pointer"
                    style={{
                      backgroundColor: criterioCatFilter === cat ? 'var(--brand)' : 'var(--paper-0)',
                      borderColor: criterioCatFilter === cat ? 'var(--brand)' : 'var(--line-1)',
                      color: criterioCatFilter === cat ? '#F3F8F1' : 'var(--ink-2)'
                    }}
                  >
                    {cat === 'todos' ? `Todos (${draftCriterios.length})` : CATEGORIA_CRITERIO_LABEL[cat]}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const novo: CriterioFilaItem = {
                      id: `crit-${Date.now()}`,
                      codigo: `CUSTOM-${draftCriterios.length + 1}`,
                      categoria: criterioCatFilter === 'todos' ? 'vigente' : criterioCatFilter,
                      titulo: 'Novo Critério de Optativa',
                      descricao: 'Descreva a regra departamental ou pontuação aplicável.',
                      pontuacao: '',
                      ativo: true
                    };
                    setDraftCriterios(prev => [novo, ...prev]);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold text-[#F3F8F1] cursor-pointer"
                  style={{ backgroundColor: 'var(--brand)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar Critério
                </button>
                <button
                  type="button"
                  onClick={() => setDraftCriterios(INITIAL_CRITERIOS_FILA)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold border cursor-pointer"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-2)' }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restaurar PDF
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {filteredDraftCriterios.map(crit => (
                <div
                  key={crit.id}
                  className="rounded-xl border p-3 text-xs space-y-2"
                  style={{
                    backgroundColor: 'var(--paper-0)',
                    borderColor: crit.ativo ? 'var(--line-1)' : 'var(--line-2)',
                    opacity: crit.ativo ? 1 : 0.65
                  }}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={crit.ativo}
                        onChange={() =>
                          setDraftCriterios(prev =>
                            prev.map(x => (x.id === crit.id ? { ...x, ativo: !x.ativo } : x))
                          )
                        }
                      />
                      Ativo
                    </label>
                    <input
                      aria-label={`Código do critério ${crit.titulo}`}
                      value={crit.codigo}
                      onChange={e =>
                        setDraftCriterios(prev =>
                          prev.map(x => (x.id === crit.id ? { ...x, codigo: e.target.value } : x))
                        )
                      }
                      className="w-28 px-2 py-1 rounded border font-mono font-bold text-[11px]"
                      style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
                    />
                    <select
                      aria-label={`Categoria de ${crit.codigo}`}
                      value={crit.categoria}
                      onChange={e =>
                        setDraftCriterios(prev =>
                          prev.map(x =>
                            x.id === crit.id
                              ? { ...x, categoria: e.target.value as CriterioFilaCategoria }
                              : x
                          )
                        )
                      }
                      className="px-2 py-1 rounded border text-[11px]"
                      style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
                    >
                      {(Object.keys(CATEGORIA_CRITERIO_LABEL) as CriterioFilaCategoria[]).map(k => (
                        <option key={k} value={k}>
                          {CATEGORIA_CRITERIO_LABEL[k]}
                        </option>
                      ))}
                    </select>
                    <input
                      aria-label={`Pontuação ou peso de ${crit.codigo}`}
                      placeholder="Peso / Pontos (opcional)"
                      value={crit.pontuacao || ''}
                      onChange={e =>
                        setDraftCriterios(prev =>
                          prev.map(x => (x.id === crit.id ? { ...x, pontuacao: e.target.value } : x))
                        )
                      }
                      className="w-40 px-2 py-1 rounded border text-[11px]"
                      style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
                    />
                    <button
                      type="button"
                      onClick={() => setDraftCriterios(prev => prev.filter(x => x.id !== crit.id))}
                      title="Remover critério"
                      className="ml-auto p-1 rounded hover:bg-[var(--paper-2)] cursor-pointer"
                      style={{ color: 'var(--danger)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <input
                    aria-label={`Título de ${crit.codigo}`}
                    value={crit.titulo}
                    onChange={e =>
                      setDraftCriterios(prev =>
                        prev.map(x => (x.id === crit.id ? { ...x, titulo: e.target.value } : x))
                      )
                    }
                    className="w-full px-2.5 py-1 rounded border font-semibold"
                    style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
                  />
                  <textarea
                    rows={2}
                    aria-label={`Descrição de ${crit.codigo}`}
                    value={crit.descricao}
                    onChange={e =>
                      setDraftCriterios(prev =>
                        prev.map(x => (x.id === crit.id ? { ...x, descricao: e.target.value } : x))
                      )
                    }
                    className="w-full px-2.5 py-1 rounded border text-[11.5px]"
                    style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--line-1)' }}>
              <button
                type="button"
                onClick={() => {
                  setDraftCriterios(state.criteriosFila);
                  setShowCriteriosModal(false);
                }}
                className="px-3.5 py-1.5 rounded-lg text-xs border cursor-pointer"
                style={{ borderColor: 'var(--line-2)' }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveCriteriosFila(draftCriterios);
                  setShowCriteriosModal(false);
                }}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold text-[#F3F8F1] cursor-pointer"
                style={{ backgroundColor: 'var(--brand)' }}
              >
                Salvar Critérios da Fila
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ALLOCATION MODAL WITH LIVE MAPA DEMAND, CONFLICTS & CAPACITY ASSIST */}
      {editing && (() => {
        const simulatedGrade = grade.some(g => g.id === editing.id)
          ? grade.map(g => (g.id === editing.id ? editing : g))
          : [...grade, editing];
        const liveConflictsMap = computeGradeConflicts(simulatedGrade, state.docentes);
        const liveItemConflicts = liveConflictsMap.get(editing.id) || [];
        const liveCapEval = avaliarCapacidadeAlocacao(editing, state.salas);
        const suggestedRooms = editing.vagasEstimadas
          ? sugerirSalasPorCapacidade(editing.vagasEstimadas, state.salas, true).slice(0, 4)
          : [];

        return (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 modal-backdrop-enter"
          role="dialog"
          aria-modal="true"
          aria-labelledby="aloc-modal-title"
          onClick={e => {
            if (e.target === e.currentTarget) setEditing(null);
          }}
        >
          <div
            className="w-full max-w-xl rounded-2xl border p-5 shadow-2xl space-y-3.5 max-h-[92vh] overflow-y-auto modal-panel-enter"
            style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
          >
            <div className="flex items-center justify-between">
              <h3 id="aloc-modal-title" className="text-base font-semibold m-0">
                Alocação na Grade ({semestre})
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Fechar editor de alocação"
                className="p-1 rounded-lg hover:bg-[var(--paper-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {liveItemConflicts.length > 0 && (
              <div
                className="rounded-xl border p-3 text-xs space-y-1"
                style={{
                  backgroundColor: 'var(--danger-bg)',
                  borderColor: 'var(--danger)',
                  color: 'var(--danger)'
                }}
              >
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  Conflito detectado neste horário/sala:
                </div>
                <ul className="m-0 pl-4 space-y-0.5">
                  {liveItemConflicts.map((cf, i) => (
                    <li key={i}>{cf.motivo}</li>
                  ))}
                </ul>
              </div>
            )}

            {liveCapEval.sala && (
              <div
                className="rounded-xl border p-3 text-xs space-y-2"
                style={{
                  backgroundColor:
                    liveCapEval.status === 'critica'
                      ? 'var(--danger-bg)'
                      : liveCapEval.status === 'tolerancia' || liveCapEval.status === 'alerta_infra'
                      ? 'var(--gold-soft)'
                      : 'var(--paper-2)',
                  borderColor:
                    liveCapEval.status === 'critica'
                      ? 'var(--danger)'
                      : liveCapEval.status === 'tolerancia' || liveCapEval.status === 'alerta_infra'
                      ? 'var(--gold)'
                      : 'var(--line-1)',
                  color:
                    liveCapEval.status === 'critica'
                      ? 'var(--danger)'
                      : liveCapEval.status === 'tolerancia' || liveCapEval.status === 'alerta_infra'
                      ? 'var(--gold-2)'
                      : 'var(--ink-1)'
                }}
              >
                <div>
                  <strong>
                    Sala {liveCapEval.sala.nome}
                    {liveCapEval.moduloLabel ? ` (${liveCapEval.moduloLabel})` : ''}:
                  </strong>{' '}
                  {liveCapEval.mensagem}
                </div>
                {(() => {
                  const modalAcoes = sugerirAcoesSalaAlocacao(editing, grade, state.salas);
                  if (modalAcoes.length === 0 && suggestedRooms.length === 0) return null;
                  return (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[11px] font-medium">Ações sugeridas (não-bloqueantes):</span>
                      {modalAcoes.map((ac, i) => (
                        <button
                          key={`act-${i}`}
                          type="button"
                          onClick={() => {
                            if (ac.tipo === 'trocar_sala' && ac.salaDestino) {
                              setEditing({ ...editing, sala: ac.salaDestino });
                            } else if (ac.tipo === 'permutar_turma' && ac.alocacaoParceiraId) {
                              const partner = grade.find(x => x.id === ac.alocacaoParceiraId);
                              if (partner) {
                                onSaveAlocacao({ ...partner, sala: editing.sala });
                                setEditing({ ...editing, sala: partner.sala });
                                onToast(`Permuta preparada com ${toCodCompleto(partner.cod)} (${partner.sala})`, 'info');
                              }
                            }
                          }}
                          className="px-2 py-0.5 rounded border text-[11px] font-semibold cursor-pointer"
                          style={{ backgroundColor: '#EFF6FF', borderColor: '#93C5FD', color: '#1D4ED8' }}
                          title={ac.detalhe}
                        >
                          {ac.titulo}
                        </button>
                      ))}
                      {suggestedRooms.map(sr => (
                        <button
                          key={sr.nome}
                          type="button"
                          onClick={() => setEditing({ ...editing, sala: sr.nome })}
                          className="px-2 py-0.5 rounded border text-[11px] font-semibold cursor-pointer"
                          style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--brand)', color: 'var(--brand-text)' }}
                        >
                          Sala {sr.nome} ({sr.capacidade} lug.)
                        </button>
                      ))}
                    </div>
                  );
                })()}
              </div>
            )}

            {editingDemanda && editingDemanda.interessados.length > 0 && (
              <div
                className="rounded-xl border p-3 text-xs space-y-2"
                style={{
                  backgroundColor: 'var(--paper-2)',
                  borderColor: 'var(--line-2)'
                }}
              >
                <div className="font-bold" style={{ color: 'var(--brand-text)' }}>
                  Demanda Recebida no Mapa de Produção ({editingDemanda.codCompleto}):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {editingDemanda.interessados.map(int => (
                    <button
                      key={`${int.docente}-${int.turno}`}
                      type="button"
                      onClick={() => setEditing({ ...editing, prof: int.apelido })}
                      className="px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer transition-colors"
                      style={{
                        backgroundColor: 'var(--paper-1)',
                        borderColor: 'var(--brand)',
                        color: 'var(--brand-text)'
                      }}
                    >
                      Atribuir {int.apelido} ({int.turno})
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="ed-cod" className="font-semibold">Código (SSN00...)</label>
                  <button
                    type="button"
                    onClick={() => setEdCodManual(v => !v)}
                    className="text-[10.5px] underline cursor-pointer"
                    style={{ color: 'var(--brand)' }}
                  >
                    {edCodManual ? 'Lista do banco' : 'Digitar'}
                  </button>
                </div>
                {edCodManual ? (
                  <input
                    id="ed-cod"
                    value={editing.cod}
                    onChange={e => setEditing({ ...editing, cod: e.target.value.toUpperCase() })}
                    placeholder="Ex.: SSN00298"
                    className="w-full px-2.5 py-1.5 rounded-lg border font-mono"
                    style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                  />
                ) : (
                  <select
                    id="ed-cod"
                    value={toCodCompleto(editing.cod)}
                    onChange={e => setEditing({ ...editing, cod: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border"
                    style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                  >
                    <option value="">Selecione...</option>
                    {!sortedCatalogoModal.some(c => c.codigo === toCodCompleto(editing.cod)) && editing.cod && (
                      <option value={editing.cod}>{editing.cod} (Personalizado)</option>
                    )}
                    {sortedCatalogoModal.map(c => (
                      <option key={c.codigo} value={c.codigo}>
                        {c.codigo} — {c.nome}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="ed-turma" className="font-semibold">Turma</label>
                    {editing.per === 'OP' && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditing({
                            ...editing,
                            turma: gerarCodigoTurmaOptativa(
                              editing.prof,
                              state.docentes,
                              grade.filter(g => g.id !== editing.id),
                              editing.cod
                            )
                          })
                        }
                        className="text-[10.5px] underline cursor-pointer"
                        style={{ color: 'var(--brand)' }}
                      >
                        Gerar UFF
                      </button>
                    )}
                  </div>
                  <input
                    id="ed-turma"
                    value={editing.turma}
                    onChange={e => setEditing({ ...editing, turma: e.target.value })}
                    placeholder={editing.per === 'OP' ? 'Ex.: A9, B3, S1, X1' : 'Ex.: A1, 5V'}
                    className="w-full px-2.5 py-1.5 rounded-lg border"
                    style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                  />
                </div>
                <div>
                  <label htmlFor="ed-vagas" className="block font-semibold mb-1">Vagas Est.</label>
                  <input
                    id="ed-vagas"
                    type="number"
                    min={0}
                    max={200}
                    placeholder="Ex.: 45"
                    value={editing.vagasEstimadas ?? ''}
                    onChange={e =>
                      setEditing({
                        ...editing,
                        vagasEstimadas: e.target.value ? Number(e.target.value) : undefined
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border tabular-nums"
                    style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="ed-sala" className="font-semibold">Sala / Capacidade</label>
                  <button
                    type="button"
                    onClick={() => setEdSalaManual(v => !v)}
                    className="text-[10.5px] underline cursor-pointer"
                    style={{ color: 'var(--brand)' }}
                  >
                    {edSalaManual ? 'Lista' : 'Digitar'}
                  </button>
                </div>
                {edSalaManual ? (
                  <input
                    id="ed-sala"
                    value={editing.sala}
                    onChange={e => setEditing({ ...editing, sala: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border"
                    style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                  />
                ) : (
                  <select
                    id="ed-sala"
                    value={editing.sala}
                    onChange={e => setEditing({ ...editing, sala: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border"
                    style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                  >
                    {!state.salas.some(s => s.nome === editing.sala) && editing.sala && (
                      <option value={editing.sala}>{editing.sala}</option>
                    )}
                    {sortRecords(state.salas, s => s.nome, 'asc').map(s => (
                      <option key={s.nome} value={s.nome}>
                        Sala {s.nome} ({s.capacidade ? `${s.capacidade} lug.` : s.bloco}{s.semArCondicionado ? ' · Sem AC' : ''})
                      </option>
                    ))}
                  </select>
                )}
                {chaveNormalizada(editing.sala).includes('espacoavancado') && (
                  <div className="mt-1.5">
                    <label htmlFor="ed-modulo-espaco" className="block text-[11px] font-semibold mb-0.5" style={{ color: 'var(--brand-text)' }}>
                      Modulação Espaço Avançado ({getCapacidadeModuloSala(state.salas.find(s => chaveNormalizada(s.nome).includes('espacoavancado')), editing.moduloSala || 'completo').cap} lug.)
                    </label>
                    <select
                      id="ed-modulo-espaco"
                      value={editing.moduloSala || 'completo'}
                      onChange={e =>
                        setEditing({
                          ...editing,
                          moduloSala: e.target.value as 'completo' | 'cadeiras_brancas' | 'cadeiras_pretas'
                        })
                      }
                      className="w-full px-2 py-1 rounded-lg border text-[11px]"
                      style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                    >
                      <option value="completo">Completo (20 cadeiras brancas c/ mesas + 60 pretas = 80 lug.)</option>
                      <option value="cadeiras_brancas">20 cadeiras brancas com mesas (20 lug.)</option>
                      <option value="cadeiras_pretas">60 cadeiras pretas em auditório (60 lug.)</option>
                    </select>
                  </div>
                )}
              </div>
              <div>
                <label htmlFor="ed-dia" className="block font-semibold mb-1">Dia da Semana</label>
                <select
                  id="ed-dia"
                  value={editing.dia}
                  onChange={e => setEditing({ ...editing, dia: Number(e.target.value) as 1 | 2 | 3 | 4 | 5 })}
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                >
                  {DIAS_LABEL.map(d => (
                    <option key={d.dia} value={d.dia}>{d.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="ed-hor" className="block font-semibold mb-1">Horário</label>
                <select
                  id="ed-hor"
                  value={editing.hor}
                  onChange={e => setEditing({ ...editing, hor: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                >
                  <option value="14-18">14-18 (Vespertino)</option>
                  <option value="18-22">18-22 (Noturno)</option>
                  <option value="14-16">14-16 (Vespertino)</option>
                  <option value="16-18">16-18 (Vespertino)</option>
                  <option value="18-20">18-20 (Noturno)</option>
                  <option value="20-22">20-22 (Noturno)</option>
                </select>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="ed-per" className="font-semibold">Período</label>
                  <button
                    type="button"
                    onClick={() => setEdPerManual(v => !v)}
                    className="text-[10.5px] underline cursor-pointer"
                    style={{ color: 'var(--brand)' }}
                  >
                    {edPerManual ? 'Lista' : 'Digitar'}
                  </button>
                </div>
                {edPerManual ? (
                  <input
                    id="ed-per"
                    value={editing.per}
                    onChange={e => {
                      const nextPer = e.target.value;
                      const nextTurma =
                        nextPer === 'OP' && (!editing.turma.trim() || /^OP\d*$/i.test(editing.turma.trim()))
                          ? gerarCodigoTurmaOptativa(
                              editing.prof,
                              state.docentes,
                              grade.filter(g => g.id !== editing.id),
                              editing.cod
                            )
                          : editing.turma;
                      setEditing({ ...editing, per: nextPer, turma: nextTurma });
                    }}
                    placeholder="Ex.: 1V, 2N, OP, EV"
                    className="w-full px-2.5 py-1.5 rounded-lg border"
                    style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                  />
                ) : (
                  <select
                    id="ed-per"
                    value={editing.per}
                    onChange={e => {
                      const nextPer = e.target.value;
                      const nextTurma =
                        nextPer === 'OP' && (!editing.turma.trim() || /^OP\d*$/i.test(editing.turma.trim()))
                          ? gerarCodigoTurmaOptativa(
                              editing.prof,
                              state.docentes,
                              grade.filter(g => g.id !== editing.id),
                              editing.cod
                            )
                          : editing.turma;
                      setEditing({ ...editing, per: nextPer, turma: nextTurma });
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg border"
                    style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                  >
                    {!PERIODOS_OPCOES.includes(editing.per) && editing.per && (
                      <option value={editing.per}>{editing.per}</option>
                    )}
                    {PERIODOS_OPCOES.map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="text-xs">
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="ed-prof" className="font-semibold">
                  Docente(s) (use lista ou digite múltiplos com /)
                </label>
                <button
                  type="button"
                  onClick={() => setEdProfManual(v => !v)}
                  className="text-[10.5px] underline cursor-pointer"
                  style={{ color: 'var(--brand)' }}
                >
                  {edProfManual ? 'Lista suspensa' : 'Digitar / múltiplos'}
                </button>
              </div>
              {edProfManual ? (
                <input
                  id="ed-prof"
                  list="dl-docentes-grade"
                  value={editing.prof}
                  onChange={e => {
                    const nextProf = e.target.value;
                    const nextTurma =
                      editing.per === 'OP' && (!editing.turma.trim() || /^OP\d*$/i.test(editing.turma.trim()))
                        ? gerarCodigoTurmaOptativa(
                            nextProf,
                            state.docentes,
                            grade.filter(g => g.id !== editing.id),
                            editing.cod
                          )
                        : editing.turma;
                    setEditing({ ...editing, prof: nextProf, turma: nextTurma });
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              ) : (
                <select
                  id="ed-prof"
                  value={editing.prof}
                  onChange={e => {
                    const nextProf = e.target.value;
                    const nextTurma =
                      editing.per === 'OP' && (!editing.turma.trim() || /^OP\d*$/i.test(editing.turma.trim()))
                        ? gerarCodigoTurmaOptativa(
                            nextProf,
                            state.docentes,
                            grade.filter(g => g.id !== editing.id),
                            editing.cod
                          )
                        : editing.turma;
                    setEditing({ ...editing, prof: nextProf, turma: nextTurma });
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                >
                  <option value="">A definir</option>
                  {editing.prof &&
                    !sortedDocentesModal.some(d => d.apelido === editing.prof) && (
                      <option value={editing.prof}>{editing.prof}</option>
                    )}
                  {sortedDocentesModal.map(d => (
                    <option key={d.id} value={d.apelido}>
                      {d.apelido} — {d.nome}
                    </option>
                  ))}
                </select>
              )}
              <datalist id="dl-docentes-grade">
                {sortedDocentesModal.map(d => (
                  <option key={d.id} value={d.apelido} />
                ))}
              </datalist>
            </div>

            <div className="text-xs">
              <label htmlFor="ed-obs" className="block font-semibold mb-1">Ênfase / Observação</label>
              <input
                id="ed-obs"
                value={editing.x}
                onChange={e => setEditing({ ...editing, x: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg border"
                style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => {
                  onDeleteAlocacao(editing.id);
                  setEditing(null);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: 'var(--danger)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remover
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-3.5 py-1.5 rounded-lg text-xs border cursor-pointer"
                  style={{ borderColor: 'var(--line-2)' }}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const turmaFinal =
                      editing.per === 'OP' && (!editing.turma.trim() || /^OP\d*$/i.test(editing.turma.trim()))
                        ? gerarCodigoTurmaOptativa(
                            editing.prof,
                            state.docentes,
                            grade.filter(g => g.id !== editing.id),
                            editing.cod
                          )
                        : editing.turma;
                    onSaveAlocacao({
                      ...editing,
                      cod: toCodCompleto(editing.cod),
                      turma: turmaFinal
                    });
                    setEditing(null);
                  }}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold text-[#F3F8F1] cursor-pointer"
                  style={{ backgroundColor: 'var(--brand)' }}
                >
                  Salvar Alocação
                </button>
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* EDIT AFASTAMENTO MODAL */}
      {editingAf && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 modal-backdrop-enter"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-af-title"
          onClick={e => {
            if (e.target === e.currentTarget) setEditingAf(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border p-5 shadow-2xl space-y-3 text-xs modal-panel-enter"
            style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
          >
            <div className="flex items-center justify-between">
              <h3 id="edit-af-title" className="text-base font-semibold m-0">
                Editar Afastamento — {editingAf.professor}
              </h3>
              <button
                type="button"
                onClick={() => setEditingAf(null)}
                aria-label="Fechar"
                className="p-1 rounded-lg hover:bg-[var(--paper-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold mb-1">Ano</label>
                <input
                  value={editingAf.ano}
                  onChange={e => setEditingAf({ ...editingAf, ano: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Modalidade</label>
                <input
                  value={editingAf.modalidade}
                  onChange={e => setEditingAf({ ...editingAf, modalidade: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Início da Licença</label>
                <input
                  value={editingAf.inicio}
                  onChange={e => setEditingAf({ ...editingAf, inicio: e.target.value })}
                  placeholder="dd.mm.aaaa"
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Fim da Licença</label>
                <input
                  value={editingAf.fim}
                  onChange={e => setEditingAf({ ...editingAf, fim: e.target.value })}
                  placeholder="dd.mm.aaaa"
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Plenária</label>
                <input
                  value={editingAf.plenaria}
                  onChange={e => setEditingAf({ ...editingAf, plenaria: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingAf(null)}
                className="px-3 py-1.5 rounded-lg border cursor-pointer"
                style={{ borderColor: 'var(--line-2)' }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateAfastamento(editingAf);
                  setEditingAf(null);
                }}
                className="px-4 py-1.5 rounded-lg font-semibold text-[#F3F8F1] cursor-pointer"
                style={{ backgroundColor: 'var(--brand)' }}
              >
                Salvar Afastamento
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT DOCENTE MODAL */}
      {editingDocente && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 modal-backdrop-enter"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-doc-title"
          onClick={e => {
            if (e.target === e.currentTarget) setEditingDocente(null);
          }}
        >
          <div
            className="w-full max-w-lg rounded-2xl border p-5 shadow-2xl space-y-3 text-xs modal-panel-enter"
            style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
          >
            <div className="flex items-center justify-between">
              <h3 id="edit-doc-title" className="text-base font-semibold m-0">
                Editar Cadastro Docente
              </h3>
              <button
                type="button"
                onClick={() => setEditingDocente(null)}
                aria-label="Fechar"
                className="p-1 rounded-lg hover:bg-[var(--paper-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Nome Completo</label>
                <input
                  value={editingDocente.nome}
                  onChange={e => setEditingDocente({ ...editingDocente, nome: e.target.value.toUpperCase() })}
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Apelido na Grade</label>
                <input
                  value={editingDocente.apelido}
                  onChange={e => setEditingDocente({ ...editingDocente, apelido: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Nível / Carreira</label>
                <input
                  value={editingDocente.nivel || ''}
                  onChange={e => setEditingDocente({ ...editingDocente, nivel: e.target.value })}
                  placeholder="Ex.: Associado II, Titular"
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Vínculo</label>
                <select
                  value={editingDocente.tipo}
                  onChange={e => setEditingDocente({ ...editingDocente, tipo: e.target.value as VinculoDocente })}
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                >
                  <option value="Docente">Efetivo</option>
                  <option value="Substituto">Substituto</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">CH Máx. (opcional)</label>
                <input
                  value={editingDocente.chMax}
                  onChange={e => setEditingDocente({ ...editingDocente, chMax: e.target.value })}
                  placeholder="Ex.: 12"
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Cargo / Função</label>
                <input
                  value={editingDocente.cargo}
                  onChange={e => setEditingDocente({ ...editingDocente, cargo: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingDocente(null)}
                className="px-3 py-1.5 rounded-lg border cursor-pointer"
                style={{ borderColor: 'var(--line-2)' }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateDocente(editingDocente);
                  setEditingDocente(null);
                }}
                className="px-4 py-1.5 rounded-lg font-semibold text-[#F3F8F1] cursor-pointer"
                style={{ backgroundColor: 'var(--brand)' }}
              >
                Salvar Docente
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT DISCIPLINA CATALOGO MODAL */}
      {editingDisciplina && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 modal-backdrop-enter"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-disc-title"
          onClick={e => {
            if (e.target === e.currentTarget) setEditingDisciplina(null);
          }}
        >
          <div
            className="w-full max-w-lg rounded-2xl border p-5 shadow-2xl space-y-3 text-xs modal-panel-enter"
            style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
          >
            <div className="flex items-center justify-between">
              <h3 id="edit-disc-title" className="text-base font-semibold m-0">
                Catálogo de Disciplina (Código Completo)
              </h3>
              <button
                type="button"
                onClick={() => setEditingDisciplina(null)}
                aria-label="Fechar"
                className="p-1 rounded-lg hover:bg-[var(--paper-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold mb-1">Código Completo</label>
                <input
                  value={editingDisciplina.codigo}
                  onChange={e =>
                    setEditingDisciplina({
                      ...editingDisciplina,
                      codigo: e.target.value.toUpperCase(),
                      codCurto: toCodCurto(e.target.value)
                    })
                  }
                  placeholder="Ex.: SSN00298 ou EXT042"
                  className="w-full px-2.5 py-1.5 rounded-lg border font-mono"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Tipo</label>
                <select
                  value={editingDisciplina.tipo}
                  onChange={e =>
                    setEditingDisciplina({ ...editingDisciplina, tipo: e.target.value as TipoDisciplina })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                >
                  <option value="Obrigatoria">Obrigatória</option>
                  <option value="Optativa">Optativa</option>
                  <option value="Legado">Legado</option>
                  <option value="ext">Extensão</option>
                  <option value="ev">Evento EV</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Nome da Disciplina</label>
                <input
                  value={editingDisciplina.nome}
                  onChange={e => setEditingDisciplina({ ...editingDisciplina, nome: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Ênfase / Ementa curta</label>
                <input
                  value={editingDisciplina.enfase || ''}
                  onChange={e => setEditingDisciplina({ ...editingDisciplina, enfase: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingDisciplina(null)}
                className="px-3 py-1.5 rounded-lg border cursor-pointer"
                style={{ borderColor: 'var(--line-2)' }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const full = toCodCompleto(editingDisciplina.codigo);
                  onSaveDisciplinaCatalogo({
                    ...editingDisciplina,
                    codigo: full,
                    codCurto: toCodCurto(full)
                  });
                  setEditingDisciplina(null);
                }}
                className="px-4 py-1.5 rounded-lg font-semibold text-[#F3F8F1] cursor-pointer"
                style={{ backgroundColor: 'var(--brand)' }}
              >
                Salvar Disciplina
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT SALA / INFRAESTRUTURA MODAL */}
      {editingSala && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 modal-backdrop-enter"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-sala-title"
          onClick={e => {
            if (e.target === e.currentTarget) setEditingSala(null);
          }}
        >
          <div
            className="w-full max-w-lg rounded-2xl border p-5 shadow-2xl space-y-3 text-xs modal-panel-enter"
            style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
          >
            <div className="flex items-center justify-between">
              <h3 id="edit-sala-title" className="text-base font-semibold m-0">
                Cadastro de Sala &amp; Capacidade
              </h3>
              <button
                type="button"
                onClick={() => setEditingSala(null)}
                aria-label="Fechar"
                className="p-1 rounded-lg hover:bg-[var(--paper-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold mb-1">Sala / Local</label>
                <input
                  value={editingSala.data.nome}
                  onChange={e =>
                    setEditingSala({ ...editingSala, data: { ...editingSala.data, nome: e.target.value } })
                  }
                  placeholder="Ex.: 201 ou Espaço Avançado"
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Capacidade Estimada (lugares)</label>
                <input
                  type="number"
                  min={0}
                  max={300}
                  value={editingSala.data.capacidade ?? ''}
                  onChange={e =>
                    setEditingSala({
                      ...editingSala,
                      data: {
                        ...editingSala.data,
                        capacidade: e.target.value ? Number(e.target.value) : undefined
                      }
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border tabular-nums"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Bloco / Prédio</label>
                <input
                  value={editingSala.data.bloco}
                  onChange={e =>
                    setEditingSala({ ...editingSala, data: { ...editingSala.data, bloco: e.target.value } })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Infraestrutura &amp; Mobiliário</label>
                <input
                  value={editingSala.data.infraestrutura || ''}
                  onChange={e =>
                    setEditingSala({
                      ...editingSala,
                      data: { ...editingSala.data, infraestrutura: e.target.value }
                    })
                  }
                  placeholder="Ex.: 20 lugares cadeiras brancas (com mesas) e 60 cadeiras pretas"
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 col-span-2 pt-1">
                <label className="inline-flex items-center gap-1.5 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingSala.data.arCondicionado ?? !editingSala.data.semArCondicionado}
                    onChange={e =>
                      setEditingSala({
                        ...editingSala,
                        data: {
                          ...editingSala.data,
                          arCondicionado: e.target.checked,
                          semArCondicionado: !e.target.checked
                        }
                      })
                    }
                  />
                  Ar-condicionado (S)
                </label>
                <label className="inline-flex items-center gap-1.5 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingSala.data.ventiladores ?? true}
                    onChange={e =>
                      setEditingSala({
                        ...editingSala,
                        data: { ...editingSala.data, ventiladores: e.target.checked }
                      })
                    }
                  />
                  Ventiladores (S)
                </label>
                <label className="inline-flex items-center gap-1.5 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingSala.data.caixaSom)}
                    onChange={e =>
                      setEditingSala({
                        ...editingSala,
                        data: { ...editingSala.data, caixaSom: e.target.checked }
                      })
                    }
                  />
                  Caixa de som (S)
                </label>
                <label className="inline-flex items-center gap-1.5 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingSala.data.contingencialPos)}
                    onChange={e =>
                      setEditingSala({
                        ...editingSala,
                        data: { ...editingSala.data, contingencialPos: e.target.checked }
                      })
                    }
                  />
                  Contingencial Pós
                </label>
              </div>
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Datashow</label>
                <select
                  value={editingSala.data.datashow || 'N'}
                  onChange={e =>
                    setEditingSala({
                      ...editingSala,
                      data: {
                        ...editingSala.data,
                        datashow: e.target.value as 'SIM, C/HDMI' | 'SIM, S/HDMI' | 'N'
                      }
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                >
                  <option value="SIM, C/HDMI">SIM, C/HDMI</option>
                  <option value="SIM, S/HDMI">SIM, S/HDMI</option>
                  <option value="N">N (Não possui)</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingSala(null)}
                className="px-3 py-1.5 rounded-lg border cursor-pointer"
                style={{ borderColor: 'var(--line-2)' }}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!editingSala.data.nome.trim()}
                onClick={() => {
                  onSaveSala(editingSala.data, editingSala.originalNome);
                  setEditingSala(null);
                }}
                className="px-4 py-1.5 rounded-lg font-semibold text-[#F3F8F1] cursor-pointer disabled:opacity-45"
                style={{ backgroundColor: 'var(--brand)' }}
              >
                Salvar Sala
              </button>
            </div>
          </div>
        </div>
      )}

      {editingProjecao && onSaveProjecao && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 modal-backdrop-enter"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-proj-title"
          onClick={e => {
            if (e.target === e.currentTarget) setEditingProjecao(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border p-5 shadow-2xl space-y-3 text-xs modal-panel-enter"
            style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
          >
            <div className="flex items-center justify-between">
              <h3 id="edit-proj-title" className="text-sm font-semibold m-0">
                Ajustar Projeção — {editingProjecao.codigo}
              </h3>
              <button
                type="button"
                onClick={() => setEditingProjecao(null)}
                className="p-1 rounded-lg border cursor-pointer"
                style={{ borderColor: 'var(--line-1)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="font-medium" style={{ color: 'var(--ink-2)' }}>{editingProjecao.disciplina}</div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block font-semibold mb-1">Prev. Alunos</label>
                <input
                  type="number"
                  min={0}
                  max={300}
                  value={editingProjecao.previsaoTotal}
                  onChange={e => setEditingProjecao({ ...editingProjecao, previsaoTotal: Number(e.target.value) || 0 })}
                  className="w-full px-2 py-1.5 rounded-lg border tabular-nums"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Turmas Vesp.</label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={editingProjecao.turmasVespPrevistas}
                  onChange={e => setEditingProjecao({ ...editingProjecao, turmasVespPrevistas: Number(e.target.value) || 0 })}
                  className="w-full px-2 py-1.5 rounded-lg border tabular-nums"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Turmas Not.</label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={editingProjecao.turmasNotPrevistas}
                  onChange={e => setEditingProjecao({ ...editingProjecao, turmasNotPrevistas: Number(e.target.value) || 0 })}
                  className="w-full px-2 py-1.5 rounded-lg border tabular-nums"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingProjecao(null)}
                className="px-3 py-1.5 rounded-lg border cursor-pointer"
                style={{ borderColor: 'var(--line-2)' }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveProjecao(semestre, editingProjecao);
                  setEditingProjecao(null);
                }}
                className="px-4 py-1.5 rounded-lg font-semibold text-[#F3F8F1] cursor-pointer"
                style={{ backgroundColor: 'var(--brand)' }}
              >
                Salvar Projeção
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
