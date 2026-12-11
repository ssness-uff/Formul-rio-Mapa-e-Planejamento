import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CalendarPlus,
  CheckCircle2,
  ClipboardPaste,
  CopyPlus,
  Download,
  ExternalLink,
  FileText,
  GitCompare,
  ListChecks,
  Plus,
  Printer,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserRoundSearch,
  X,
  XCircle
} from 'lucide-react';
import { SortableTh } from './SortableTh';
import {
  buildSafeCsv,
  computeCoberturaObrigatorias,
  computeComparacaoSemestres,
  computeDemandaMapa,
  computeDossiePesquisaExtensao,
  computeGradeConflicts,
  construirGradeDoFormulario,
  getNomeDisciplinaGrade,
  groupDisciplinasMapa,
  simularGradePeloFormulario
} from '../domain/integration';
import {
  CARGO_FUNCAO_OPCOES,
  CARGOS_COM_ESPECIFICACAO,
  CARGOS_FORM_OPCOES,
  CARGOS_PRO_REITORIA,
  chaveNormalizada,
  encontrarDocenteCanonico,
  formatCargoCompleto,
  similaridadeNomes,
  sliceProgressive,
  sortRecords,
  toCodCompleto
} from '../domain/normalization';
import type {
  AlertaMapa,
  DisciplinaEscolhaRegistro,
  ExtensaoRegistro,
  IdentificacaoRegistro,
  LicencaRegistro,
  MapaSemestreData,
  OptativaInteresseRegistro,
  OrientacaoRegistro,
  PesquisaRegistro,
  PrintRequest,
  SugestaoRegistro,
  TurnoPreferencia,
  UnifiedPlatformState
} from '../domain/types';

export type MapaSubTab = 'dados' | 'pendencias' | 'alertas' | 'relatorios';
type DadoTab =
  | 'disciplinas'
  | 'identificacao'
  | 'optativas'
  | 'orientacao'
  | 'pesquisa'
  | 'extensao'
  | 'licencas'
  | 'sugestoes';

type Rel6Id =
  | 'alocacao'
  | 'cobertura'
  | 'orientacao'
  | 'dossie'
  | 'pesquisa'
  | 'extensao'
  | 'comparacao'
  | 'ata';

interface MapaProducaoViewProps {
  state: UnifiedPlatformState;
  semestre: string;
  alertas: AlertaMapa[];
  filterDocente: string;
  filterTurno: string;
  searchQuery: string;
  initialSubTab?: MapaSubTab;
  onValidateAlert: (chave: string) => void;
  onIgnoreAlert: (chave: string) => void;
  onConfirmDocente: (docenteId: string) => void;
  onUpdateState: (
    updater: (prev: UnifiedPlatformState) => UnifiedPlatformState,
    toastMsg?: string
  ) => void;
  onQuickPrint: (req: PrintRequest) => void;
  onToast: (msg: string, kind?: 'ok' | 'err' | 'info') => void;
}

const EMPTY_MAPA: MapaSemestreData = {
  identificacao: [],
  disciplinas: [],
  optativas: [],
  orientacao: [],
  pesquisa: [],
  extensao: [],
  licencas: [],
  sugestoes: [],
  validacoes: []
};

export const MapaProducaoView: React.FC<MapaProducaoViewProps> = ({
  state,
  semestre,
  alertas,
  filterDocente,
  filterTurno,
  searchQuery,
  initialSubTab = 'dados',
  onValidateAlert,
  onIgnoreAlert,
  onConfirmDocente,
  onUpdateState,
  onQuickPrint,
  onToast
}) => {
  const [subTab, setSubTab] = useState<MapaSubTab>(initialSubTab);
  const [dadoTab, setDadoTab] = useState<DadoTab>('disciplinas');
  const [rel6Tab, setRel6Tab] = useState<Rel6Id>('alocacao');
  const [chunkLimit, setChunkLimit] = useState<number>(25);

  const [compareMode, setCompareMode] = useState<boolean>(true);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [showImporter, setShowImporter] = useState<boolean>(false);
  const [importText, setImportText] = useState<string>('');
  const [pesqAnchor, setPesqAnchor] = useState<'nucleo' | 'pesquisadores' | 'linhas'>('nucleo');
  const [extOrder, setExtOrder] = useState<
    'tipo_projeto' | 'curso_primeiro' | 'titulo' | 'coordenacao'
  >('tipo_projeto');
  const [oriPrintModo, setOriPrintModo] = useState<'vagas' | 'indisp'>('vagas');
  const [agrupamentoDisc, setAgrupamentoDisc] = useState<
    'nenhum' | 'docente' | 'codigo' | 'disciplina'
  >('docente');
  const [showSimularGrade, setShowSimularGrade] = useState<boolean>(false);
  const [simTurno, setSimTurno] = useState<'V' | 'N'>('V');
  const [showNewRowModal, setShowNewRowModal] = useState<boolean>(false);
  const [newRowDoc, setNewRowDoc] = useState<string>('');
  const [newRowDocManual, setNewRowDocManual] = useState<boolean>(false);
  const [newRowCod, setNewRowCod] = useState<string>('SSN00298');
  const [newRowCodManual, setNewRowCodManual] = useState<boolean>(false);
  const [newRowDiscNome, setNewRowDiscNome] = useState<string>('');
  const [newRowTurno, setNewRowTurno] = useState<TurnoPreferencia>('Vespertino');
  const [sortCol, setSortCol] = useState<string>('docente');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const handleSort = (col: string) => {
    if (sortCol === col) {
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir('asc');
    }
  };

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (!showNewRowModal && !showSimularGrade) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (showNewRowModal) setShowNewRowModal(false);
      else if (showSimularGrade) setShowSimularGrade(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showNewRowModal, showSimularGrade]);

  useEffect(() => {
    setSelectedIds({});
    if (subTab === 'relatorios') {
      const relDefaultCol: Record<Rel6Id, string> = {
        alocacao: 'disciplina',
        cobertura: 'codigo',
        orientacao: 'docente',
        dossie: 'nucleo',
        pesquisa: 'nucleo',
        extensao: 'titulo',
        comparacao: 'indicador',
        ata: 'docente'
      };
      setSortCol(relDefaultCol[rel6Tab]);
    } else {
      setSortCol('docente');
    }
    setSortDir('asc');
  }, [dadoTab, rel6Tab, subTab, semestre]);

  const semComp = state.semestreComparacao || '2026.2';
  const mapa: MapaSemestreData = state.mapaPorSemestre[semestre] || EMPTY_MAPA;
  const mapaRef: MapaSemestreData = state.mapaPorSemestre[semComp] || EMPTY_MAPA;

  const matchFilters = (docente: string, extraText = '', turnoVal = '') => {
    if (filterDocente && chaveNormalizada(docente) !== chaveNormalizada(filterDocente)) {
      return false;
    }
    if (
      filterTurno &&
      turnoVal &&
      chaveNormalizada(turnoVal) !== chaveNormalizada(filterTurno) &&
      chaveNormalizada(turnoVal) !== 'ambas'
    ) {
      return false;
    }
    if (searchQuery) {
      const q = chaveNormalizada(searchQuery);
      const hay = chaveNormalizada(`${docente} ${extraText} ${turnoVal}`);
      if (!hay.includes(q)) return false;
    }
    return true;
  };

  const patchMapa = (
    fn: (cur: MapaSemestreData) => MapaSemestreData,
    campoAud: string,
    detalheAud: string,
    toastMsg?: string
  ) => {
    onUpdateState(
      prev => {
        const cur = prev.mapaPorSemestre[semestre] || EMPTY_MAPA;
        const nextMapa = fn(cur);
        return {
          ...prev,
          mapaPorSemestre: {
            ...prev.mapaPorSemestre,
            [semestre]: nextMapa
          },
          auditoria: [
            {
              id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              timestamp: new Date().toLocaleTimeString('pt-BR'),
              usuario: 'coordenacao.ssn@id.uff.br',
              aba: `Mapa ${semestre} · ${dadoTab}`,
              campo: campoAud,
              antigo: 'Edição na base unificada',
              novo: detalheAud,
              operacao: 'update' as const
            },
            ...prev.auditoria
          ].slice(0, 100)
        };
      },
      toastMsg
    );
  };

  const entregasStatus = useMemo(() => {
    const mapIdent = new Map(mapa.identificacao.map(i => [chaveNormalizada(i.docente), i]));
    const mapVal = new Map(mapa.validacoes.map(v => [chaveNormalizada(v.nome), v]));
    const base = state.docentes
      .filter(d => d.ativo)
      .filter(d => matchFilters(d.nome, `${d.apelido} ${d.cargo}`))
      .map(d => {
        const k = chaveNormalizada(d.nome);
        const envio = mapIdent.get(k);
        const val = mapVal.get(k);
        return {
          docente: d,
          status: envio ? 'Enviado' : val ? 'Validado manualmente' : 'Pendente',
          timestamp: envio?.timestamp || val?.dataValidacao || '—',
          cargo: envio?.cargo || val?.cargo || d.cargo || 'Não exercendo cargo',
          cargoFuncao: envio?.cargoFuncao || val?.cargoFuncao || '',
          cargoOutro: envio?.cargoOutro || val?.cargoOutro || '',
          licencaProxSem: envio?.licencaProxSem || '—'
        };
      });
    return sortRecords(
      base,
      item =>
        sortCol === 'status'
          ? item.status
          : sortCol === 'cargo'
          ? item.cargo
          : sortCol === 'timestamp'
          ? item.timestamp
          : item.docente.nome,
      sortDir
    );
  }, [state.docentes, mapa.identificacao, mapa.validacoes, filterDocente, searchQuery, sortCol, sortDir]);

  const entregasKpis = useMemo(() => {
    const ativos = state.docentes.filter(d => d.ativo);
    const respSet = new Set(mapa.identificacao.map(i => chaveNormalizada(i.docente)));
    const valSet = new Set(mapa.validacoes.map(v => chaveNormalizada(v.nome)));
    const respondentes = ativos.filter(d => respSet.has(chaveNormalizada(d.nome))).length;
    const validadosManuais = ativos.filter(
      d => !respSet.has(chaveNormalizada(d.nome)) && valSet.has(chaveNormalizada(d.nome))
    ).length;
    const pendentes = Math.max(0, ativos.length - respondentes - validadosManuais);
    const pctAdesao = ativos.length
      ? Math.round(((respondentes + validadosManuais) / ativos.length) * 100)
      : 0;
    const substitutos = state.docentes.filter(d => d.tipo === 'Substituto').length;
    const aguardandoConfirmacao = state.docentes.filter(d => !d.confirmado).length;
    const dispensas = mapa.disciplinas.filter(d => d.codDisciplina === 'DISPENSADO').length;
    const optativasSim = mapa.optativas.filter(
      o => o.confirmado === 'Sim' && !/não tenho interesse|nao tenho interesse/i.test(o.nucleo)
    ).length;
    const licencasAtivas = mapa.licencas.filter(
      l => !/^não tenho|^nao tenho/i.test(l.modalidade)
    ).length;
    return {
      respondentes,
      validadosManuais,
      pendentes,
      pctAdesao,
      substitutos,
      aguardandoConfirmacao,
      dispensas,
      optativasSim,
      licencasAtivas
    };
  }, [state.docentes, mapa]);

  const pendentesEntrega = entregasStatus.filter(e => e.status === 'Pendente');

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const selectedList = Object.keys(selectedIds).filter(id => selectedIds[id]);

  const openCreateRowModal = () => {
    const docDefault =
      filterDocente ||
      sortRecords(state.docentes.filter(d => d.ativo), d => d.nome, 'asc')[0]?.nome ||
      'DOCENTE A DEFINIR';
    const catDefault = state.catalogoDisciplinas[0];
    setNewRowDoc(docDefault);
    setNewRowDocManual(false);
    setNewRowCod(catDefault?.codigo || 'SSN00298');
    setNewRowCodManual(false);
    setNewRowDiscNome(catDefault?.nome || 'Fundamentos Históricos e Teórico-Metodológicos do Serviço Social I');
    setNewRowTurno('Vespertino');
    setShowNewRowModal(true);
  };

  const handleCreateRowConfirm = () => {
    const ts = new Date().toLocaleString('pt-BR');
    const docFinal = (newRowDoc || 'DOCENTE A DEFINIR').trim().toUpperCase();
    const codFinal = toCodCompleto(newRowCod || 'SSN00298');
    const catMatch = state.catalogoDisciplinas.find(
      c => toCodCompleto(c.codigo) === codFinal
    );
    const discFinal = newRowDiscNome.trim() || catMatch?.nome || 'Disciplina SSN';
    const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    patchMapa(
      cur => {
        if (dadoTab === 'disciplinas') {
          const item: DisciplinaEscolhaRegistro = {
            id: `disc-new-${uid}`,
            semestre,
            timestamp: ts,
            docente: docFinal,
            codDisciplina: codFinal,
            disciplina: discFinal,
            turno: newRowTurno
          };
          return { ...cur, disciplinas: [item, ...cur.disciplinas] };
        }
        if (dadoTab === 'optativas') {
          const item: OptativaInteresseRegistro = {
            id: `op-new-${uid}`,
            semestre,
            timestamp: ts,
            docente: docFinal,
            nucleo: 'Estado, Sociedade e Políticas Sociais',
            disciplinaProposta: discFinal || 'Tópicos Especiais em Política Social',
            turno: newRowTurno === 'Ambas' ? 'Noturno' : newRowTurno || 'Noturno',
            confirmado: 'Sim'
          };
          return { ...cur, optativas: [item, ...cur.optativas] };
        }
        if (dadoTab === 'orientacao') {
          const item: OrientacaoRegistro = {
            id: `or-new-${uid}`,
            semestre,
            timestamp: ts,
            docente: docFinal,
            vagasProximoPeriodo: '2',
            justificativa: '',
            orientandosAtuais: '2',
            temas: 'Questão Social e Direitos Humanos',
            orientandosPosGraduacao: '0'
          };
          return { ...cur, orientacao: [item, ...cur.orientacao] };
        }
        if (dadoTab === 'pesquisa') {
          const item: PesquisaRegistro = {
            id: `pq-new-${uid}`,
            semestre,
            timestamp: ts,
            docente: docFinal,
            tipoPesquisa: 'Grupo',
            nucleoGrupo: 'Núcleo / Grupo de Pesquisa SSN',
            pesquisadores: docFinal,
            docentesExternos: '—',
            linhasPesquisa: 'Linha de pesquisa departamental',
            possuiBolsistas: 'Não',
            tipoBolsa: '',
            qtdBolsistas: '0',
            nomesBolsistas: '',
            possuiNaoBolsistas: 'Não',
            qtdNaoBolsistas: '0'
          };
          return { ...cur, pesquisa: [item, ...cur.pesquisa] };
        }
        if (dadoTab === 'extensao') {
          const item: ExtensaoRegistro = {
            id: `ex-new-${uid}`,
            semestre,
            timestamp: ts,
            docente: docFinal,
            tipo: 'Projeto',
            tituloAcao: 'Nova Ação de Extensão SSN/UFF',
            coordenacao: docFinal,
            periodoAcao: semestre,
            docentesExternos: '—',
            possuiBolsistas: 'Não',
            tipoBolsa: ''
          };
          return { ...cur, extensao: [item, ...cur.extensao] };
        }
        if (dadoTab === 'licencas') {
          const item: LicencaRegistro = {
            id: `lc-new-${uid}`,
            semestre,
            timestamp: ts,
            docente: docFinal,
            modalidade: 'Licença Capacitação',
            ano: semestre.split('.')[0] || '2027'
          };
          return { ...cur, licencas: [item, ...cur.licencas] };
        }
        if (dadoTab === 'sugestoes') {
          const item: SugestaoRegistro = {
            id: `sg-new-${uid}`,
            semestre,
            timestamp: ts,
            docente: docFinal,
            sugestao: 'Sugestão registrada manualmente pela coordenação.'
          };
          return { ...cur, sugestoes: [item, ...cur.sugestoes] };
        }
        const item: IdentificacaoRegistro = {
          id: `id-new-${uid}`,
          semestre,
          timestamp: ts,
          docente: docFinal,
          nivel: 'Adjunto',
          cargo: 'Não exercendo cargo'
        };
        return { ...cur, identificacao: [item, ...cur.identificacao] };
      },
      'Criar linha',
      `Nova linha criada manualmente para ${docFinal} na aba ${dadoTab}`,
      `Linha adicionada em ${dadoTab} (${semestre}).`
    );
    setShowNewRowModal(false);
  };

  const handleGeneratePendingRows = () => {
    if (pendentesEntrega.length === 0) {
      onToast('Não há docentes pendentes para gerar linhas.', 'info');
      return;
    }
    const ts = new Date().toLocaleString('pt-BR');
    patchMapa(
      cur => {
        const novos: IdentificacaoRegistro[] = pendentesEntrega.map((p, idx) => ({
          id: `id-pend-${Date.now()}-${idx}`,
          semestre,
          timestamp: `${ts} (Pré-registro)`,
          docente: p.docente.nome,
          nivel: 'Efetivo SSN',
          cargo: p.docente.cargo || 'Não exercendo cargo',
          dispensadoChefia: false
        }));
        return {
          ...cur,
          identificacao: [...cur.identificacao, ...novos]
        };
      },
      'Linha p/ pendentes',
      `${pendentesEntrega.length} docente(s) pendente(s) pré-registrado(s)`,
      `${pendentesEntrega.length} linha(s) gerada(s) em Identificação para acompanhamento.`
    );
  };

  const handleDuplicateSelected = () => {
    if (selectedList.length === 0) return;
    const set = new Set(selectedList);
    const stamp = Date.now();
    patchMapa(
      cur => {
        const dup = <T extends { id: string }>(arr: T[]) => [
          ...arr,
          ...arr
            .filter(x => set.has(x.id))
            .map((x, idx) => ({ ...x, id: `${x.id}-dup-${stamp}-${idx}` }))
        ];
        return {
          ...cur,
          identificacao: dadoTab === 'identificacao' ? dup(cur.identificacao) : cur.identificacao,
          disciplinas: dadoTab === 'disciplinas' ? dup(cur.disciplinas) : cur.disciplinas,
          optativas: dadoTab === 'optativas' ? dup(cur.optativas) : cur.optativas,
          orientacao: dadoTab === 'orientacao' ? dup(cur.orientacao) : cur.orientacao,
          pesquisa: dadoTab === 'pesquisa' ? dup(cur.pesquisa) : cur.pesquisa,
          extensao: dadoTab === 'extensao' ? dup(cur.extensao) : cur.extensao,
          licencas: dadoTab === 'licencas' ? dup(cur.licencas) : cur.licencas,
          sugestoes: dadoTab === 'sugestoes' ? dup(cur.sugestoes) : cur.sugestoes
        };
      },
      'Duplicação em lote',
      `${selectedList.length} registro(s) duplicado(s) em ${dadoTab}`,
      `${selectedList.length} linha(s) duplicada(s).`
    );
    setSelectedIds({});
  };

  const handleDeleteSelected = () => {
    if (selectedList.length === 0) return;
    const set = new Set(selectedList);
    patchMapa(
      cur => {
        const drop = <T extends { id: string }>(arr: T[]) => arr.filter(x => !set.has(x.id));
        return {
          ...cur,
          identificacao: dadoTab === 'identificacao' ? drop(cur.identificacao) : cur.identificacao,
          disciplinas: dadoTab === 'disciplinas' ? drop(cur.disciplinas) : cur.disciplinas,
          optativas: dadoTab === 'optativas' ? drop(cur.optativas) : cur.optativas,
          orientacao: dadoTab === 'orientacao' ? drop(cur.orientacao) : cur.orientacao,
          pesquisa: dadoTab === 'pesquisa' ? drop(cur.pesquisa) : cur.pesquisa,
          extensao: dadoTab === 'extensao' ? drop(cur.extensao) : cur.extensao,
          licencas: dadoTab === 'licencas' ? drop(cur.licencas) : cur.licencas,
          sugestoes: dadoTab === 'sugestoes' ? drop(cur.sugestoes) : cur.sugestoes
        };
      },
      'Exclusão em lote',
      `${selectedList.length} registro(s) removido(s) de ${dadoTab}`,
      `${selectedList.length} linha(s) removida(s).`
    );
    setSelectedIds({});
  };

  const handleSwapExtTypeSelected = () => {
    if (dadoTab !== 'extensao' || selectedList.length === 0) return;
    const set = new Set(selectedList);
    const cycle: Record<'Projeto' | 'Programa' | 'Curso', 'Projeto' | 'Programa' | 'Curso'> = {
      Projeto: 'Programa',
      Programa: 'Curso',
      Curso: 'Projeto'
    };
    patchMapa(
      cur => ({
        ...cur,
        extensao: cur.extensao.map(ex => (set.has(ex.id) ? { ...ex, tipo: cycle[ex.tipo] } : ex))
      }),
      'Trocar Tipo Extensão',
      `Tipo alternado em ${selectedList.length} ação(ões)`,
      'Tipo de extensão rotacionado (Projeto → Programa → Curso).'
    );
  };

  const handleSmartPasteImport = () => {
    const lines = importText
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      onToast('Cole linhas separadas por Tab ou ";" antes de importar.', 'err');
      return;
    }
    const ts = new Date().toLocaleString('pt-BR');
    const parsedDiscs: DisciplinaEscolhaRegistro[] = lines.map((line, i) => {
      const cols = line.split(/\t|;/).map(c => c.trim());
      const canon = encontrarDocenteCanonico(cols[0] || '', state.docentes);
      const docName = canon ? canon.nome : (cols[0] || 'DOCENTE IMPORTADO').toUpperCase();
      const cod = toCodCompleto(cols[1] || 'SSN00298');
      const catMatch = state.catalogoDisciplinas.find(
        c => toCodCompleto(c.codigo) === cod
      );
      const turnoRaw = (cols[3] || cols[2] || 'Vespertino') as TurnoPreferencia;
      return {
        id: `disc-imp-${Date.now()}-${i}`,
        semestre,
        timestamp: `${ts} (Importado)`,
        docente: docName,
        codDisciplina: cod,
        disciplina: catMatch?.nome || cols[2] || 'Disciplina SSN',
        turno:
          turnoRaw === 'Vespertino' || turnoRaw === 'Noturno' || turnoRaw === 'Ambas'
            ? turnoRaw
            : 'Vespertino'
      };
    });

    patchMapa(
      cur => ({
        ...cur,
        disciplinas: [...parsedDiscs, ...cur.disciplinas]
      }),
      'Importador Inteligente Ctrl+V',
      `${parsedDiscs.length} escolha(s) importada(s) para ${semestre}`,
      `${parsedDiscs.length} linha(s) importada(s) diretamente na aba Disciplinas (${semestre}).`
    );
    setImportText('');
    setShowImporter(false);
  };

  const handleValidateManualEntrega = (docenteNome: string, cargo: string) => {
    const ts = new Date().toLocaleDateString('pt-BR');
    onUpdateState(
      prev => {
        const cur = prev.mapaPorSemestre[semestre] || EMPTY_MAPA;
        return {
          ...prev,
          mapaPorSemestre: {
            ...prev.mapaPorSemestre,
            [semestre]: {
              ...cur,
              validacoes: [
                ...cur.validacoes.filter(
                  v => chaveNormalizada(v.nome) !== chaveNormalizada(docenteNome)
                ),
                {
                  nome: docenteNome,
                  semestre,
                  dataValidacao: ts,
                  cargo
                }
              ]
            }
          },
          auditoria: [
            {
              id: `aud-valm-${Date.now()}`,
              timestamp: new Date().toLocaleTimeString('pt-BR'),
              usuario: 'coordenacao.ssn@id.uff.br',
              aba: `Entregas ${semestre}`,
              campo: docenteNome,
              antigo: 'Pendente',
              novo: `Validado manualmente (${ts})`,
              operacao: 'manual_validation' as const
            },
            ...prev.auditoria
          ].slice(0, 100)
        };
      },
      `Entrega de ${docenteNome} validada manualmente.`
    );
  };

  const handleRevertManualEntrega = (docenteNome: string) => {
    onUpdateState(
      prev => {
        const cur = prev.mapaPorSemestre[semestre] || EMPTY_MAPA;
        return {
          ...prev,
          mapaPorSemestre: {
            ...prev.mapaPorSemestre,
            [semestre]: {
              ...cur,
              validacoes: cur.validacoes.filter(
                v => chaveNormalizada(v.nome) !== chaveNormalizada(docenteNome)
              )
            }
          },
          auditoria: [
            {
              id: `aud-valrev-${Date.now()}`,
              timestamp: new Date().toLocaleTimeString('pt-BR'),
              usuario: 'coordenacao.ssn@id.uff.br',
              aba: `Entregas ${semestre}`,
              campo: docenteNome,
              antigo: 'Validado manualmente',
              novo: 'Revertido para Pendente',
              operacao: 'manual_validation' as const
            },
            ...prev.auditoria
          ].slice(0, 100)
        };
      },
      `Validação manual de ${docenteNome} revertida.`
    );
  };

  const handleUpdateCargoValidacao = (
    docenteNome: string,
    cargo: string,
    cargoFuncao?: string,
    cargoOutro?: string
  ) => {
    onUpdateState(
      prev => {
        const cur = prev.mapaPorSemestre[semestre] || EMPTY_MAPA;
        const kDoc = chaveNormalizada(docenteNome);
        const old = cur.validacoes.find(v => chaveNormalizada(v.nome) === kDoc);
        const cargoLabel = formatCargoCompleto(cargo, cargoFuncao, cargoOutro);
        return {
          ...prev,
          mapaPorSemestre: {
            ...prev.mapaPorSemestre,
            [semestre]: {
              ...cur,
              validacoes: cur.validacoes.map(v =>
                chaveNormalizada(v.nome) === kDoc
                  ? { ...v, cargo, cargoFuncao: cargoFuncao || '', cargoOutro: cargoOutro || '' }
                  : v
              )
            }
          },
          auditoria: [
            {
              id: `aud-valc-${Date.now()}`,
              timestamp: new Date().toLocaleTimeString('pt-BR'),
              usuario: 'coordenacao.ssn@id.uff.br',
              aba: `Entregas ${semestre}`,
              campo: `${docenteNome} · Cargo (Validação)`,
              antigo: old ? formatCargoCompleto(old.cargo, old.cargoFuncao, old.cargoOutro) : '—',
              novo: cargoLabel,
              operacao: 'manual_validation' as const
            },
            ...prev.auditoria
          ].slice(0, 100)
        };
      },
      `Cargo de ${docenteNome} atualizado na validação.`
    );
  };

  const handleAddGrupoVisualPesquisa = (titulo: string, titulos: string[]) => {
    const cleanTitulos = Array.from(new Set(titulos.map(t => t.trim()).filter(Boolean)));
    if (cleanTitulos.length < 2) return;
    onUpdateState(
      prev => ({
        ...prev,
        gruposVisuaisPesquisa: [
          ...(prev.gruposVisuaisPesquisa || []),
          { id: `gvp-${Date.now()}`, titulo, titulos: cleanTitulos }
        ],
        auditoria: [
          {
            id: `aud-gvp-${Date.now()}`,
            timestamp: new Date().toLocaleTimeString('pt-BR'),
            usuario: 'coordenacao.ssn@id.uff.br',
            aba: `Pesquisa ${semestre}`,
            campo: 'Agrupamento visual de núcleo',
            antigo: `${cleanTitulos.length} grafias separadas`,
            novo: titulo,
            operacao: 'update' as const
          },
          ...prev.auditoria
        ].slice(0, 100)
      }),
      `Núcleos agrupados visualmente como "${titulo}".`
    );
  };

  const handleRemoveGrupoVisualPesquisa = (groupId: string) => {
    onUpdateState(
      prev => ({
        ...prev,
        gruposVisuaisPesquisa: (prev.gruposVisuaisPesquisa || []).filter(g => g.id !== groupId)
      }),
      'Agrupamento visual de Pesquisa desfeito.'
    );
  };

  const handleIncludeCodeInCatalog = (codigoRaw: string, alertaChave: string) => {
    const codCompleto = toCodCompleto(codigoRaw);
    if (!codCompleto) return;
    onUpdateState(
      prev => {
        const exists = prev.catalogoDisciplinas.some(
          c => toCodCompleto(c.codigo) === codCompleto
        );
        const matchDisc = (prev.mapaPorSemestre[semestre]?.disciplinas || []).find(
          d => toCodCompleto(d.codDisciplina) === codCompleto
        );
        const nomeDisc = matchDisc?.disciplina || `Disciplina ${codCompleto}`;
        return {
          ...prev,
          catalogoDisciplinas: exists
            ? prev.catalogoDisciplinas
            : [
                ...prev.catalogoDisciplinas,
                {
                  codigo: codCompleto,
                  codCurto: codCompleto.replace(/^SSN0*/i, '') || codCompleto,
                  nome: nomeDisc,
                  tipo: 'Obrigatoria',
                  fixa: false
                }
              ],
          alertasResolvidos: { ...prev.alertasResolvidos, [alertaChave]: 'validado' },
          auditoria: [
            {
              id: `aud-cat-${Date.now()}`,
              timestamp: new Date().toLocaleTimeString('pt-BR'),
              usuario: 'coordenacao.ssn@id.uff.br',
              aba: 'Catálogo Disciplinas',
              campo: codCompleto,
              antigo: 'Ausente do catálogo',
              novo: `Incluída (${nomeDisc})`,
              operacao: 'insert' as const
            },
            ...prev.auditoria
          ].slice(0, 100)
        };
      },
      `Código ${codCompleto} incluído no Catálogo Oficial.`
    );
  };

  const exportCsvCurrent = () => {
    let headers: string[] = [];
    let rows: Array<Array<unknown>> = [];

    if (dadoTab === 'disciplinas') {
      headers = ['Semestre', 'Docente', 'Código', 'Disciplina', 'Turno'];
      const filtered = sortRecords(
        mapa.disciplinas.filter(r =>
          matchFilters(r.docente, `${r.codDisciplina} ${r.disciplina}`, r.turno)
        ),
        r =>
          sortCol === 'codDisciplina'
            ? r.codDisciplina
            : sortCol === 'disciplina'
            ? r.disciplina
            : sortCol === 'turno'
            ? r.turno
            : r.docente,
        sortDir
      );
      rows = filtered.map(r => [r.semestre, r.docente, r.codDisciplina, r.disciplina, r.turno]);
    } else if (dadoTab === 'identificacao') {
      headers = ['Semestre', 'Docente', 'Nível', 'Cargo', 'Licença Próx. Sem.', 'Dispensado'];
      const filtered = sortRecords(
        mapa.identificacao.filter(r =>
          matchFilters(r.docente, `${r.nivel} ${formatCargoCompleto(r.cargo, r.cargoFuncao, r.cargoOutro)}`)
        ),
        r => (sortCol === 'nivel' ? r.nivel : sortCol === 'cargo' ? r.cargo : r.docente),
        sortDir
      );
      rows = filtered.map(r => [
        r.semestre,
        r.docente,
        r.nivel,
        formatCargoCompleto(r.cargo, r.cargoFuncao, r.cargoOutro),
        r.licencaProxSem || 'Não',
        r.dispensadoChefia ? 'Sim' : 'Não'
      ]);
    } else if (dadoTab === 'optativas') {
      headers = ['Semestre', 'Docente', 'Núcleo', 'Disciplina Proposta', 'Turno', 'Ciência'];
      const filtered = sortRecords(
        mapa.optativas.filter(r =>
          matchFilters(r.docente, `${r.nucleo} ${r.disciplinaProposta}`, r.turno)
        ),
        r =>
          sortCol === 'nucleo'
            ? r.nucleo
            : sortCol === 'disciplinaProposta'
            ? r.disciplinaProposta
            : sortCol === 'turno'
            ? r.turno
            : r.docente,
        sortDir
      );
      rows = filtered.map(r => [r.semestre, r.docente, r.nucleo, r.disciplinaProposta, r.turno, r.confirmado]);
    } else if (dadoTab === 'orientacao') {
      headers = ['Semestre', 'Docente', 'Vagas Próx', 'Grad Atual', 'Pós Atual', 'Temas'];
      const filtered = sortRecords(
        mapa.orientacao.filter(r => matchFilters(r.docente, r.temas)),
        r => (sortCol === 'vagas' ? r.vagasProximoPeriodo : r.docente),
        sortDir
      );
      rows = filtered.map(r => [
        r.semestre,
        r.docente,
        r.vagasProximoPeriodo,
        r.orientandosAtuais,
        r.orientandosPosGraduacao,
        r.temas || r.justificativa
      ]);
    } else if (dadoTab === 'pesquisa') {
      headers = [
        'Semestre',
        'Docente',
        'Tipo',
        'Núcleo / Projeto',
        'Pesquisadores',
        'Linhas',
        'Bolsas',
        'Qtd Bolsistas',
        'Nomes Bolsistas (<=100c)',
        'Não Bolsistas'
      ];
      const filtered = sortRecords(
        mapa.pesquisa.filter(r => matchFilters(r.docente, `${r.nucleoGrupo} ${r.linhasPesquisa} ${r.nomesBolsistas || ''}`)),
        r => (sortCol === 'nucleo' ? r.nucleoGrupo : sortCol === 'linhas' ? r.linhasPesquisa : r.docente),
        sortDir
      );
      rows = filtered.map(r => [
        r.semestre,
        r.docente,
        r.tipoPesquisa || 'Grupo',
        r.nucleoGrupo,
        r.pesquisadores,
        r.linhasPesquisa,
        `${r.possuiBolsistas} ${r.tipoBolsa}`,
        r.qtdBolsistas || '0',
        (r.nomesBolsistas || '').slice(0, 100),
        `${r.possuiNaoBolsistas || 'Não'} (${r.qtdNaoBolsistas || '0'})`
      ]);
    } else if (dadoTab === 'extensao') {
      headers = ['Semestre', 'Docente', 'Tipo', 'Título', 'Coordenação', 'Período', 'Bolsas'];
      const filtered = sortRecords(
        mapa.extensao.filter(r => matchFilters(r.docente, `${r.tipo} ${r.tituloAcao}`)),
        r => (sortCol === 'tipo' ? r.tipo : sortCol === 'titulo' ? r.tituloAcao : r.docente),
        sortDir
      );
      rows = filtered.map(r => [
        r.semestre,
        r.docente,
        r.tipo,
        r.tituloAcao,
        r.coordenacao,
        r.periodoAcao,
        `${r.possuiBolsistas} ${r.tipoBolsa}`
      ]);
    } else if (dadoTab === 'licencas') {
      headers = ['Semestre', 'Docente', 'Modalidade', 'Ano', 'Especificação'];
      const filtered = sortRecords(
        mapa.licencas.filter(r => matchFilters(r.docente, `${r.modalidade} ${r.ano}`)),
        r => (sortCol === 'modalidade' ? r.modalidade : sortCol === 'ano' ? r.ano : r.docente),
        sortDir
      );
      rows = filtered.map(r => [r.semestre, r.docente, r.modalidade, r.ano, r.especificacaoOutro || '']);
    } else {
      headers = ['Semestre', 'Docente', 'Sugestão'];
      rows = sortRecords(mapa.sugestoes, r => r.docente, sortDir).map(r => [r.semestre, r.docente, r.sugestao]);
    }

    const csv = buildSafeCsv(headers, rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mapa_${dadoTab}_${semestre}_sem_pii.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`CSV "${dadoTab}" exportado com proteção anti-fórmula e sem PII.`, 'ok');
  };

  const dadoTabLabelPrintMap: Record<DadoTab, string> = {
    disciplinas: 'Disciplinas',
    identificacao: 'Identificacao',
    optativas: 'Optativas',
    orientacao: 'Orientacao',
    pesquisa: 'Pesquisa',
    extensao: 'Extensao',
    licencas: 'Licencas',
    sugestoes: 'Sugestoes'
  };

  const dadoTabs: Array<{ id: DadoTab; label: string; count: number }> = [
    { id: 'disciplinas', label: 'Disciplinas', count: mapa.disciplinas.length },
    { id: 'identificacao', label: 'Identificação', count: mapa.identificacao.length },
    { id: 'optativas', label: 'Optativas', count: mapa.optativas.length },
    { id: 'orientacao', label: 'Orientação', count: mapa.orientacao.length },
    { id: 'pesquisa', label: 'Pesquisa', count: mapa.pesquisa.length },
    { id: 'extensao', label: 'Extensão', count: mapa.extensao.length },
    { id: 'licencas', label: 'Licenças', count: mapa.licencas.length },
    { id: 'sugestoes', label: 'Sugestões', count: mapa.sugestoes.length }
  ];

  const getPrevRefText = (docente: string): string | null => {
    if (!compareMode || !semComp || semComp === semestre) return null;
    const k = chaveNormalizada(docente);
    if (dadoTab === 'disciplinas') {
      const prevs = mapaRef.disciplinas.filter(d => chaveNormalizada(d.docente) === k);
      return prevs.length
        ? `${semComp}: ${prevs.map(p => `${p.codDisciplina} (${p.turno})`).join(' · ')}`
        : `${semComp}: sem registro`;
    }
    if (dadoTab === 'orientacao') {
      const prev = mapaRef.orientacao.find(o => chaveNormalizada(o.docente) === k);
      return prev ? `${semComp}: ${prev.vagasProximoPeriodo} vaga(s)` : null;
    }
    if (dadoTab === 'optativas') {
      const prev = mapaRef.optativas.find(o => chaveNormalizada(o.docente) === k);
      return prev ? `${semComp}: ${prev.disciplinaProposta || prev.nucleo}` : null;
    }
    if (dadoTab === 'licencas') {
      const prev = mapaRef.licencas.find(l => chaveNormalizada(l.docente) === k);
      return prev ? `${semComp}: ${prev.modalidade}` : null;
    }
    return null;
  };

  const sortedDocentesDb = useMemo(
    () => sortRecords(state.docentes.filter(d => d.ativo), d => d.nome, 'asc'),
    [state.docentes]
  );
  const sortedCatalogoDb = useMemo(
    () => sortRecords(state.catalogoDisciplinas, c => c.codigo, 'asc'),
    [state.catalogoDisciplinas]
  );

  const renderDadosTable = () => {
    if (dadoTab === 'disciplinas') {
      const filtered = mapa.disciplinas.filter(
        r =>
          !['SSN00303', 'SSN00304', 'SSN00305'].includes(toCodCompleto(r.codDisciplina)) &&
          matchFilters(r.docente, `${r.codDisciplina} ${r.disciplina}`, r.turno)
      );
      const list = sortRecords(
        filtered,
        r =>
          sortCol === 'codDisciplina'
            ? r.codDisciplina
            : sortCol === 'disciplina'
            ? r.disciplina
            : sortCol === 'turno'
            ? r.turno
            : r.docente,
        sortDir
      );
      const grouped = groupDisciplinasMapa(list, agrupamentoDisc);
      const isGrouped = agrupamentoDisc !== 'nenhum';
      const pagedGroups = isGrouped ? sliceProgressive(grouped, chunkLimit) : null;
      const pagedRows = !isGrouped ? sliceProgressive(list, chunkLimit) : null;
      const hasMore = pagedGroups ? pagedGroups.hasMore : Boolean(pagedRows?.hasMore);
      const remaining = pagedGroups ? pagedGroups.remaining : (pagedRows?.remaining || 0);

      const renderCodigoCell = (r: (typeof list)[number]) => (
        <input
          aria-label={`Código de ${r.docente}`}
          list="mapa-dl-codigos"
          value={r.codDisciplina}
          onChange={e => {
            const val = e.target.value.toUpperCase();
            const cat = state.catalogoDisciplinas.find(
              c => toCodCompleto(c.codigo) === toCodCompleto(val)
            );
            patchMapa(
              cur => ({
                ...cur,
                disciplinas: cur.disciplinas.map(x =>
                  x.id === r.id
                    ? {
                        ...x,
                        codDisciplina: val,
                        disciplina: cat ? cat.nome : x.disciplina
                      }
                    : x
                )
              }),
              `${r.docente} · Código`,
              `${r.codDisciplina} → ${val}`
            );
          }}
          className="w-28 px-2 py-1 rounded border font-mono text-[11px] tabular-nums"
          style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
        />
      );

      const renderTurnoCell = (r: (typeof list)[number]) => (
        <div className="space-y-1">
          <select
            aria-label={`Turno de ${r.docente} ${r.codDisciplina}`}
            value={r.turno}
            onChange={e => {
              const nextTurno = e.target.value as TurnoPreferencia;
              patchMapa(
                cur => ({
                  ...cur,
                  disciplinas: cur.disciplinas.map(x =>
                    x.id === r.id ? { ...x, turno: nextTurno } : x
                  )
                }),
                `${r.docente} · Turno`,
                `${r.turno} → ${nextTurno}`
              );
            }}
            className="px-2 py-1 rounded border text-[11px] font-semibold"
            style={{ backgroundColor: 'var(--brand-soft)', borderColor: 'var(--line-1)', color: 'var(--brand-text)' }}
          >
            <option value="Vespertino">Vespertino</option>
            <option value="Noturno">Noturno</option>
            <option value="Ambas">Ambas</option>
            <option value="—">—</option>
          </select>
          {(r.diasPreferenciais?.length || r.criterioComissao) && (
            <div className="text-[10px]" style={{ color: 'var(--ink-3)' }}>
              {r.criterioComissao
                ? 'A critério da Comissão'
                : `Dias: ${r.diasPreferenciais?.join(', ')}`}
            </div>
          )}
        </div>
      );

      const renderFichaBtn = (docNome: string) => (
        <button
          type="button"
          onClick={() => onQuickPrint({ mode: 'resumo_docente', docenteNome: docNome })}
          title="Imprimir resumo individual do docente"
          className="inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] cursor-pointer"
          style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
        >
          <UserRoundSearch className="w-3 h-3" />
          Ficha
        </button>
      );

      return (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span style={{ color: 'var(--ink-3)' }}>
              Agrupamento unificado na própria tabela de edição, sem repetir nomes quando há duas ou mais disciplinas.
            </span>
            <div className="flex items-center gap-2">
              <label htmlFor="mapa-disc-agrup" className="font-semibold" style={{ color: 'var(--ink-2)' }}>
                Agrupar:
              </label>
              <select
                id="mapa-disc-agrup"
                aria-label="Agrupar lista de disciplinas"
                value={agrupamentoDisc}
                onChange={e =>
                  setAgrupamentoDisc(
                    e.target.value as 'nenhum' | 'docente' | 'codigo' | 'disciplina'
                  )
                }
                className="px-2.5 py-1 rounded border text-xs font-medium"
                style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
              >
                <option value="docente">Por Nome do Docente (Unificado)</option>
                <option value="codigo">Por Código (SSN00...)</option>
                <option value="disciplina">Por Disciplina</option>
                <option value="nenhum">Sem agrupar (linha a linha)</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                  <th className="py-2 px-2 w-8 text-center">Sel</th>
                  <SortableTh label="Docente" colKey="docente" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="Código (Editável)" colKey="codDisciplina" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="Disciplina" colKey="disciplina" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="Turno &amp; Dias" colKey="turno" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <th className="py-2 px-3 text-right">Ficha</th>
                </tr>
              </thead>
              <tbody>
                {isGrouped && pagedGroups
                  ? pagedGroups.visible.flatMap((gr, grpIdx) => {
                      const span = gr.registros.length;
                      return gr.registros.map((r, subIdx) => {
                        const isFirst = subIdx === 0;
                        const rowBorderStyle = isFirst
                          ? { borderTop: grpIdx === 0 ? 'none' : '1.5px solid var(--line-2)' }
                          : { borderTop: '1px dashed var(--line-1)' };
                        const refTxt = getPrevRefText(r.docente);

                        return (
                          <tr key={r.id} style={rowBorderStyle}>
                            <td className="py-2 px-2 text-center align-middle">
                              <input
                                type="checkbox"
                                aria-label={`Selecionar linha ${r.docente} ${r.codDisciplina}`}
                                checked={Boolean(selectedIds[r.id])}
                                onChange={() => toggleSelect(r.id)}
                              />
                            </td>

                            {agrupamentoDisc === 'docente' ? (
                              isFirst ? (
                                <td
                                  rowSpan={span}
                                  className="py-2.5 px-3 font-medium align-top"
                                  style={{
                                    color: 'var(--ink-0)',
                                    borderRight: '1px solid var(--line-1)',
                                    backgroundColor: span > 1 ? 'var(--paper-0)' : undefined
                                  }}
                                >
                                  <div className="flex flex-wrap items-baseline gap-1.5">
                                    <span>{r.docente}</span>
                                    {span > 1 && (
                                      <span className="text-[10.5px] font-normal tabular-nums" style={{ color: 'var(--brand-text)' }}>
                                        ({span} escolhas)
                                      </span>
                                    )}
                                  </div>
                                  {refTxt && (
                                    <div className="text-[10px] font-normal mt-0.5" style={{ color: 'var(--ink-3)' }}>
                                      {refTxt}
                                    </div>
                                  )}
                                </td>
                              ) : null
                            ) : (
                              <td className="py-2 px-3 font-medium" style={{ color: 'var(--ink-0)' }}>
                                <div>{r.docente}</div>
                                {refTxt && (
                                  <div className="text-[10px] font-normal mt-0.5" style={{ color: 'var(--ink-3)' }}>
                                    {refTxt}
                                  </div>
                                )}
                              </td>
                            )}

                            {agrupamentoDisc === 'codigo' ? (
                              isFirst ? (
                                <td
                                  rowSpan={span}
                                  className="py-2.5 px-3 align-top font-mono font-semibold tabular-nums"
                                  style={{ borderRight: '1px solid var(--line-1)' }}
                                >
                                  <div>{toCodCompleto(r.codDisciplina)}</div>
                                  <div className="text-[10px] font-sans font-normal mt-0.5" style={{ color: 'var(--ink-3)' }}>
                                    {span} docente(s)
                                  </div>
                                </td>
                              ) : null
                            ) : (
                              <td className="py-2 px-3">{renderCodigoCell(r)}</td>
                            )}

                            {agrupamentoDisc === 'disciplina' ? (
                              isFirst ? (
                                <td
                                  rowSpan={span}
                                  className="py-2.5 px-3 align-top font-medium"
                                  style={{ borderRight: '1px solid var(--line-1)' }}
                                >
                                  <div>{r.disciplina}</div>
                                  <div className="text-[10px] font-normal mt-0.5 tabular-nums" style={{ color: 'var(--ink-3)' }}>
                                    {span} escolha(s)
                                  </div>
                                </td>
                              ) : null
                            ) : (
                              <td className="py-2 px-3">{r.disciplina}</td>
                            )}

                            <td className="py-2 px-3">{renderTurnoCell(r)}</td>

                            {agrupamentoDisc === 'docente' ? (
                              isFirst ? (
                                <td rowSpan={span} className="py-2.5 px-3 text-right align-top">
                                  {renderFichaBtn(r.docente)}
                                </td>
                              ) : null
                            ) : (
                              <td className="py-2 px-3 text-right">{renderFichaBtn(r.docente)}</td>
                            )}
                          </tr>
                        );
                      });
                    })
                  : (pagedRows?.visible || []).map(r => {
                      const refTxt = getPrevRefText(r.docente);
                      return (
                        <tr key={r.id} style={{ borderTop: '1px solid var(--line-1)' }}>
                          <td className="py-2 px-2 text-center">
                            <input
                              type="checkbox"
                              aria-label={`Selecionar linha ${r.docente} ${r.codDisciplina}`}
                              checked={Boolean(selectedIds[r.id])}
                              onChange={() => toggleSelect(r.id)}
                            />
                          </td>
                          <td className="py-2 px-3 font-medium" style={{ color: 'var(--ink-0)' }}>
                            <div>{r.docente}</div>
                            {refTxt && (
                              <div className="text-[10px] font-normal mt-0.5" style={{ color: 'var(--ink-3)' }}>
                                {refTxt}
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-3">{renderCodigoCell(r)}</td>
                          <td className="py-2 px-3">{r.disciplina}</td>
                          <td className="py-2 px-3">{renderTurnoCell(r)}</td>
                          <td className="py-2 px-3 text-right">{renderFichaBtn(r.docente)}</td>
                        </tr>
                      );
                    })}
                <tr className="total-row-gold">
                  <td colSpan={4} className="py-2 px-3">
                    Totais (Disciplinas {semestre}) ·{' '}
                    {new Set(list.map(x => x.docente)).size} docente(s) listado(s)
                  </td>
                  <td colSpan={2} className="py-2 px-3 text-right tabular-nums">
                    {list.length} registro(s)
                  </td>
                </tr>
              </tbody>
            </table>
            <datalist id="mapa-dl-codigos">
              {sortedCatalogoDb.map(c => (
                <option key={c.codigo} value={c.codigo}>
                  {c.nome}
                </option>
              ))}
            </datalist>
          </div>
          {hasMore && (
            <div className="mt-3 text-center">
              <button
                type="button"
                onClick={() => setChunkLimit(c => c + 25)}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--line-2)' }}
              >
                Carregar mais {isGrouped ? 'grupos' : 'registros'} ({remaining} restantes)
              </button>
            </div>
          )}
        </div>
      );
    }

    if (dadoTab === 'identificacao') {
      const filtered = mapa.identificacao.filter(r =>
        matchFilters(
          r.docente,
          `${r.nivel} ${formatCargoCompleto(r.cargo, r.cargoFuncao, r.cargoOutro)} ${r.licencaProxSem || ''}`
        )
      );
      const list = sortRecords(
        filtered,
        r =>
          sortCol === 'nivel'
            ? r.nivel
            : sortCol === 'cargo'
            ? r.cargo
            : sortCol === 'licencaProxSem'
            ? r.licencaProxSem || ''
            : sortCol === 'timestamp'
            ? r.timestamp
            : r.docente,
        sortDir
      );
      return (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                <th className="py-2 px-2 w-8 text-center">Sel</th>
                <SortableTh label="Docente (Sem E-mail/SIAPE)" colKey="docente" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <SortableTh label="Nível" colKey="nivel" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <SortableTh label="Cargo / Chefia (Editável)" colKey="cargo" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <SortableTh label="Licença Próx. Sem." colKey="licencaProxSem" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <SortableTh label="Enviado em" colKey="timestamp" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <th className="py-2 px-3 text-right">Ficha</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
              {list.map(r => {
                const isProReitoria = CARGOS_PRO_REITORIA.includes(r.cargo);
                const isComEspec = CARGOS_COM_ESPECIFICACAO.includes(r.cargo);
                const cargoInList = CARGOS_FORM_OPCOES.includes(r.cargo);
                return (
                  <tr key={r.id}>
                    <td className="py-2 px-2 text-center">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedIds[r.id])}
                        onChange={() => toggleSelect(r.id)}
                      />
                    </td>
                    <td className="py-2 px-3 font-medium">
                      <div>{r.docente}</div>
                      {r.dispensadoChefia && (
                        <span
                          className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold"
                          style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-text)' }}
                        >
                          Dispensado em Disciplinas
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3">{r.nivel}</td>
                    <td className="py-2 px-3 space-y-1">
                      <select
                        aria-label={`Cargo de ${r.docente}`}
                        value={r.cargo}
                        onChange={e => {
                          const v = e.target.value;
                          patchMapa(
                            cur => ({
                              ...cur,
                              identificacao: cur.identificacao.map(x =>
                                x.id === r.id
                                  ? {
                                      ...x,
                                      cargo: v,
                                      cargoFuncao: CARGOS_PRO_REITORIA.includes(v) ? x.cargoFuncao : '',
                                      cargoOutro: CARGOS_COM_ESPECIFICACAO.includes(v) ? x.cargoOutro : ''
                                    }
                                  : x
                              )
                            }),
                            `${r.docente} · Cargo`,
                            v
                          );
                        }}
                        className="w-full min-w-[200px] px-2 py-1 rounded border text-xs"
                        style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                      >
                        {!cargoInList && r.cargo && <option value={r.cargo}>{r.cargo}</option>}
                        {CARGOS_FORM_OPCOES.map(c => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                      {isProReitoria && (
                        <select
                          aria-label={`Cargo/Função de ${r.docente}`}
                          value={r.cargoFuncao || ''}
                          onChange={e => {
                            const vf = e.target.value;
                            patchMapa(
                              cur => ({
                                ...cur,
                                identificacao: cur.identificacao.map(x =>
                                  x.id === r.id ? { ...x, cargoFuncao: vf } : x
                                )
                              }),
                              `${r.docente} · Função Pró-Reitoria`,
                              vf
                            );
                          }}
                          className="w-full px-2 py-1 rounded border text-xs"
                          style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--line-1)' }}
                        >
                          <option value="">Selecione Cargo/Função...</option>
                          {CARGO_FUNCAO_OPCOES.map(fn => (
                            <option key={fn} value={fn}>{fn}</option>
                          ))}
                        </select>
                      )}
                      {isComEspec && (
                        <input
                          maxLength={40}
                          placeholder="Especifique o cargo (máx. 40)"
                          value={r.cargoOutro || ''}
                          onChange={e => {
                            const vo = e.target.value;
                            patchMapa(
                              cur => ({
                                ...cur,
                                identificacao: cur.identificacao.map(x =>
                                  x.id === r.id ? { ...x, cargoOutro: vo } : x
                                )
                              }),
                              `${r.docente} · Especificação cargo`,
                              vo
                            );
                          }}
                          className="w-full px-2 py-1 rounded border text-xs"
                          style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--line-1)' }}
                        />
                      )}
                    </td>
                    <td className="py-2 px-3">
                      <span
                        className="px-2 py-0.5 rounded-md text-[11px] font-semibold"
                        style={{
                          backgroundColor: r.licencaProxSem === 'Sim' ? 'var(--gold-soft)' : 'var(--paper-2)',
                          color: r.licencaProxSem === 'Sim' ? 'var(--gold-2)' : 'var(--ink-2)'
                        }}
                      >
                        {r.licencaProxSem || '—'}
                      </span>
                    </td>
                    <td className="py-2 px-3 tabular-nums" style={{ color: 'var(--ink-3)' }}>
                      {r.timestamp}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => onQuickPrint({ mode: 'resumo_docente', docenteNome: r.docente })}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] cursor-pointer"
                        style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                      >
                        <UserRoundSearch className="w-3 h-3" />
                        Ficha
                      </button>
                    </td>
                  </tr>
                );
              })}
              <tr className="total-row-gold">
                <td colSpan={5} className="py-2 px-3">Totais (Identificação)</td>
                <td colSpan={2} className="py-2 px-3 text-right tabular-nums">{list.length} registro(s)</td>
              </tr>
            </tbody>
          </table>
        </div>
      );
    }

    if (dadoTab === 'optativas') {
      const filtered = mapa.optativas.filter(r =>
        matchFilters(r.docente, `${r.nucleo} ${r.disciplinaProposta}`, r.turno)
      );
      const list = sortRecords(
        filtered,
        r =>
          sortCol === 'nucleo'
            ? r.nucleo
            : sortCol === 'disciplinaProposta'
            ? r.disciplinaProposta
            : sortCol === 'turno'
            ? r.turno
            : sortCol === 'confirmado'
            ? r.confirmado
            : r.docente,
        sortDir
      );
      return (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                <th className="py-2 px-2 w-8 text-center">Sel</th>
                <SortableTh label="Docente" colKey="docente" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <SortableTh label="Núcleo" colKey="nucleo" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <SortableTh label="Disciplina Proposta (Editável)" colKey="disciplinaProposta" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <SortableTh label="Turno" colKey="turno" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <SortableTh label="Ciência Fila" colKey="confirmado" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
              {list.map(r => (
                <tr key={r.id}>
                  <td className="py-2 px-2 text-center">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedIds[r.id])}
                      onChange={() => toggleSelect(r.id)}
                    />
                  </td>
                  <td className="py-2 px-3 font-medium">
                    <div>{r.docente}</div>
                    {getPrevRefText(r.docente) && (
                      <div className="text-[10px] font-normal" style={{ color: 'var(--ink-3)' }}>
                        {getPrevRefText(r.docente)}
                      </div>
                    )}
                  </td>
                  <td className="py-2 px-3">{r.nucleo}</td>
                  <td className="py-2 px-3">
                    <input
                      value={r.disciplinaProposta}
                      onChange={e => {
                        const v = e.target.value;
                        patchMapa(
                          cur => ({
                            ...cur,
                            optativas: cur.optativas.map(x =>
                              x.id === r.id ? { ...x, disciplinaProposta: v } : x
                            )
                          }),
                          `${r.docente} · Optativa`,
                          v
                        );
                      }}
                      className="w-full px-2 py-1 rounded border text-xs"
                      style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                    />
                  </td>
                  <td className="py-2 px-3">
                    <input
                      value={r.turno}
                      onChange={e => {
                        const v = e.target.value;
                        patchMapa(
                          cur => ({
                            ...cur,
                            optativas: cur.optativas.map(x =>
                              x.id === r.id ? { ...x, turno: v } : x
                            )
                          }),
                          `${r.docente} · Turno Optativa`,
                          v
                        );
                      }}
                      className="w-28 px-2 py-1 rounded border text-xs"
                      style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                    />
                  </td>
                  <td className="py-2 px-3">{r.confirmado}</td>
                </tr>
              ))}
              <tr className="total-row-gold">
                <td colSpan={4} className="py-2 px-3">
                  Interessados confirmados:{' '}
                  {
                    list.filter(
                      o =>
                        o.confirmado === 'Sim' &&
                        !/não tenho interesse|nao tenho interesse/i.test(o.nucleo)
                    ).length
                  }
                </td>
                <td colSpan={2} className="py-2 px-3 text-right tabular-nums">{list.length} registro(s)</td>
              </tr>
            </tbody>
          </table>
        </div>
      );
    }

    if (dadoTab === 'orientacao') {
      const filtered = mapa.orientacao.filter(r => matchFilters(r.docente, r.temas));
      const list = sortRecords(
        filtered,
        r =>
          sortCol === 'vagas'
            ? r.vagasProximoPeriodo
            : sortCol === 'gradPos'
            ? r.orientandosAtuais
            : sortCol === 'temas'
            ? r.temas || r.justificativa
            : r.docente,
        sortDir
      );
      return (
        <div className="overflow-x-auto space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span style={{ color: 'var(--ink-3)' }}>
              Alterações nas vagas refletem imediatamente nos relatórios e na impressão.
            </span>
            <div className="flex items-center gap-2">
              <select
                aria-label="Modo de impressão de Orientação"
                value={oriPrintModo}
                onChange={e => setOriPrintModo(e.target.value as 'vagas' | 'indisp')}
                className="px-2 py-1 rounded border text-xs"
                style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
              >
                <option value="vagas">Impressão: Docentes com Vagas</option>
                <option value="indisp">Impressão: Docentes Indisponíveis</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  onQuickPrint({
                    mode: 'mapa_aba',
                    abaMapa: 'Orientacao',
                    oriModo: oriPrintModo,
                    sortCol,
                    sortDir,
                    filterDocente,
                    filterTurno,
                    searchQuery
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--line-2)' }}
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir Orientação
              </button>
            </div>
          </div>

          <table className="w-full text-xs border-collapse">
            <thead>
              <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                <th className="py-2 px-2 w-8 text-center">Sel</th>
                <SortableTh label="Docente" colKey="docente" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <SortableTh label="Vagas Próx." colKey="vagas" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <SortableTh label="Grad. / Pós" colKey="gradPos" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <SortableTh label="Temas ou Justificativa" colKey="temas" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
              {list.map(r => (
                <tr key={r.id}>
                  <td className="py-2 px-2 text-center">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedIds[r.id])}
                      onChange={() => toggleSelect(r.id)}
                    />
                  </td>
                  <td className="py-2 px-3 font-medium">
                    <div>{r.docente}</div>
                    {getPrevRefText(r.docente) && (
                      <div className="text-[10px] font-normal" style={{ color: 'var(--ink-3)' }}>
                        {getPrevRefText(r.docente)}
                      </div>
                    )}
                  </td>
                  <td className="py-2 px-3">
                    <input
                      value={r.vagasProximoPeriodo}
                      onChange={e => {
                        const v = e.target.value;
                        patchMapa(
                          cur => ({
                            ...cur,
                            orientacao: cur.orientacao.map(x =>
                              x.id === r.id ? { ...x, vagasProximoPeriodo: v } : x
                            )
                          }),
                          `${r.docente} · Vagas Orientação`,
                          v
                        );
                      }}
                      className="w-24 px-2 py-1 rounded border tabular-nums text-xs"
                      style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                    />
                  </td>
                  <td className="py-2 px-3 tabular-nums">
                    {r.orientandosAtuais} Grad · {r.orientandosPosGraduacao} Pós
                  </td>
                  <td className="py-2 px-3">
                    <input
                      value={r.temas || r.justificativa}
                      onChange={e => {
                        const v = e.target.value;
                        patchMapa(
                          cur => ({
                            ...cur,
                            orientacao: cur.orientacao.map(x =>
                              x.id === r.id ? { ...x, temas: v } : x
                            )
                          }),
                          `${r.docente} · Temas`,
                          v
                        );
                      }}
                      className="w-full px-2 py-1 rounded border text-xs"
                      style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                    />
                  </td>
                </tr>
              ))}
              <tr className="total-row-gold">
                <td colSpan={3} className="py-2 px-3">
                  Total de vagas somadas ({semestre})
                </td>
                <td colSpan={2} className="py-2 px-3 text-right tabular-nums">
                  {list.reduce(
                    (acc, r) =>
                      acc + (/^\d+$/.test(r.vagasProximoPeriodo) ? Number(r.vagasProximoPeriodo) : 0),
                    0
                  )}{' '}
                  vaga(s)
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      );
    }

    if (dadoTab === 'pesquisa') {
      const filtered = mapa.pesquisa.filter(r =>
        matchFilters(r.docente, `${r.nucleoGrupo} ${r.linhasPesquisa}`)
      );
      const list = sortRecords(
        filtered,
        r =>
          sortCol === 'nucleo'
            ? r.nucleoGrupo
            : sortCol === 'linhas'
            ? r.linhasPesquisa
            : sortCol === 'bolsistas'
            ? r.possuiBolsistas
            : r.docente,
        sortDir
      );
      return (
        <div className="overflow-x-auto space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span style={{ color: 'var(--ink-3)' }}>
              Impressão consolidada de Pesquisa omite coluna Docente repetida e permite alternar a 1ª coluna âncora.
            </span>
            <div className="flex items-center gap-2">
              <select
                aria-label="Âncora de Pesquisa"
                value={pesqAnchor}
                onChange={e =>
                  setPesqAnchor(e.target.value as 'nucleo' | 'pesquisadores' | 'linhas')
                }
                className="px-2 py-1 rounded border text-xs"
                style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
              >
                <option value="nucleo">Âncora: Núcleo / Grupo</option>
                <option value="pesquisadores">Âncora: Pesquisadoras/es</option>
                <option value="linhas">Âncora: Linhas de Pesquisa</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  onQuickPrint({
                    mode: 'mapa_aba',
                    abaMapa: 'Pesquisa',
                    pesqAnchor,
                    sortCol,
                    sortDir,
                    filterDocente,
                    filterTurno,
                    searchQuery
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--line-2)' }}
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir Pesquisa Consolidada
              </button>
            </div>
          </div>

          {(state.gruposVisuaisPesquisa || []).length > 0 && (
            <div
              className="rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
              style={{ backgroundColor: 'var(--brand-soft)', borderColor: 'var(--brand)', color: 'var(--brand-text)' }}
            >
              <span>
                <strong>Agrupamentos visuais ativos ({state.gruposVisuaisPesquisa.length}):</strong>{' '}
                {state.gruposVisuaisPesquisa.map(g => g.titulo).join(' · ')}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {state.gruposVisuaisPesquisa.map(g => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => handleRemoveGrupoVisualPesquisa(g.id)}
                    className="px-2 py-0.5 rounded border text-[11px] cursor-pointer"
                    style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--brand)' }}
                  >
                    Desfazer: {g.titulo.slice(0, 28)}
                  </button>
                ))}
              </div>
            </div>
          )}

          <table className="w-full text-xs border-collapse">
            <thead>
              <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                <th className="py-2 px-2 w-8 text-center">Sel</th>
                <SortableTh label="Docente" colKey="docente" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <th className="py-2 px-2 text-left">Tipo</th>
                <SortableTh label="Núcleo / Projeto (Editável)" colKey="nucleo" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <SortableTh label="Linhas" colKey="linhas" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <SortableTh label="Bolsistas &amp; Crédito (<=100c)" colKey="bolsistas" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
              {list.map(r => (
                <tr key={r.id}>
                  <td className="py-2 px-2 text-center align-top">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedIds[r.id])}
                      onChange={() => toggleSelect(r.id)}
                    />
                  </td>
                  <td className="py-2 px-3 font-medium align-top">{r.docente}</td>
                  <td className="py-2 px-2 align-top">
                    <select
                      aria-label={`Tipo de pesquisa de ${r.docente}`}
                      value={r.tipoPesquisa || 'Grupo'}
                      onChange={e => {
                        const val = e.target.value as 'Grupo' | 'Projeto Isolado';
                        patchMapa(
                          cur => ({
                            ...cur,
                            pesquisa: cur.pesquisa.map(x =>
                              x.id === r.id ? { ...x, tipoPesquisa: val } : x
                            )
                          }),
                          `${r.docente} · Tipo Pesquisa`,
                          val
                        );
                      }}
                      className="px-1.5 py-1 rounded border text-[11px]"
                      style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                    >
                      <option value="Grupo">Grupo</option>
                      <option value="Projeto Isolado">Projeto Isolado</option>
                    </select>
                  </td>
                  <td className="py-2 px-3 align-top">
                    <input
                      value={r.nucleoGrupo}
                      onChange={e => {
                        const v = e.target.value;
                        patchMapa(
                          cur => ({
                            ...cur,
                            pesquisa: cur.pesquisa.map(x =>
                              x.id === r.id ? { ...x, nucleoGrupo: v } : x
                            )
                          }),
                          `${r.docente} · Núcleo`,
                          v
                        );
                      }}
                      className="w-full px-2 py-1 rounded border text-xs"
                      style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                    />
                  </td>
                  <td className="py-2 px-3 align-top">{r.linhasPesquisa}</td>
                  <td className="py-2 px-3 align-top space-y-1">
                    <div>
                      {r.possuiBolsistas} {r.tipoBolsa ? `(${r.tipoBolsa})` : ''}
                      {r.qtdBolsistas ? ` · ${r.qtdBolsistas} bol.` : ''}
                      {r.possuiNaoBolsistas === 'Sim' && r.qtdNaoBolsistas
                        ? ` · ${r.qtdNaoBolsistas} não-bol.`
                        : ''}
                    </div>
                    <input
                      type="text"
                      maxLength={100}
                      value={r.nomesBolsistas || ''}
                      placeholder="Nomes de bolsistas (máx. 100 car.)"
                      onChange={e => {
                        const v = e.target.value.slice(0, 100);
                        patchMapa(
                          cur => ({
                            ...cur,
                            pesquisa: cur.pesquisa.map(x =>
                              x.id === r.id ? { ...x, nomesBolsistas: v } : x
                            )
                          }),
                          `${r.docente} · Bolsistas`,
                          v
                        );
                      }}
                      className="w-full px-2 py-0.5 rounded border text-[11px]"
                      style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                    />
                  </td>
                </tr>
              ))}
              <tr className="total-row-gold">
                <td colSpan={4} className="py-2 px-3">
                  Núcleos / projetos distintos após consolidação:{' '}
                  {new Set(list.map(x => chaveNormalizada(x.nucleoGrupo))).size}
                </td>
                <td colSpan={2} className="py-2 px-3 text-right tabular-nums">
                  {list.length} registro(s)
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      );
    }

    if (dadoTab === 'extensao') {
      const filtered = mapa.extensao.filter(r =>
        matchFilters(r.docente, `${r.tipo} ${r.tituloAcao}`)
      );
      const list = sortRecords(
        filtered,
        r =>
          sortCol === 'tipo'
            ? r.tipo
            : sortCol === 'titulo'
            ? r.tituloAcao
            : sortCol === 'bolsistas'
            ? r.possuiBolsistas
            : r.docente,
        sortDir
      );
      return (
        <div className="overflow-x-auto space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span style={{ color: 'var(--ink-3)' }}>
              Marque as linhas para rotacionar o Tipo (Projeto ↔ Programa ↔ Curso) ou personalize a ordem de impressão.
            </span>
            <div className="flex items-center gap-2">
              <select
                aria-label="Ordenação de Extensão"
                value={extOrder}
                onChange={e =>
                  setExtOrder(
                    e.target.value as 'tipo_projeto' | 'curso_primeiro' | 'titulo' | 'coordenacao'
                  )
                }
                className="px-2 py-1 rounded border text-xs"
                style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
              >
                <option value="tipo_projeto">Impressão: Projeto → Curso</option>
                <option value="curso_primeiro">Impressão: Curso → Projeto</option>
                <option value="titulo">Impressão: Por Título</option>
                <option value="coordenacao">Impressão: Por Coordenação</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  onQuickPrint({
                    mode: 'mapa_aba',
                    abaMapa: 'Extensao',
                    extOrder,
                    sortCol,
                    sortDir,
                    filterDocente,
                    filterTurno,
                    searchQuery
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--line-2)' }}
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir Extensão Consolidada
              </button>
            </div>
          </div>

          <table className="w-full text-xs border-collapse">
            <thead>
              <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                <th className="py-2 px-2 w-8 text-center">Sel</th>
                <SortableTh label="Docente" colKey="docente" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <SortableTh label="Tipo" colKey="tipo" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <SortableTh label="Título da Ação (Editável)" colKey="titulo" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <SortableTh label="Bolsistas" colKey="bolsistas" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
              {list.map(r => (
                <tr key={r.id}>
                  <td className="py-2 px-2 text-center">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedIds[r.id])}
                      onChange={() => toggleSelect(r.id)}
                    />
                  </td>
                  <td className="py-2 px-3 font-medium">{r.docente}</td>
                  <td className="py-2 px-3">
                    <select
                      aria-label={`Tipo de extensão ${r.tituloAcao}`}
                      value={r.tipo}
                      onChange={e => {
                        const v = e.target.value as 'Curso' | 'Programa' | 'Projeto';
                        patchMapa(
                          cur => ({
                            ...cur,
                            extensao: cur.extensao.map(x => (x.id === r.id ? { ...x, tipo: v } : x))
                          }),
                          `${r.docente} · Tipo Extensão`,
                          v
                        );
                      }}
                      className="px-2 py-1 rounded border text-xs"
                      style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                    >
                      <option value="Projeto">Projeto</option>
                      <option value="Programa">Programa</option>
                      <option value="Curso">Curso</option>
                    </select>
                  </td>
                  <td className="py-2 px-3">
                    <input
                      value={r.tituloAcao}
                      onChange={e => {
                        const v = e.target.value;
                        patchMapa(
                          cur => ({
                            ...cur,
                            extensao: cur.extensao.map(x =>
                              x.id === r.id ? { ...x, tituloAcao: v } : x
                            )
                          }),
                          `${r.docente} · Título Extensão`,
                          v
                        );
                      }}
                      className="w-full px-2 py-1 rounded border text-xs"
                      style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                    />
                  </td>
                  <td className="py-2 px-3">
                    {r.possuiBolsistas} {r.tipoBolsa ? `(${r.tipoBolsa})` : ''}
                  </td>
                </tr>
              ))}
              <tr className="total-row-gold">
                <td colSpan={3} className="py-2 px-3">
                  Ações distintas: {new Set(list.map(x => chaveNormalizada(x.tituloAcao))).size}
                </td>
                <td colSpan={2} className="py-2 px-3 text-right tabular-nums">
                  {list.length} registro(s)
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      );
    }

    if (dadoTab === 'licencas') {
      const filtered = mapa.licencas.filter(r => matchFilters(r.docente, r.modalidade));
      const list = sortRecords(
        filtered,
        r =>
          sortCol === 'modalidade' ? r.modalidade : sortCol === 'ano' ? r.ano : r.docente,
        sortDir
      );
      return (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                <th className="py-2 px-2 w-8 text-center">Sel</th>
                <SortableTh label="Docente" colKey="docente" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <SortableTh label="Modalidade Declarada (Editável)" colKey="modalidade" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <SortableTh label="Ano" colKey="ano" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
              {list.map(r => (
                <tr key={r.id}>
                  <td className="py-2 px-2 text-center">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedIds[r.id])}
                      onChange={() => toggleSelect(r.id)}
                    />
                  </td>
                  <td className="py-2 px-3 font-medium">
                    <div>{r.docente}</div>
                    {getPrevRefText(r.docente) && (
                      <div className="text-[10px] font-normal" style={{ color: 'var(--ink-3)' }}>
                        {getPrevRefText(r.docente)}
                      </div>
                    )}
                  </td>
                  <td className="py-2 px-3">
                    <input
                      value={r.modalidade}
                      onChange={e => {
                        const v = e.target.value;
                        patchMapa(
                          cur => ({
                            ...cur,
                            licencas: cur.licencas.map(x =>
                              x.id === r.id ? { ...x, modalidade: v } : x
                            )
                          }),
                          `${r.docente} · Licença`,
                          v
                        );
                      }}
                      className="w-full px-2 py-1 rounded border text-xs"
                      style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                    />
                  </td>
                  <td className="py-2 px-3 tabular-nums">{r.ano}</td>
                </tr>
              ))}
              <tr className="total-row-gold">
                <td colSpan={3} className="py-2 px-3">
                  Licenças ativas (excl. &ldquo;Não tenho interesse&rdquo;):{' '}
                  {list.filter(l => !/^não tenho|^nao tenho/i.test(l.modalidade)).length}
                </td>
                <td className="py-2 px-3 text-right tabular-nums">{list.length} registro(s)</td>
              </tr>
            </tbody>
          </table>
        </div>
      );
    }

    const sugs = sortRecords(
      mapa.sugestoes.filter(r => matchFilters(r.docente, r.sugestao)),
      r => r.docente,
      'asc'
    );
    return (
      <div className="space-y-2.5">
        {sugs.map(r => (
          <div
            key={r.id}
            className="rounded-xl border p-3.5 text-xs space-y-2"
            style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
          >
            <div className="flex justify-between font-semibold">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(selectedIds[r.id])}
                  onChange={() => toggleSelect(r.id)}
                />
                <span>{r.docente}</span>
              </label>
              <span className="tabular-nums" style={{ color: 'var(--ink-3)' }}>
                {r.timestamp}
              </span>
            </div>
            <textarea
              rows={2}
              value={r.sugestao}
              onChange={e => {
                const v = e.target.value;
                patchMapa(
                  cur => ({
                    ...cur,
                    sugestoes: cur.sugestoes.map(x => (x.id === r.id ? { ...x, sugestao: v } : x))
                  }),
                  `${r.docente} · Sugestão`,
                  v
                );
              }}
              className="w-full px-2.5 py-1.5 rounded-lg border text-xs"
              style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
            />
          </div>
        ))}
      </div>
    );
  };

  const renderRel6Screen = () => {
    if (rel6Tab === 'alocacao') {
      const dem = computeDemandaMapa(mapa, state.docentes);
      const rows = sortRecords(
        Object.values(dem.porCodigo),
        r =>
          sortCol === 'codigo'
            ? r.codCompleto
            : sortCol === 'interessados'
            ? r.interessados.map(i => i.apelido).join(', ')
            : r.nomeDisciplina,
        sortDir
      );
      return (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold m-0">
                1. Alocação de Encargos Didáticos × Dispensas por Chefia ({semestre})
              </h4>
              <p className="text-xs m-0" style={{ color: 'var(--ink-3)' }}>
                Alimenta em tempo real os cartões de demanda na Grade Unificada.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onQuickPrint({
                  mode: 'mapa_rel6',
                  rel6Id: 'alocacao',
                  sortCol,
                  sortDir,
                  filterDocente,
                  filterTurno,
                  searchQuery
                })
              }
              className="btn btn-gold btn-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir Relatório 1
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                  <SortableTh label="Código" colKey="codigo" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="Disciplina" colKey="disciplina" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label={`Docentes Interessados (${semestre})`} colKey="interessados" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
                {rows.map(row => (
                  <tr key={row.codCurto}>
                    <td className="py-2 px-3 font-mono text-[11px]">{row.codCompleto}</td>
                    <td className="py-2 px-3 font-medium">{row.nomeDisciplina}</td>
                    <td className="py-2 px-3">
                      {row.interessados.map(i => `${i.apelido} (${i.turno})`).join(', ')}
                    </td>
                  </tr>
                ))}
                <tr className="total-row-gold">
                  <td colSpan={2} className="py-2 px-3">
                    Dispensados por cargo: {dem.dispensados.map(d => `${d.apelido} (${d.cargo})`).join(', ') || 'Nenhum'}
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums">{rows.length} código(s)</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    if (rel6Tab === 'cobertura') {
      const cob = computeCoberturaObrigatorias(state, semestre);
      const itensSorted = sortRecords(
        cob.itens,
        it =>
          sortCol === 'nome'
            ? it.nome
            : sortCol === 'status'
            ? it.statusLbl
            : sortCol === 'mapa'
            ? it.docentesMapa.join(', ')
            : sortCol === 'grade'
            ? it.turmasGrade.join(' · ')
            : it.codigo,
        sortDir
      );
      return (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold m-0">
                2. Semáforo de Cobertura das {cob.totalObr} Obrigatórias ({cob.pctCob}% com indicação)
              </h4>
              <p className="text-xs m-0" style={{ color: 'var(--ink-3)' }}>
                {cob.semInd} sem indicação · {cob.simples} cobertura simples · {cob.multiplas} com concorrência.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onQuickPrint({
                  mode: 'mapa_rel6',
                  rel6Id: 'cobertura',
                  sortCol,
                  sortDir,
                  filterDocente,
                  filterTurno,
                  searchQuery
                })
              }
              className="btn btn-gold btn-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir Relatório 2
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                  <SortableTh label="Código" colKey="codigo" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="Disciplina" colKey="nome" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="Semáforo" colKey="status" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label={`Mapa (${semestre})`} colKey="mapa" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="Grade Alocada" colKey="grade" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
                {itensSorted.map(it => (
                  <tr key={it.codigo}>
                    <td className="py-2 px-3 font-mono text-[11px]">{it.codigo}</td>
                    <td className="py-2 px-3 font-medium">{it.nome}</td>
                    <td className="py-2 px-3 font-semibold">
                      <span
                        className="px-2 py-0.5 rounded-md text-[11px]"
                        style={{
                          backgroundColor:
                            it.statusKey === 'sem'
                              ? 'var(--danger-bg)'
                              : it.statusKey === 'multiplo'
                              ? 'var(--gold-soft)'
                              : 'var(--brand-soft)',
                          color:
                            it.statusKey === 'sem'
                              ? 'var(--danger)'
                              : it.statusKey === 'multiplo'
                              ? 'var(--gold-2)'
                              : 'var(--brand-text)'
                        }}
                      >
                        {it.statusLbl}
                      </span>
                    </td>
                    <td className="py-2 px-3">{it.docentesMapa.join(', ') || '—'}</td>
                    <td className="py-2 px-3">{it.turmasGrade.join(' · ') || 'Não alocada'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    if (rel6Tab === 'orientacao') {
      const rows = sortRecords(
        mapa.orientacao,
        r => (sortCol === 'vagas' ? r.vagasProximoPeriodo : r.docente),
        sortDir
      );
      const comVagasList = rows.filter(
        r => /^\d+$/.test(r.vagasProximoPeriodo) && Number(r.vagasProximoPeriodo) > 0
      );
      const indispList = rows.filter(r => !comVagasList.includes(r));
      const vagasTotal = comVagasList.reduce(
        (acc, r) => acc + Number(r.vagasProximoPeriodo || 0),
        0
      );
      return (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold m-0">
                3. Capacidade de Orientação + Temas de Interesse ({semestre})
              </h4>
              <p className="text-xs m-0" style={{ color: 'var(--ink-3)' }}>
                {comVagasList.length} docente(s) com vagas ({vagasTotal} vagas) · {indispList.length} com &ldquo;nenhuma&rdquo;/justificativa.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onQuickPrint({
                    mode: 'mapa_aba',
                    abaMapa: 'Orientacao',
                    oriModo: 'vagas',
                    sortCol,
                    sortDir,
                    filterDocente,
                    filterTurno,
                    searchQuery
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{ backgroundColor: 'var(--brand-soft)', borderColor: 'var(--brand)', color: 'var(--brand-text)' }}
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir Lista com Vagas ({comVagasList.length})
              </button>
              <button
                type="button"
                onClick={() =>
                  onQuickPrint({
                    mode: 'mapa_aba',
                    abaMapa: 'Orientacao',
                    oriModo: 'indisp',
                    sortCol,
                    sortDir,
                    filterDocente,
                    filterTurno,
                    searchQuery
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{ backgroundColor: 'var(--gold-soft)', borderColor: 'var(--gold)', color: 'var(--gold-2)' }}
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir Lista com Justificativa ({indispList.length})
              </button>
              <button
                type="button"
                onClick={() =>
                  onQuickPrint({
                    mode: 'mapa_rel6',
                    rel6Id: 'orientacao',
                    oriModo: 'todos',
                    sortCol,
                    sortDir,
                    filterDocente,
                    filterTurno,
                    searchQuery
                  })
                }
                className="btn btn-gold btn-sm"
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir Relatório 3 Completo
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                  <SortableTh label="Docente" colKey="docente" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="Vagas Próx." colKey="vagas" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <th className="py-2 px-3 text-left">Grad. / Pós</th>
                  <th className="py-2 px-3 text-left">Temas ou Justificativa</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
                {rows.map(r => (
                  <tr key={r.id}>
                    <td className="py-2 px-3 font-medium">{r.docente}</td>
                    <td className="py-2 px-3 tabular-nums font-bold">{r.vagasProximoPeriodo}</td>
                    <td className="py-2 px-3 tabular-nums">
                      {r.orientandosAtuais} Grad · {r.orientandosPosGraduacao} Pós
                    </td>
                    <td className="py-2 px-3">{r.temas || r.justificativa || '—'}</td>
                  </tr>
                ))}
                <tr className="total-row-gold">
                  <td colSpan={3} className="py-2 px-3">Total de novas vagas ofertadas ({semestre})</td>
                  <td className="py-2 px-3 text-right tabular-nums">{vagasTotal} vaga(s)</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    if (rel6Tab === 'dossie' || rel6Tab === 'pesquisa' || rel6Tab === 'extensao') {
      const dos = computeDossiePesquisaExtensao(state, semestre, extOrder);
      const pesqSorted = sortRecords(
        dos.pesquisa,
        p => (sortCol === 'pesq' ? p.pesquisadoresUnificados : p.nucleoGrupo),
        sortDir
      );
      const extSorted = sortRecords(
        dos.extensao,
        e =>
          sortCol === 'tipo'
            ? e.tipo
            : sortCol === 'coord'
            ? e.coordenacaoUnificada
            : sortCol === 'titulo'
            ? e.tituloAcao
            : e.tituloAcao,
        sortDir
      );
      const showPesq = rel6Tab === 'dossie' || rel6Tab === 'pesquisa';
      const showExt = rel6Tab === 'dossie' || rel6Tab === 'extensao';
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold m-0">
                {rel6Tab === 'pesquisa'
                  ? '4A. Relatório Consolidado de Pesquisa (Núcleos Sem Redundância)'
                  : rel6Tab === 'extensao'
                  ? '4B. Relatório Consolidado de Extensão (Ações & Coordenação Unificada)'
                  : '4. Dossiê Consolidado de Pesquisa & Extensão (Sem Redundância de Núcleo/Ação)'}
              </h4>
              <p className="text-xs m-0" style={{ color: 'var(--ink-3)' }}>
                Agrupa pesquisadores do mesmo núcleo (ex.: NETESS) e unifica ações compartilhadas de extensão.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {rel6Tab === 'dossie' && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      onQuickPrint({
                        mode: 'mapa_rel6',
                        rel6Id: 'pesquisa',
                        pesqAnchor,
                        sortCol,
                        sortDir,
                        filterDocente,
                        filterTurno,
                        searchQuery
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                    style={{ backgroundColor: 'var(--brand-soft)', borderColor: 'var(--brand)', color: 'var(--brand-text)' }}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Imprimir Só Pesquisa
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onQuickPrint({
                        mode: 'mapa_rel6',
                        rel6Id: 'extensao',
                        extOrder,
                        sortCol,
                        sortDir,
                        filterDocente,
                        filterTurno,
                        searchQuery
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                    style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-2)', color: 'var(--brand-text)' }}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Imprimir Só Extensão
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() =>
                  onQuickPrint({
                    mode: 'mapa_rel6',
                    rel6Id: rel6Tab,
                    pesqAnchor,
                    extOrder,
                    sortCol,
                    sortDir,
                    filterDocente,
                    filterTurno,
                    searchQuery
                  })
                }
                className="btn btn-gold btn-sm"
              >
                <Printer className="w-3.5 h-3.5" />
                {rel6Tab === 'pesquisa'
                  ? 'Imprimir Relatório 4A (Pesquisa)'
                  : rel6Tab === 'extensao'
                  ? 'Imprimir Relatório 4B (Extensão)'
                  : 'Imprimir Relatório 4 Combinado'}
              </button>
            </div>
          </div>
          <div className={`grid grid-cols-1 ${showPesq && showExt ? 'lg:grid-cols-2' : ''} gap-4`}>
            {showPesq && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                      <SortableTh label="Núcleo Consolidado" colKey="nucleo" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                      <SortableTh label="Pesquisadores" colKey="pesq" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                      <th className="py-2 px-3 text-left">Linhas</th>
                      <th className="py-2 px-3 text-left">Bolsas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
                    {pesqSorted.map((p, i) => (
                      <tr key={i}>
                        <td className="py-2 px-3 font-medium">{p.nucleoGrupo}</td>
                        <td className="py-2 px-3">{p.pesquisadoresUnificados}</td>
                        <td className="py-2 px-3">{p.linhasUnificadas}</td>
                        <td className="py-2 px-3">{p.bolsas}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {showExt && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                      <SortableTh label="Tipo" colKey="tipo" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                      <SortableTh label="Título Consolidado" colKey="titulo" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                      <SortableTh label="Coordenação" colKey="coord" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                      <th className="py-2 px-3 text-left">Bolsas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
                    {extSorted.map((e, i) => (
                      <tr key={i}>
                        <td className="py-2 px-3 font-semibold">{e.tipo}</td>
                        <td className="py-2 px-3 font-medium">{e.tituloAcao}</td>
                        <td className="py-2 px-3">{e.coordenacaoUnificada}</td>
                        <td className="py-2 px-3">{e.bolsas}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      );
    }

    if (rel6Tab === 'comparacao') {
      const cmp = computeComparacaoSemestres(state, semestre, semComp);
      const linhasSorted = sortRecords(
        cmp.linhas,
        l =>
          sortCol === 'anterior'
            ? l.anterior
            : sortCol === 'atual'
            ? l.atual
            : sortCol === 'delta'
            ? l.delta
            : l.indicador,
        sortDir
      );
      return (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold m-0">
              5. Comparação Analítica entre Semestres: Base {cmp.semBase} × Ativo {cmp.semAtual}
            </h4>
            <button
              type="button"
              onClick={() =>
                onQuickPrint({
                  mode: 'mapa_rel6',
                  rel6Id: 'comparacao',
                  sortCol,
                  sortDir,
                  filterDocente,
                  filterTurno,
                  searchQuery
                })
              }
              className="btn btn-gold btn-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir Relatório 5
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                  <SortableTh label="Indicador" colKey="indicador" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label={`${cmp.semBase} (Base)`} colKey="anterior" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} align="right" />
                  <SortableTh label={`${cmp.semAtual} (Ativo)`} colKey="atual" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} align="right" />
                  <SortableTh label="Delta" colKey="delta" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} align="right" />
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
                {linhasSorted.map(l => (
                  <tr key={l.indicador}>
                    <td className="py-2 px-3 font-medium">{l.indicador}</td>
                    <td className="py-2 px-3 text-right tabular-nums">{l.anterior}</td>
                    <td className="py-2 px-3 text-right tabular-nums font-bold">{l.atual}</td>
                    <td
                      className="py-2 px-3 text-right tabular-nums font-bold"
                      style={{ color: l.delta < 0 ? 'var(--gold-2)' : 'var(--brand-text)' }}
                    >
                      {l.deltaTxt}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {cmp.mudancas.length > 0 && (
            <div className="p-3 rounded-xl border text-xs space-y-1" style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}>
              <strong>Alterações individuais detectadas ({cmp.semBase} → {cmp.semAtual}):</strong>
              <ul className="pl-4 m-0 space-y-0.5">
                {cmp.mudancas.map((m, idx) => (
                  <li key={idx}>
                    <strong>{m.docente}</strong> · {m.campo}: {m.base} → <strong>{m.atual}</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      );
    }

    const sugsAta = sortRecords(mapa.sugestoes, s => s.docente, 'asc');
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-semibold m-0">
            6. Ata Executiva de Adesão, Pendências &amp; Sugestões ao Colegiado ({semestre})
          </h4>
          <button
            type="button"
            onClick={() =>
              onQuickPrint({
                mode: 'mapa_rel6',
                rel6Id: 'ata',
                sortCol,
                sortDir,
                filterDocente,
                filterTurno,
                searchQuery
              })
            }
            className="btn btn-gold btn-sm"
          >
            <Printer className="w-3.5 h-3.5" />
            Imprimir Relatório 6
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}>
            <div className="text-[10px] uppercase font-bold" style={{ color: 'var(--ink-3)' }}>Adesão Total</div>
            <strong className="text-base tabular-nums">{entregasKpis.pctAdesao}%</strong>
          </div>
          <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}>
            <div className="text-[10px] uppercase font-bold" style={{ color: 'var(--ink-3)' }}>Dispensas Chefia</div>
            <strong className="text-base tabular-nums">{entregasKpis.dispensas} docente(s)</strong>
          </div>
          <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}>
            <div className="text-[10px] uppercase font-bold" style={{ color: 'var(--ink-3)' }}>Alertas Ativos</div>
            <strong className="text-base tabular-nums">{alertas.filter(a => !a.validado).length} pendente(s)</strong>
          </div>
          <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}>
            <div className="text-[10px] uppercase font-bold" style={{ color: 'var(--ink-3)' }}>Licenças Previstas</div>
            <strong className="text-base tabular-nums">{entregasKpis.licencasAtivas} registro(s)</strong>
          </div>
        </div>
        <div className="space-y-2">
          {sugsAta.map(s => (
            <div
              key={s.id}
              className="p-3 rounded-xl border text-xs"
              style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
            >
              <strong>{s.docente}</strong> <span style={{ color: 'var(--ink-3)' }}>({s.timestamp})</span>
              <p className="m-0 mt-1">{s.sugestao}</p>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const driveMapa = state.driveLinks.find(d => d.modulo === 'mapa');
  const sectionTitles: Record<MapaSubTab, { title: string; subtitle: string; icon: React.ReactNode }> = {
    dados: {
      title: 'Planilhas & Edição Direta',
      subtitle: 'Clique no título de qualquer coluna para ordenar A–Z / Z–A; a impressão acompanha a ordem visível.',
      icon: <FileText className="w-4 h-4" />
    },
    pendencias: {
      title: `Entregas & Pendências (${pendentesEntrega.length} pendente(s))`,
      subtitle: 'Acompanhamento de adesão ao Formulário Externo e validação manual pela coordenação.',
      icon: <ListChecks className="w-4 h-4" />
    },
    alertas: {
      title: `Alertas & Consistência (${alertas.length})`,
      subtitle: 'Cruzamento automático de códigos, substitutos, núcleos similares, licenças e fila de optativas.',
      icon: <ShieldAlert className="w-4 h-4" />
    },
    relatorios: {
      title: '6 Relatórios Analíticos do Mapa de Produção',
      subtitle: 'Relatórios oficiais prontos para colegiado e impressão em A4 paisagem.',
      icon: <BarChart3 className="w-4 h-4" />
    }
  };
  const currentMeta = sectionTitles[subTab];

  return (
    <div className="space-y-4">
      <div className="panel">
        <div className="panel-head">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="ic">{currentMeta.icon}</span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold m-0 leading-tight">
                Mapa de Produção · {currentMeta.title}
              </h2>
              <p className="text-[11px] m-0 mt-0.5 truncate" style={{ color: 'var(--ink-3)' }}>
                {currentMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {driveMapa && (
              <a
                href={driveMapa.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm hover:underline"
                style={{ color: 'var(--brand-text)' }}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Planilha no Drive
              </a>
            )}
            <button
              type="button"
              onClick={() => setShowSimularGrade(true)}
              className="btn btn-sm"
              style={{ borderColor: 'var(--brand)', color: 'var(--brand-text)' }}
              title="Simular a Grade semanal a partir das respostas atuais do Mapa sem sobrescrever a Grade"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              Simular Grade pelo Formulário
            </button>
            <button
              type="button"
              onClick={() =>
                onQuickPrint(
                  subTab === 'relatorios'
                    ? {
                        mode: 'mapa_rel6',
                        rel6Id: rel6Tab,
                        sortCol,
                        sortDir,
                        filterDocente,
                        filterTurno,
                        searchQuery,
                        pesqAnchor,
                        extOrder
                      }
                    : subTab === 'pendencias'
                    ? {
                        mode: 'mapa_entregas',
                        sortCol,
                        sortDir,
                        filterDocente,
                        filterTurno,
                        searchQuery
                      }
                    : {
                        mode: 'mapa_aba',
                        abaMapa: dadoTabLabelPrintMap[dadoTab],
                        oriModo: oriPrintModo,
                        agrupamentoMapa: dadoTab === 'disciplinas' ? agrupamentoDisc : 'nenhum',
                        pesqAnchor,
                        extOrder,
                        sortCol,
                        sortDir,
                        filterDocente,
                        filterTurno,
                        searchQuery
                      }
                )
              }
              className="btn btn-gold btn-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir Aba Atual
            </button>

            <button
              type="button"
              onClick={exportCsvCurrent}
              className="btn btn-sm"
              style={{ color: 'var(--brand-text)' }}
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV Seguro
            </button>
          </div>
        </div>
      </div>

      {subTab === 'dados' && (
        <div
          className="rounded-2xl border overflow-hidden shadow-xs"
          style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
        >
          <div
            className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2"
            style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--line-1)' }}
          >
            <div className="flex flex-wrap gap-1.5">
              {dadoTabs.map(dt => {
                const active = dadoTab === dt.id;
                return (
                  <button
                    key={dt.id}
                    type="button"
                    onClick={() => {
                      setDadoTab(dt.id);
                      setChunkLimit(25);
                    }}
                    className="px-3 py-1 rounded-lg text-xs font-medium border cursor-pointer transition"
                    style={{
                      backgroundColor: active ? 'var(--brand-soft)' : 'var(--paper-1)',
                      borderColor: active ? 'var(--brand)' : 'var(--line-1)',
                      color: active ? 'var(--brand-text)' : 'var(--ink-2)'
                    }}
                  >
                    {dt.label} <span className="tabular-nums opacity-75">({dt.count})</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {semComp && semComp !== semestre && (
                <button
                  type="button"
                  onClick={() => setCompareMode(v => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer"
                  style={{
                    backgroundColor: compareMode ? 'var(--brand-soft)' : 'var(--paper-1)',
                    borderColor: compareMode ? 'var(--brand)' : 'var(--line-1)',
                    color: compareMode ? 'var(--brand-text)' : 'var(--ink-2)'
                  }}
                >
                  <GitCompare className="w-3.5 h-3.5" />
                  Comparar com {semComp}
                </button>
              )}
              <button
                type="button"
                onClick={openCreateRowModal}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-[#F3F8F1] cursor-pointer"
                style={{ backgroundColor: 'var(--brand)' }}
              >
                <Plus className="w-3.5 h-3.5" />
                Criar Linha
              </button>
              <button
                type="button"
                onClick={handleGeneratePendingRows}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-2)' }}
              >
                Linha p/ Pendentes ({pendentesEntrega.length})
              </button>
              <button
                type="button"
                onClick={() => setShowImporter(v => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-2)' }}
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                Importador Ctrl+V
              </button>
            </div>
          </div>

          {showImporter && (
            <div
              className="p-4 border-b space-y-2 text-xs"
              style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
            >
              <div className="font-semibold">
                Importador Inteligente (Cole linhas de Excel / Planilhas — formato: Docente ; Código ; Nome ; Turno)
              </div>
              <textarea
                rows={3}
                value={importText}
                onChange={e => setImportText(e.target.value)}
                placeholder="Ex.: MARIA DO SOCORRO; SSN00298; Fundamentos I; Vespertino"
                className="w-full p-2.5 rounded-lg border font-mono text-xs"
                style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-2)' }}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImporter(false)}
                  className="px-3 py-1 rounded-lg border cursor-pointer"
                  style={{ borderColor: 'var(--line-2)' }}
                >
                  Fechar
                </button>
                <button
                  type="button"
                  onClick={handleSmartPasteImport}
                  className="px-3 py-1 rounded-lg font-semibold text-[#F3F8F1] cursor-pointer"
                  style={{ backgroundColor: 'var(--brand)' }}
                >
                  Importar para {semestre}
                </button>
              </div>
            </div>
          )}

          {selectedList.length > 0 && (
            <div
              className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs"
              style={{ backgroundColor: 'var(--gold-soft)', borderColor: 'var(--gold)' }}
            >
              <strong>{selectedList.length} linha(s) selecionada(s) em lote</strong>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleDuplicateSelected}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold border cursor-pointer"
                  style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-2)' }}
                >
                  <CopyPlus className="w-3.5 h-3.5" />
                  Duplicar
                </button>
                {dadoTab === 'extensao' && (
                  <button
                    type="button"
                    onClick={handleSwapExtTypeSelected}
                    className="px-2.5 py-1 rounded-lg font-semibold border cursor-pointer"
                    style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-2)' }}
                  >
                    Trocar Tipo
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDeleteSelected}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold text-white cursor-pointer"
                  style={{ backgroundColor: 'var(--danger)' }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Excluir
                </button>
              </div>
            </div>
          )}

          <div className="p-4">{renderDadosTable()}</div>
        </div>
      )}

      {subTab === 'pendencias' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {[
              ['Respondentes', `${entregasKpis.respondentes}`, 'Enviaram via formulário'],
              ['Validados Manuais', `${entregasKpis.validadosManuais}`, 'Confirmados pela coord.'],
              ['Pendentes', `${entregasKpis.pendentes}`, 'Sem resposta no ciclo'],
              ['Adesão Total', `${entregasKpis.pctAdesao}%`, `Meta ${semestre}`],
              ['Substitutos', `${entregasKpis.substitutos}`, 'No catálogo unificado'],
              ['Aguard. Confirmação', `${entregasKpis.aguardandoConfirmacao}`, 'Novos / pendentes'],
              ['Dispensas Chefia', `${entregasKpis.dispensas}`, 'Cargos com dispensa'],
              ['Optativas (Sim)', `${entregasKpis.optativasSim}`, 'Interessados declarados'],
              ['Licenças Previstas', `${entregasKpis.licencasAtivas}`, 'Cruzadas c/ Grade']
            ].map(([k, v, sub]) => (
              <div
                key={k}
                className="rounded-xl border p-3 text-xs"
                style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
              >
                <div className="text-[10px] uppercase tracking-wider font-bold" style={{ color: 'var(--ink-3)' }}>
                  {k}
                </div>
                <div className="text-xl font-bold font-serif-inst tabular-nums mt-0.5">{v}</div>
                <div className="text-[11px]" style={{ color: 'var(--ink-3)' }}>{sub}</div>
              </div>
            ))}
          </div>

          <div
            className="rounded-2xl border p-4 shadow-xs space-y-3"
            style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold m-0">
                Acompanhamento de Entregas · Semestre {semestre}
              </h3>
              <button
                type="button"
                onClick={() =>
                  onQuickPrint({
                    mode: 'mapa_entregas',
                    sortCol,
                    sortDir,
                    filterDocente,
                    filterTurno,
                    searchQuery
                  })
                }
                className="btn btn-gold btn-sm"
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir Relatório de Entregas
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                    <SortableTh label="Docente" colKey="docente" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                    <SortableTh label="Situação" colKey="status" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                    <SortableTh label="Cargo Declarado" colKey="cargo" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                    <SortableTh label="Último Envio" colKey="timestamp" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                    <th className="py-2 px-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
                  {sliceProgressive(entregasStatus, chunkLimit).visible.map(item => (
                    <tr key={item.docente.id}>
                      <td className="py-2 px-3 font-medium">{item.docente.nome}</td>
                      <td className="py-2 px-3">
                        <span
                          className="px-2 py-0.5 rounded-md text-[11px] font-semibold"
                          style={{
                            backgroundColor:
                              item.status === 'Pendente' ? 'var(--gold-soft)' : 'var(--brand-soft)',
                            color: item.status === 'Pendente' ? 'var(--gold-2)' : 'var(--brand-text)'
                          }}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="py-2 px-3">
                        {item.status === 'Validado manualmente' ? (
                          <div className="space-y-1">
                            <select
                              aria-label={`Cargo validado de ${item.docente.nome}`}
                              value={item.cargo}
                              onChange={e => {
                                const v = e.target.value;
                                handleUpdateCargoValidacao(
                                  item.docente.nome,
                                  v,
                                  CARGOS_PRO_REITORIA.includes(v) ? item.cargoFuncao : '',
                                  CARGOS_COM_ESPECIFICACAO.includes(v) ? item.cargoOutro : ''
                                );
                              }}
                              className="w-full min-w-[180px] px-2 py-1 rounded border text-xs"
                              style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                            >
                              {!CARGOS_FORM_OPCOES.includes(item.cargo) && item.cargo && (
                                <option value={item.cargo}>{item.cargo}</option>
                              )}
                              {CARGOS_FORM_OPCOES.map(c => (
                                <option key={c} value={c}>{c}</option>
                              ))}
                            </select>
                            {CARGOS_PRO_REITORIA.includes(item.cargo) && (
                              <select
                                aria-label={`Função Pró-Reitoria de ${item.docente.nome}`}
                                value={item.cargoFuncao}
                                onChange={e =>
                                  handleUpdateCargoValidacao(item.docente.nome, item.cargo, e.target.value, '')
                                }
                                className="w-full px-2 py-1 rounded border text-xs"
                                style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--line-1)' }}
                              >
                                <option value="">Selecione Cargo/Função...</option>
                                {CARGO_FUNCAO_OPCOES.map(fn => (
                                  <option key={fn} value={fn}>{fn}</option>
                                ))}
                              </select>
                            )}
                            {CARGOS_COM_ESPECIFICACAO.includes(item.cargo) && (
                              <input
                                maxLength={40}
                                placeholder="Especifique (máx. 40)"
                                value={item.cargoOutro}
                                onChange={e =>
                                  handleUpdateCargoValidacao(item.docente.nome, item.cargo, '', e.target.value)
                                }
                                className="w-full px-2 py-1 rounded border text-xs"
                                style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--line-1)' }}
                              />
                            )}
                          </div>
                        ) : (
                          <div>
                            <span>{formatCargoCompleto(item.cargo, item.cargoFuncao, item.cargoOutro)}</span>
                            {item.licencaProxSem === 'Sim' && (
                              <span
                                className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-semibold"
                                style={{ backgroundColor: 'var(--gold-soft)', color: 'var(--gold-2)' }}
                              >
                                Licença Próx. Sem.
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-3 tabular-nums" style={{ color: 'var(--ink-3)' }}>
                        {item.timestamp}
                      </td>
                      <td className="py-2 px-3 text-right space-x-2 whitespace-nowrap">
                        {item.status === 'Pendente' && (
                          <button
                            type="button"
                            onClick={() =>
                              handleValidateManualEntrega(item.docente.nome, item.cargo)
                            }
                            className="px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer"
                            style={{ backgroundColor: 'var(--brand-soft)', borderColor: 'var(--brand)', color: 'var(--brand-text)' }}
                          >
                            Validar entrega
                          </button>
                        )}
                        {item.status === 'Validado manualmente' && (
                          <button
                            type="button"
                            onClick={() => handleRevertManualEntrega(item.docente.nome)}
                            className="px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer"
                            style={{ backgroundColor: 'var(--gold-soft)', borderColor: 'var(--gold)', color: 'var(--gold-2)' }}
                          >
                            Reverter
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onQuickPrint({
                              mode: 'resumo_docente',
                              docenteNome: item.docente.nome
                            })
                          }
                          className="px-2 py-1 rounded border text-[11px] cursor-pointer"
                          style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                        >
                          Ver respostas
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {entregasStatus.length > chunkLimit && (
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setChunkLimit(c => c + 25)}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                  style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--line-2)' }}
                >
                  Carregar mais docentes ({entregasStatus.length - chunkLimit} restantes)
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'alertas' && (
        <div
          className="rounded-2xl border p-4 shadow-xs space-y-3"
          style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold m-0">
              Auditoria de Consistência (Mapa × Planejamento · {semestre})
            </h3>
            <span className="text-xs" style={{ color: 'var(--ink-3)' }}>
              Códigos, substitutos, núcleos similares, licenças colidindo com Grade e Fila de Optativas
            </span>
          </div>

          {alertas.length === 0 ? (
            <div className="p-8 text-center text-xs" style={{ color: 'var(--ink-3)' }}>
              Todos os alertas deste semestre foram tratados.
            </div>
          ) : (
            <div className="space-y-2.5">
              {alertas.map(al => (
                <div
                  key={al.chave}
                  className="rounded-xl border p-3.5 flex flex-wrap items-start justify-between gap-3"
                  style={{
                    backgroundColor: al.validado ? 'var(--paper-2)' : 'var(--paper-0)',
                    borderColor: al.severidade === 'erro' && !al.validado ? 'var(--danger)' : 'var(--line-1)'
                  }}
                >
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <AlertTriangle
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: al.severidade === 'erro' ? 'var(--danger)' : 'var(--gold-2)' }}
                      />
                      <span className="font-bold">{al.aba}</span>
                      <span>·</span>
                      <span className="font-semibold">{al.docente}</span>
                      {al.validado && (
                        <span
                          className="text-[10px] font-bold px-2 py-0.5 rounded-md"
                          style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-text)' }}
                        >
                          Validado
                        </span>
                      )}
                    </div>
                    <p className="text-xs m-0" style={{ color: 'var(--ink-2)' }}>
                      {al.detalhe}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!al.validado && (
                      <button
                        type="button"
                        onClick={() => onValidateAlert(al.chave)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-[#F3F8F1] cursor-pointer"
                        style={{ backgroundColor: 'var(--brand)' }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Validar
                      </button>
                    )}
                    {al.tipo === 'codigo_invalido' && (() => {
                      const codMatch = al.detalhe.match(/\b([A-Z]{2,5}\d{2,6}|\d{3,4})\b/);
                      const codExtracted = codMatch ? codMatch[1] : '';
                      if (!codExtracted) return null;
                      return (
                        <button
                          type="button"
                          onClick={() => handleIncludeCodeInCatalog(codExtracted, al.chave)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer"
                          style={{ backgroundColor: 'var(--brand-soft)', borderColor: 'var(--brand)', color: 'var(--brand-text)' }}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Incluir no Catálogo ({toCodCompleto(codExtracted)})
                        </button>
                      );
                    })()}
                    {al.tipo === 'nucleo_parecido' && (() => {
                      const quoted = Array.from(al.detalhe.matchAll(/"([^"]+)"/g)).map(m => m[1]);
                      const nucleosPesq = quoted.length >= 2
                        ? quoted.slice(0, 2)
                        : mapa.pesquisa
                            .map(p => p.nucleoGrupo.trim())
                            .filter((n, idx, arr) => n && arr.indexOf(n) === idx)
                            .filter((n, _, arr) => arr.some(other => other !== n && similaridadeNomes(n, other) >= 0.45));
                      if (nucleosPesq.length < 2) return null;
                      const longestTitle = nucleosPesq.slice().sort((a, b) => b.length - a.length)[0];
                      const existingGroup = (state.gruposVisuaisPesquisa || []).find(g =>
                        nucleosPesq.some(t => g.titulos.some(gt => chaveNormalizada(gt) === chaveNormalizada(t)))
                      );
                      return existingGroup ? (
                        <button
                          type="button"
                          onClick={() => handleRemoveGrupoVisualPesquisa(existingGroup.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer"
                          style={{ backgroundColor: 'var(--gold-soft)', borderColor: 'var(--gold)', color: 'var(--gold-2)' }}
                        >
                          Desfazer agrupamento visual
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            handleAddGrupoVisualPesquisa(longestTitle, nucleosPesq);
                            onValidateAlert(al.chave);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer"
                          style={{ backgroundColor: 'var(--brand-soft)', borderColor: 'var(--brand)', color: 'var(--brand-text)' }}
                        >
                          <CopyPlus className="w-3.5 h-3.5" />
                          Agrupar visualmente em 1 linha
                        </button>
                      );
                    })()}
                    {al.chave.startsWith('unconf-') && (
                      <button
                        type="button"
                        onClick={() => onConfirmDocente(al.chave.replace('unconf-', ''))}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer"
                        style={{ backgroundColor: 'var(--gold-soft)', borderColor: 'var(--gold)', color: 'var(--gold-2)' }}
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Confirmar docente
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onIgnoreAlert(al.chave)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border cursor-pointer"
                      style={{ borderColor: 'var(--line-2)', color: 'var(--ink-2)' }}
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Ignorar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'relatorios' && (
        <div
          className="rounded-2xl border p-4 shadow-xs space-y-4"
          style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="6 Relatórios Analíticos">
              {[
                { id: 'alocacao' as const, label: '1. Alocação' },
                { id: 'cobertura' as const, label: '2. Semáforo Obrigatórias' },
                { id: 'orientacao' as const, label: '3. Orientação' },
                { id: 'dossie' as const, label: '4. Pesquisa & Extensão' },
                { id: 'pesquisa' as const, label: '4A. Pesquisa' },
                { id: 'extensao' as const, label: '4B. Extensão' },
                { id: 'comparacao' as const, label: `5. Comparação (${semComp} × ${semestre})` },
                { id: 'ata' as const, label: '6. Ata Executiva' }
              ].map(t => {
                const active = rel6Tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setRel6Tab(t.id)}
                    className={`rel-subtab ${active ? 'on' : ''}`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() =>
                onQuickPrint({
                  mode: 'mapa_rel6',
                  rel6Id: 'todos',
                  pesqAnchor,
                  extOrder,
                  filterDocente,
                  filterTurno,
                  searchQuery
                })
              }
              className="btn btn-primary btn-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir Todos (6)
            </button>
          </div>

          {renderRel6Screen()}
        </div>
      )}

      {/* DB-BACKED CREATE ROW MODAL */}
      {showNewRowModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 modal-backdrop-enter"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mapa-new-row-title"
          onClick={e => {
            if (e.target === e.currentTarget) setShowNewRowModal(false);
          }}
        >
          <div
            className="w-full max-w-lg rounded-2xl border p-5 shadow-2xl space-y-4 modal-panel-enter"
            style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
          >
            <div className="flex items-center justify-between">
              <h3 id="mapa-new-row-title" className="text-base font-semibold m-0">
                Nova Linha na Aba &ldquo;{dadoTabLabelPrintMap[dadoTab]}&rdquo; ({semestre})
              </h3>
              <button
                type="button"
                onClick={() => setShowNewRowModal(false)}
                aria-label="Fechar modal"
                className="p-1 rounded-lg hover:bg-[var(--paper-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="new-row-doc" className="font-semibold">Docente</label>
                  <button
                    type="button"
                    onClick={() => setNewRowDocManual(v => !v)}
                    className="text-[11px] underline cursor-pointer"
                    style={{ color: 'var(--brand)' }}
                  >
                    {newRowDocManual ? 'Selecionar do catálogo' : 'Digitar manualmente'}
                  </button>
                </div>
                {newRowDocManual ? (
                  <input
                    id="new-row-doc"
                    value={newRowDoc}
                    onChange={e => setNewRowDoc(e.target.value)}
                    placeholder="Nome completo do docente"
                    className="w-full px-2.5 py-1.5 rounded-lg border"
                    style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                  />
                ) : (
                  <select
                    id="new-row-doc"
                    value={newRowDoc}
                    onChange={e => setNewRowDoc(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border"
                    style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                  >
                    {sortedDocentesDb.map(d => (
                      <option key={d.id} value={d.nome}>
                        {d.nome} ({d.apelido})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {(dadoTab === 'disciplinas' || dadoTab === 'optativas') && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="new-row-cod" className="font-semibold">
                      Disciplina / Código (padrão SSN00...)
                    </label>
                    <button
                      type="button"
                      onClick={() => setNewRowCodManual(v => !v)}
                      className="text-[11px] underline cursor-pointer"
                      style={{ color: 'var(--brand)' }}
                    >
                      {newRowCodManual ? 'Selecionar do catálogo' : 'Digitar código/nome'}
                    </button>
                  </div>
                  {newRowCodManual ? (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        id="new-row-cod"
                        value={newRowCod}
                        onChange={e => setNewRowCod(e.target.value.toUpperCase())}
                        placeholder="Ex.: SSN00298"
                        className="px-2.5 py-1.5 rounded-lg border font-mono"
                        style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                      />
                      <input
                        aria-label="Nome da disciplina"
                        value={newRowDiscNome}
                        onChange={e => setNewRowDiscNome(e.target.value)}
                        placeholder="Nome da disciplina"
                        className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border"
                        style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                      />
                    </div>
                  ) : (
                    <select
                      id="new-row-cod"
                      value={newRowCod}
                      onChange={e => {
                        const val = e.target.value;
                        setNewRowCod(val);
                        const found = state.catalogoDisciplinas.find(
                          c => toCodCompleto(c.codigo) === toCodCompleto(val)
                        );
                        if (found) setNewRowDiscNome(found.nome);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border"
                      style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                    >
                      {sortedCatalogoDb.map(c => (
                        <option key={c.codigo} value={c.codigo}>
                          {c.codigo} — {c.nome}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {(dadoTab === 'disciplinas' || dadoTab === 'optativas') && (
                <div>
                  <label htmlFor="new-row-turno" className="block font-semibold mb-1">Turno</label>
                  <select
                    id="new-row-turno"
                    value={newRowTurno}
                    onChange={e => setNewRowTurno(e.target.value as TurnoPreferencia)}
                    className="w-full px-2.5 py-1.5 rounded-lg border"
                    style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                  >
                    <option value="Vespertino">Vespertino</option>
                    <option value="Noturno">Noturno</option>
                    <option value="Ambas">Ambas</option>
                  </select>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewRowModal(false)}
                className="px-3.5 py-1.5 rounded-lg text-xs border cursor-pointer"
                style={{ borderColor: 'var(--line-2)' }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleCreateRowConfirm}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold text-[#F3F8F1] cursor-pointer"
                style={{ backgroundColor: 'var(--brand)' }}
              >
                Adicionar Linha
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SIMULAR GRADE PELO FORMULARIO MODAL */}
      {showSimularGrade && (() => {
        const gradeSimulada = simularGradePeloFormulario(state, semestre);
        const conflitos = computeGradeConflicts(gradeSimulada, state.docentes);
        const obrCat = state.catalogoDisciplinas.filter(
          d => d.tipo === 'Obrigatoria' && d.codCurto !== 'DISPENSADO'
        );
        const simSet = new Set(gradeSimulada.map(g => toCodCompleto(g.cod)));
        const cobertas = obrCat.filter(d => simSet.has(toCodCompleto(d.codigo))).length;
        const coberturaObrigatoriasPct = Math.round((cobertas / Math.max(1, obrCat.length)) * 100);
        const disciplinasSemAlocacao = (state.mapaPorSemestre[semestre]?.disciplinas || []).filter(
          d =>
            toCodCompleto(d.codDisciplina) !== 'DISPENSADO' &&
            !simSet.has(toCodCompleto(d.codDisciplina))
        );
        const sim = {
          gradeSimulada,
          conflitos,
          coberturaObrigatoriasPct,
          disciplinasSemAlocacao
        };
        const slotsTurno = sim.gradeSimulada.filter(g =>
          simTurno === 'V' ? /^1[46]/.test(g.hor) : !/^1[46]/.test(g.hor)
        );
        return (
          <div
            className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 modal-backdrop-enter"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sim-grade-title"
            onClick={e => {
              if (e.target === e.currentTarget) setShowSimularGrade(false);
            }}
          >
            <div
              className="w-full max-w-4xl rounded-2xl border p-5 shadow-2xl space-y-4 max-h-[90vh] flex flex-col modal-panel-enter"
              style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 id="sim-grade-title" className="text-base font-semibold m-0">
                    Simulação Não-Destrutiva da Grade pelo Formulário ({semestre})
                  </h3>
                  <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--ink-3)' }}>
                    {sim.gradeSimulada.length} turma(s) simulada(s) · {sim.conflitos.size} choque(s) potencial(is) · {sim.coberturaObrigatoriasPct}% obrigatórias cobertas · {sim.disciplinasSemAlocacao.length} escolha(s) sem encaixe automático.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSimularGrade(false)}
                  aria-label="Fechar simulação"
                  className="p-1 rounded-lg hover:bg-[var(--paper-2)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setSimTurno('V')}
                  className="px-3 py-1 rounded-lg font-semibold border cursor-pointer"
                  style={{
                    backgroundColor: simTurno === 'V' ? 'var(--brand-soft)' : 'var(--paper-0)',
                    borderColor: simTurno === 'V' ? 'var(--brand)' : 'var(--line-1)',
                    color: simTurno === 'V' ? 'var(--brand-text)' : 'var(--ink-2)'
                  }}
                >
                  Vespertino (14h–18h)
                </button>
                <button
                  type="button"
                  onClick={() => setSimTurno('N')}
                  className="px-3 py-1 rounded-lg font-semibold border cursor-pointer"
                  style={{
                    backgroundColor: simTurno === 'N' ? 'var(--brand-soft)' : 'var(--paper-0)',
                    borderColor: simTurno === 'N' ? 'var(--brand)' : 'var(--line-1)',
                    color: simTurno === 'N' ? 'var(--brand-text)' : 'var(--ink-2)'
                  }}
                >
                  Noturno (18h–22h)
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-3">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                      <th className="py-2 px-3 text-left">Código</th>
                      <th className="py-2 px-3 text-left">Turma</th>
                      <th className="py-2 px-3 text-left">Sala</th>
                      <th className="py-2 px-3 text-left">Dia / Horário</th>
                      <th className="py-2 px-3 text-left">Docente</th>
                      <th className="py-2 px-3 text-left">Situação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
                    {slotsTurno.map(row => (
                      <tr
                        key={row.id}
                        style={{ backgroundColor: sim.conflitos.has(row.id) ? 'var(--danger-bg)' : undefined }}
                      >
                        <td className="py-1.5 px-3">
                          <div className="font-mono font-bold">{toCodCompleto(row.cod)}</div>
                          {getNomeDisciplinaGrade(row, state.catalogoDisciplinas) && (
                            <div className="text-[10.5px]" style={{ color: 'var(--ink-3)' }}>
                              {getNomeDisciplinaGrade(row, state.catalogoDisciplinas)}
                            </div>
                          )}
                        </td>
                        <td className="py-1.5 px-3">{row.turma}</td>
                        <td className="py-1.5 px-3">{row.sala}</td>
                        <td className="py-1.5 px-3">{row.dia + 1}ª feira · {row.hor}</td>
                        <td className="py-1.5 px-3 font-medium">{row.prof}</td>
                        <td className="py-1.5 px-3">
                          {sim.conflitos.has(row.id) ? (
                            <span className="font-semibold" style={{ color: 'var(--danger)' }}>
                              Choque detectado
                            </span>
                          ) : (
                            <span style={{ color: 'var(--brand-text)' }}>OK</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--line-1)' }}>
                <button
                  type="button"
                  onClick={() => setShowSimularGrade(false)}
                  className="px-3.5 py-1.5 rounded-lg text-xs border cursor-pointer"
                  style={{ borderColor: 'var(--line-2)' }}
                >
                  Fechar Simulação
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateState(
                      prev => construirGradeDoFormulario(prev, semestre),
                      `Grade de ${semestre} atualizada a partir da simulação do Formulário.`
                    );
                    setShowSimularGrade(false);
                  }}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold text-[#F3F8F1] cursor-pointer"
                  style={{ backgroundColor: 'var(--brand)' }}
                >
                  Aplicar Grade Simulada em {semestre}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
