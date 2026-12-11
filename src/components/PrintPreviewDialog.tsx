import React, { useEffect, useState } from 'react';
import { Download, Printer, SlidersHorizontal, X } from 'lucide-react';
import {
  avaliarCapacidadeAlocacao,
  buildDossiesAnuaisAno,
  computeActiveAfastamentos,
  computeCoberturaObrigatorias,
  computeComparacaoSemestres,
  computeDemandaMapa,
  computeDossiePesquisaExtensao,
  computeFilaCrossCheck,
  computeHorasDocente,
  computePrevisaoFormulario,
  computeProjecaoVsGrade,
  computeResumoDocente,
  getNomeDisciplinaGrade,
  groupDisciplinasMapa,
  isAfastamentoAtivoNoSemestre,
  sugerirAcoesSalaAlocacao,
  TOLERANCIA_CADEIRAS_LUGARES
} from '../domain/integration';
import {
  chaveNormalizada,
  encontrarDocenteCanonico,
  formatCargoCompleto,
  sortRecords,
  toCodCompleto,
  toCodCurto
} from '../domain/normalization';
import type { AlocacaoGrade, PrintMode, PrintRequest, UnifiedPlatformState } from '../domain/types';
import { buildPrintableHtmlDocument, executeElementPrint } from '../utils/printSheet';

interface PrintPreviewDialogProps {
  open: boolean;
  request: PrintRequest | null;
  state: UnifiedPlatformState;
  semestre: string;
  onClose: () => void;
  onToast?: (msg: string, kind?: 'ok' | 'err' | 'info') => void;
}

const DIAS = ['', '2ª feira', '3ª feira', '4ª feira', '5ª feira', '6ª feira'];
const DIAS_UPPER = ['', 'SEGUNDA', 'TERÇA', 'QUARTA', 'QUINTA', 'SEXTA'];

const PRINT_MODES: Array<{ id: PrintMode; label: string; group: 'Mapa' | 'Planejamento' | 'Unificado' }> = [
  { id: 'dossie_unificado', label: 'Dossiê Executivo Unificado', group: 'Unificado' },
  { id: 'resumo_docente', label: 'Resumo Individual por Docente', group: 'Unificado' },
  { id: 'historico', label: 'Sistema · Histórico Operacional (100 registros)', group: 'Unificado' },
  { id: 'mapa_rel6', label: 'Mapa · Relatórios Analíticos (1–6 + 4A/4B)', group: 'Mapa' },
  { id: 'mapa_aba', label: 'Mapa · Aba Específica (Personalizada)', group: 'Mapa' },
  { id: 'mapa_entregas', label: 'Mapa · Relatório de Entregas (9 Indicadores)', group: 'Mapa' },
  { id: 'grade_turmas', label: 'Planejamento · Grade Semanal (Matriz / Lista)', group: 'Planejamento' },
  { id: 'grade_salas', label: 'Planejamento · Ensalamento por Sala (Legado / Porta)', group: 'Planejamento' },
  { id: 'grade_docente', label: 'Planejamento · Agenda & CH por Docente', group: 'Planejamento' },
  { id: 'grade_eventos', label: 'Planejamento · Eventos & Plenárias (EV)', group: 'Planejamento' },
  { id: 'afastamentos', label: 'Planejamento · Afastamentos & Licenças', group: 'Planejamento' },
  { id: 'fila_optativas', label: 'Planejamento · Fila de Optativas × Mapa', group: 'Planejamento' },
  { id: 'projecao_coordenacao', label: 'Planejamento · Projeção da Coordenação', group: 'Planejamento' },
  { id: 'previsao_formulario', label: 'Histórico · Previsão de Respostas', group: 'Unificado' },
  { id: 'dossie_anual_docente', label: 'Histórico · Dossiê Anual Docente', group: 'Unificado' }
];

const MAPA_ABAS = [
  'Disciplinas',
  'Optativas',
  'Orientacao',
  'Pesquisa',
  'Extensao',
  'Licencas',
  'Sugestoes',
  'Identificacao'
];

const REL6_OPTIONS = [
  { id: 'alocacao', label: '1. Alocação de Encargos' },
  { id: 'cobertura', label: '2. Semáforo Cobertura (36 Obrigatórias)' },
  { id: 'orientacao', label: '3. Capacidade de Orientação + Temas' },
  { id: 'dossie', label: '4. Dossiê Pesquisa & Extensão Consolidado' },
  { id: 'pesquisa', label: '4A. Pesquisa Consolidada (Separada)' },
  { id: 'extensao', label: '4B. Extensão Consolidada (Separada)' },
  { id: 'comparacao', label: '5. Comparação entre Semestres' },
  { id: 'ata', label: '6. Ata Executiva & Sugestões' },
  { id: 'todos', label: 'Imprimir Todos os 6 Relatórios' }
] as const;

export const PrintPreviewDialog: React.FC<PrintPreviewDialogProps> = ({
  open,
  request,
  state,
  semestre,
  onClose,
  onToast
}) => {
  const [mode, setMode] = useState<PrintMode>(request?.mode || 'dossie_unificado');
  const [abaMapa, setAbaMapa] = useState<string>(request?.abaMapa || 'Disciplinas');
  const [docenteNome, setDocenteNome] = useState<string>(
    request?.docenteNome || state.docentes[0]?.nome || ''
  );
  const [salaFiltro, setSalaFiltro] = useState<string>(request?.salaFiltro || '');
  const [rel6Id, setRel6Id] = useState<NonNullable<PrintRequest['rel6Id']>>(
    request?.rel6Id || 'alocacao'
  );
  const [oriModo, setOriModo] = useState<'vagas' | 'indisp' | 'todos'>(request?.oriModo || 'vagas');
  const [pesqAnchor, setPesqAnchor] = useState<'nucleo' | 'pesquisadores' | 'linhas'>(
    request?.pesqAnchor || 'nucleo'
  );
  const [extOrder, setExtOrder] = useState<
    'tipo_projeto' | 'curso_primeiro' | 'titulo' | 'coordenacao'
  >(request?.extOrder || 'tipo_projeto');
  const [ocultarSemInteresse, setOcultarSemInteresse] = useState<boolean>(
    request?.ocultarSemInteresse ?? true
  );
  const [gradeLayout, setGradeLayout] = useState<'matriz_completa' | 'matriz_turno' | 'lista'>(
    request?.gradeLayout || 'matriz_completa'
  );
  const [ensalamentoLayout, setEnsalamentoLayout] = useState<
    'legado_completo' | 'legado_turno' | 'cards'
  >(request?.ensalamentoLayout || 'legado_completo');
  const [somenteComTurmas, setSomenteComTurmas] = useState<boolean>(
    request?.somenteComTurmas ?? false
  );
  const [agrupamentoMapa, setAgrupamentoMapa] = useState<
    'nenhum' | 'docente' | 'codigo' | 'disciplina'
  >(request?.agrupamentoMapa || 'nenhum');
  const [sortCol, setSortCol] = useState<string>(request?.sortCol || '');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>(request?.sortDir || 'asc');
  const [filterDocente, setFilterDocente] = useState<string>(request?.filterDocente || '');
  const [filterTurno, setFilterTurno] = useState<string>(request?.filterTurno || '');
  const [searchQuery, setSearchQuery] = useState<string>(request?.searchQuery || '');

  useEffect(() => {
    if (request) {
      setMode(request.mode);
      if (request.abaMapa) setAbaMapa(request.abaMapa);
      if (request.docenteNome) setDocenteNome(request.docenteNome);
      if (request.salaFiltro !== undefined) setSalaFiltro(request.salaFiltro);
      if (request.rel6Id) setRel6Id(request.rel6Id);
      setOriModo(request.oriModo || (request.mode === 'mapa_rel6' ? 'todos' : 'vagas'));
      if (request.pesqAnchor) setPesqAnchor(request.pesqAnchor);
      if (request.extOrder) setExtOrder(request.extOrder);
      if (request.ocultarSemInteresse !== undefined) {
        setOcultarSemInteresse(request.ocultarSemInteresse);
      }
      setGradeLayout(request.gradeLayout || 'matriz_completa');
      setEnsalamentoLayout(request.ensalamentoLayout || 'legado_completo');
      setSomenteComTurmas(Boolean(request.somenteComTurmas));
      setAgrupamentoMapa(
        request.agrupamentoMapa || (request.abaMapa === 'Disciplinas' ? 'docente' : 'nenhum')
      );
      setSortCol(
        request.sortCol || (request.mode === 'afastamentos' ? 'ano' : '')
      );
      setSortDir(
        request.sortDir || (request.mode === 'afastamentos' ? 'desc' : 'asc')
      );
      setFilterDocente(request.filterDocente || '');
      setFilterTurno(request.filterTurno || '');
      setSearchQuery(request.searchQuery || '');
    }
  }, [request]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const mapa = state.mapaPorSemestre[semestre];
  const grade = state.gradesPorSemestre[semestre] || [];
  const semComp = state.semestreComparacao || '2026.2';

  const matchesScreenFilter = (doc: string, extra = '', turnoVal = '') => {
    if (filterDocente) {
      const targetDoc = state.docentes.find(
        d => chaveNormalizada(d.nome) === chaveNormalizada(filterDocente)
      );
      const docKey = chaveNormalizada(doc);
      const nomeKey = chaveNormalizada(filterDocente);
      const apelidoKey = targetDoc ? chaveNormalizada(targetDoc.apelido) : '';
      if (!docKey.includes(nomeKey) && (!apelidoKey || !docKey.includes(apelidoKey))) {
        return false;
      }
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
      if (!chaveNormalizada(`${doc} ${extra} ${turnoVal}`).includes(q)) return false;
    }
    return true;
  };

  const activeOrderSummary = [
    sortCol ? `Ordem: ${sortCol} (${sortDir === 'asc' ? 'A–Z' : 'Z–A'})` : 'Ordem alfabética (A–Z)',
    filterDocente ? `Docente: ${filterDocente}` : '',
    filterTurno ? `Turno: ${filterTurno}` : '',
    searchQuery ? `Busca: "${searchQuery}"` : ''
  ]
    .filter(Boolean)
    .join(' · ');

  const handleDownloadHtml = () => {
    const el = document.getElementById('ssn-print-sheet');
    if (!el) return;
    const html = buildPrintableHtmlDocument({
      title: `SSN UFF · Impressão ${semestre}`,
      bodyHtml: el.innerHTML,
      orientation: 'landscape'
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `impressao_ssn_${mode}_${semestre}.html`;
    a.click();
    URL.revokeObjectURL(url);
    onToast?.('Arquivo HTML A4 gerado com sucesso.', 'ok');
  };

  const renderHeader = (tituloDoc: string, subDoc: string) => (
    <div className="border-b-2 border-[#245A1F] pb-3 mb-4 flex justify-between items-end gap-4">
      <div>
        <p className="uppercase tracking-widest text-[10px] font-bold text-[#245A1F] m-0">
          Universidade Federal Fluminense · Escola de Serviço Social · Departamento SSN
        </p>
        <h2 className="text-lg font-bold m-0 mt-1 text-[#0C1A10]">{tituloDoc}</h2>
        <p className="text-[11px] text-[#46584A] m-0 mt-0.5">{subDoc}</p>
        <p className="text-[10px] text-[#245A1F] font-semibold m-0 mt-0.5">{activeOrderSummary}</p>
      </div>
      <div className="text-right text-[11px] text-[#46584A] tabular-nums shrink-0">
        <div>
          Semestre: <strong>{semestre}</strong> ({state.statusGrades[semestre] || 'rascunho'})
        </div>
        <div>Base de Ref.: {semComp} · Emitido em {new Date().toLocaleDateString('pt-BR')}</div>
      </div>
    </div>
  );

  const renderFooter = () => (
    <div className="mt-5 pt-2 border-t border-[#D9E3D3] flex justify-between text-[10px] text-[#46584A]">
      <span>SSN/UFF · Plataforma Integrada v{state.versaoSistema} (Zero PII: SIAPE/E-mail omitidos)</span>
      <span>Semestre {semestre} · Base {semComp}</span>
    </div>
  );

  const renderTotalRow = (colSpan: number, label: string, valor: string) => (
    <tr className="total-row-gold total-row">
      <td colSpan={Math.max(1, colSpan - 1)} className="border border-[#D4A017] px-2 py-1.5">
        {label}
      </td>
      <td className="border border-[#D4A017] px-2 py-1.5 text-right tabular-nums">{valor}</td>
    </tr>
  );

  const renderDossiePesqExtBlock = (
    showPesq: boolean,
    showExt: boolean
  ) => {
    const dossie = computeDossiePesquisaExtensao(state, semestre, extOrder);
    return (
      <div className="space-y-4">
        {showPesq && (
          <div>
            <h3 className="text-sm font-bold text-[#1B4332] mb-1.5">
              Pesquisa Consolidada por Núcleo/Grupo (Coluna Docente omitida · Âncora: {pesqAnchor})
            </h3>
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#245A1F] text-white">
                  {pesqAnchor === 'pesquisadores' ? (
                    <>
                      <th className="border border-[#B9C7B2] px-2 py-1.5">Pesquisadores/as SSN</th>
                      <th className="border border-[#B9C7B2] px-2 py-1.5">Núcleo / Grupo</th>
                      <th className="border border-[#B9C7B2] px-2 py-1.5">Linhas de Pesquisa</th>
                    </>
                  ) : pesqAnchor === 'linhas' ? (
                    <>
                      <th className="border border-[#B9C7B2] px-2 py-1.5">Linhas de Pesquisa</th>
                      <th className="border border-[#B9C7B2] px-2 py-1.5">Núcleo / Grupo</th>
                      <th className="border border-[#B9C7B2] px-2 py-1.5">Pesquisadores/as SSN</th>
                    </>
                  ) : (
                    <>
                      <th className="border border-[#B9C7B2] px-2 py-1.5">Núcleo / Grupo</th>
                      <th className="border border-[#B9C7B2] px-2 py-1.5">Pesquisadores/as SSN</th>
                      <th className="border border-[#B9C7B2] px-2 py-1.5">Linhas de Pesquisa</th>
                    </>
                  )}
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Externos</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Bolsas</th>
                </tr>
              </thead>
              <tbody>
                {dossie.pesquisa.map((p, idx) => (
                  <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                    {pesqAnchor === 'pesquisadores' ? (
                      <>
                        <td className="border border-[#D9E3D3] px-2 py-1">{p.pesquisadoresUnificados}</td>
                        <td className="border border-[#D9E3D3] px-2 py-1 font-semibold">{p.nucleoGrupo}</td>
                        <td className="border border-[#D9E3D3] px-2 py-1">{p.linhasUnificadas}</td>
                      </>
                    ) : pesqAnchor === 'linhas' ? (
                      <>
                        <td className="border border-[#D9E3D3] px-2 py-1">{p.linhasUnificadas}</td>
                        <td className="border border-[#D9E3D3] px-2 py-1 font-semibold">{p.nucleoGrupo}</td>
                        <td className="border border-[#D9E3D3] px-2 py-1">{p.pesquisadoresUnificados}</td>
                      </>
                    ) : (
                      <>
                        <td className="border border-[#D9E3D3] px-2 py-1 font-semibold">{p.nucleoGrupo}</td>
                        <td className="border border-[#D9E3D3] px-2 py-1">{p.pesquisadoresUnificados}</td>
                        <td className="border border-[#D9E3D3] px-2 py-1">{p.linhasUnificadas}</td>
                      </>
                    )}
                    <td className="border border-[#D9E3D3] px-2 py-1">{p.docentesExternos}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1">
                      <div>{p.bolsas}</div>
                    </td>
                  </tr>
                ))}
                {renderTotalRow(
                  5,
                  'Totais (Pesquisa Consolidada)',
                  `${dossie.pesquisa.length} núcleo(s) distintos`
                )}
              </tbody>
            </table>
          </div>
        )}

        {showExt && (
          <div>
            <h3 className="text-sm font-bold text-[#1B4332] mb-1.5">
              Extensão Consolidada por Ação (Ordenação: {extOrder.replace('_', ' ')})
            </h3>
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#245A1F] text-white">
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Tipo</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Título da Ação</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Coordenação Unificada</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Período</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Bolsas</th>
                </tr>
              </thead>
              <tbody>
                {dossie.extensao.map((ex, idx) => (
                  <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                    <td className="border border-[#D9E3D3] px-2 py-1 font-semibold">{ex.tipo}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1 font-medium">{ex.tituloAcao}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1">{ex.coordenacaoUnificada}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1 tabular-nums">{ex.periodos}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1">{ex.bolsas}</td>
                  </tr>
                ))}
                {renderTotalRow(
                  5,
                  'Totais (Extensão Consolidada)',
                  `${dossie.extensao.length} ação(ões) distintas`
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  const renderRel6Block = (id: NonNullable<PrintRequest['rel6Id']>) => {
    const blocks: React.ReactNode[] = [];
    const targetIds: Array<Exclude<NonNullable<PrintRequest['rel6Id']>, 'todos'>> =
      id === 'todos'
        ? ['alocacao', 'cobertura', 'orientacao', 'dossie', 'comparacao', 'ata']
        : [id];

    for (const rid of targetIds) {
      if (rid === 'alocacao') {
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
        blocks.push(
          <div key="rel-aloc" className="space-y-2 mb-5">
            <h3 className="text-sm font-bold text-[#1B4332]">
              1. Alocação de Encargos Didáticos × Dispensas por Cargo
            </h3>
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#245A1F] text-white">
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Código</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Disciplina</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Interessados no Mapa ({semestre})</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.codCurto} className={i % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                    <td className="border border-[#D9E3D3] px-2 py-1 font-mono">{r.codCompleto}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1 font-medium">{r.nomeDisciplina}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1">
                      {r.interessados.map(x => `${x.apelido} (${x.turno})`).join(', ')}
                    </td>
                  </tr>
                ))}
                {renderTotalRow(
                  3,
                  `Dispensados por chefia: ${dem.dispensados.map(d => `${d.apelido} (${d.cargo})`).join(', ') || 'Nenhum'}`,
                  `${rows.length} disciplina(s) com escolha`
                )}
              </tbody>
            </table>
          </div>
        );
      }

      if (rid === 'cobertura') {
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
        blocks.push(
          <div key="rel-cob" className="space-y-2 mb-5">
            <h3 className="text-sm font-bold text-[#1B4332]">
              2. Semáforo de Cobertura das {cob.totalObr} Obrigatórias ({cob.pctCob}% com indicação)
            </h3>
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#245A1F] text-white">
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Código</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Disciplina</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Status</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Indicações no Mapa</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Alocação na Grade</th>
                </tr>
              </thead>
              <tbody>
                {itensSorted.map((it, i) => (
                  <tr key={it.codigo} className={i % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                    <td className="border border-[#D9E3D3] px-2 py-1 font-mono">{it.codigo}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1 font-medium">{it.nome}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1 font-semibold">
                      {it.statusKey === 'sem' ? (
                        <span className="text-[#991B1B]">Sem indicação</span>
                      ) : it.statusKey === 'multiplo' ? (
                        <span className="text-[#8A6A0C]">Concorrência</span>
                      ) : (
                        <span className="text-[#245A1F]">Coberta</span>
                      )}
                    </td>
                    <td className="border border-[#D9E3D3] px-2 py-1">
                      {it.docentesMapa.join(', ') || '—'}
                    </td>
                    <td className="border border-[#D9E3D3] px-2 py-1">
                      {it.turmasGrade.join(' · ') || 'Não alocada'}
                    </td>
                  </tr>
                ))}
                {renderTotalRow(
                  5,
                  `Resumo Semáforo: ${cob.semInd} sem indicação · ${cob.simples} simples · ${cob.multiplas} com concorrência`,
                  `${cob.cobertas}/${cob.totalObr} (${cob.pctCob}%)`
                )}
              </tbody>
            </table>
          </div>
        );
      }

      if (rid === 'orientacao') {
        const allRows = sortRecords(
          (mapa?.orientacao || []).filter(r => matchesScreenFilter(r.docente, r.temas)),
          r => (sortCol === 'vagas' ? r.vagasProximoPeriodo : r.docente),
          sortDir
        );
        const comVagas = allRows.filter(
          r => /^\d+$/.test(r.vagasProximoPeriodo) && Number(r.vagasProximoPeriodo) > 0
        );
        const indisp = allRows.filter(r => !comVagas.includes(r));
        const rows =
          oriModo === 'vagas' ? comVagas : oriModo === 'indisp' ? indisp : allRows;
        blocks.push(
          <div key="rel-ori" className="space-y-2 mb-5">
            <h3 className="text-sm font-bold text-[#1B4332]">
              3. Capacidade de Orientação (TCC &amp; Pós){' '}
              {oriModo === 'vagas'
                ? `— Somente com Vagas (${comVagas.length})`
                : oriModo === 'indisp'
                ? `— Sem Disponibilidade / Justificativas (${indisp.length})`
                : `· ${comVagas.length} c/ vagas · ${indisp.length} indisponível(eis)`}
            </h3>
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#245A1F] text-white">
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Docente</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Vagas Próx.</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Grad. / Pós</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">
                    {oriModo === 'indisp' ? 'Justificativa' : 'Temas ou Justificativa'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id} className={i % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                    <td className="border border-[#D9E3D3] px-2 py-1 font-medium">{r.docente}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1 tabular-nums font-bold">{r.vagasProximoPeriodo}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1 tabular-nums">
                      {r.orientandosAtuais} Grad · {r.orientandosPosGraduacao} Pós
                    </td>
                    <td className="border border-[#D9E3D3] px-2 py-1">
                      {oriModo === 'indisp' ? r.justificativa || 'Sem justificativa registrada' : r.temas || r.justificativa || '—'}
                    </td>
                  </tr>
                ))}
                {renderTotalRow(
                  4,
                  `Total (${rows.length} docente(s) listado(s) · ${semestre})`,
                  `${rows.reduce((a, b) => a + (/^\d+$/.test(b.vagasProximoPeriodo) ? Number(b.vagasProximoPeriodo) : 0), 0)} vaga(s)`
                )}
              </tbody>
            </table>
          </div>
        );
      }

      if (rid === 'dossie') {
        blocks.push(<div key="rel-dos">{renderDossiePesqExtBlock(true, true)}</div>);
      }

      if (rid === 'pesquisa') {
        blocks.push(<div key="rel-pesq">{renderDossiePesqExtBlock(true, false)}</div>);
      }

      if (rid === 'extensao') {
        blocks.push(<div key="rel-ext">{renderDossiePesqExtBlock(false, true)}</div>);
      }

      if (rid === 'comparacao') {
        const cmp = computeComparacaoSemestres(state, semestre, semComp);
        blocks.push(
          <div key="rel-cmp" className="space-y-2 mb-5">
            <h3 className="text-sm font-bold text-[#1B4332]">
              5. Comparação entre Semestres: Base {cmp.semBase} × Ativo {cmp.semAtual}
            </h3>
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#245A1F] text-white">
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Indicador Analítico</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5 text-right">{cmp.semBase} (Base)</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5 text-right">{cmp.semAtual} (Atual)</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5 text-right">Variação</th>
                </tr>
              </thead>
              <tbody>
                {cmp.linhas.map((l, i) => (
                  <tr key={l.indicador} className={i % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                    <td className="border border-[#D9E3D3] px-2 py-1 font-medium">{l.indicador}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1 text-right tabular-nums">{l.anterior}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1 text-right tabular-nums font-bold">{l.atual}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1 text-right tabular-nums font-bold">
                      {l.deltaTxt}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }

      if (rid === 'ata') {
        const ativos = state.docentes.filter(d => d.ativo);
        const respSet = new Set((mapa?.identificacao || []).map(i => chaveNormalizada(i.docente)));
        const valSet = new Set((mapa?.validacoes || []).map(v => chaveNormalizada(v.nome)));
        const pendentes = ativos.filter(
          d => !respSet.has(chaveNormalizada(d.nome)) && !valSet.has(chaveNormalizada(d.nome))
        );
        const adesaoPct = ativos.length
          ? Math.round(((ativos.length - pendentes.length) / ativos.length) * 100)
          : 0;
        const dispensas = (mapa?.disciplinas || []).filter(d => d.codDisciplina === 'DISPENSADO').length;
        const afastCount = computeActiveAfastamentos(state.afastamentos, mapa, semestre, state.docentes).filter(
          a => isAfastamentoAtivoNoSemestre(a, semestre)
        ).length;
        blocks.push(
          <div key="rel-ata" className="space-y-2 mb-5">
            <h3 className="text-sm font-bold text-[#1B4332]">
              6. Ata Executiva de Adesão, Cargos &amp; Sugestões ({semestre})
            </h3>
            <div className="grid grid-cols-4 gap-2 text-[10.5px] mb-2">
              <div className="p-2 border border-[#D9E3D3] rounded bg-[#F5F8F3]">
                Adesão Total: <strong>{adesaoPct}%</strong> ({ativos.length - pendentes.length}/{ativos.length})
              </div>
              <div className="p-2 border border-[#D9E3D3] rounded bg-[#F5F8F3]">
                Dispensas Chefia: <strong>{dispensas}</strong>
              </div>
              <div className="p-2 border border-[#D9E3D3] rounded bg-[#F5F8F3]">
                Afastamentos Ativos: <strong>{afastCount}</strong>
              </div>
              <div className="p-2 border border-[#D9E3D3] rounded bg-[#F5F8F3]">
                Pendentes: <strong>{pendentes.length}</strong>
              </div>
            </div>
            <p className="text-[11px]">
              <strong>Pendentes de envio/validação:</strong>{' '}
              {pendentes.slice(0, 10).map(p => p.apelido).join(', ') || 'Nenhum'}
              {pendentes.length > 10 ? ` e +${pendentes.length - 10}...` : ''}
            </p>
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#245A1F] text-white">
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Docente</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Sugestão Registrada para o Colegiado</th>
                </tr>
              </thead>
              <tbody>
                {(mapa?.sugestoes || []).map((s, i) => (
                  <tr key={s.id} className={i % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                    <td className="border border-[#D9E3D3] px-2 py-1 font-medium">{s.docente}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1">{s.sugestao}</td>
                  </tr>
                ))}
                {renderTotalRow(
                  2,
                  'Totais (Ata Executiva)',
                  `${mapa?.sugestoes.length || 0} sugestão(ões)`
                )}
              </tbody>
            </table>
          </div>
        );
      }
    }

    return <>{blocks}</>;
  };

  const renderBody = () => {
    if (mode === 'resumo_docente') {
      const dossie = computeResumoDocente(state, semestre, docenteNome || state.docentes[0]?.nome || '');
      if (!dossie) return <p>Selecione um docente para visualizar o resumo individual.</p>;
      return (
        <>
          {renderHeader(
            `Resumo Individual Docente — ${dossie.docente.nome}`,
            `Dossiê unificado Mapa de Produção + Grade & CH (${dossie.docente.apelido})`
          )}
          <div className="grid grid-cols-3 gap-2 mb-4 text-[11px] bg-[#F5F8F3] p-3 rounded-lg border border-[#D9E3D3]">
            <div><strong>Vínculo:</strong> {dossie.docente.tipo}</div>
            <div><strong>Situação Mapa:</strong> {dossie.situacaoMapa}</div>
            <div><strong>Cargo:</strong> {dossie.cargo}</div>
            <div><strong>Nível:</strong> {dossie.nivel}</div>
            <div><strong>Licença Próx. Sem.:</strong> {dossie.licencaProxSem}</div>
            <div><strong>Carga Horária Grade:</strong> {dossie.chAlocada}h / {dossie.chLimite}h</div>
            <div><strong>Último Envio:</strong> {dossie.ultimoEnvio}</div>
          </div>

          <h3 className="text-sm font-bold text-[#1B4332] mb-1">Turmas Alocadas na Grade ({semestre})</h3>
          <table className="w-full border-collapse text-[11px] mb-3">
            <thead>
              <tr className="bg-[#245A1F] text-white">
                <th className="border border-[#B9C7B2] px-2 py-1">Cód / Turma</th>
                <th className="border border-[#B9C7B2] px-2 py-1">Período</th>
                <th className="border border-[#B9C7B2] px-2 py-1">Sala</th>
                <th className="border border-[#B9C7B2] px-2 py-1">Dia / Horário</th>
              </tr>
            </thead>
            <tbody>
              {dossie.turmasGrade.length === 0 ? (
                <tr><td colSpan={4} className="border border-[#D9E3D3] px-2 py-2">Sem turmas alocadas na Grade.</td></tr>
              ) : (
                dossie.turmasGrade.map(t => {
                  const discNome = getNomeDisciplinaGrade(t, state.catalogoDisciplinas);
                  return (
                    <tr key={t.id}>
                      <td className="border border-[#D9E3D3] px-2 py-1">
                        <span className="font-mono font-semibold">{toCodCompleto(t.cod)} {t.turma}</span>
                        {discNome ? ` — ${discNome}` : ''}
                      </td>
                      <td className="border border-[#D9E3D3] px-2 py-1">{t.per}</td>
                      <td className="border border-[#D9E3D3] px-2 py-1">{t.sala}</td>
                      <td className="border border-[#D9E3D3] px-2 py-1">{DIAS[t.dia]} · {t.hor}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>

          <h3 className="text-sm font-bold text-[#1B4332] mb-1">Preferências de Disciplinas no Mapa ({dossie.disciplinasMapa.length})</h3>
          <table className="w-full border-collapse text-[11px] mb-3">
            <thead>
              <tr className="bg-[#245A1F] text-white">
                <th className="border border-[#B9C7B2] px-2 py-1">Código</th>
                <th className="border border-[#B9C7B2] px-2 py-1">Disciplina</th>
                <th className="border border-[#B9C7B2] px-2 py-1">Turno</th>
              </tr>
            </thead>
            <tbody>
              {dossie.disciplinasMapa.map(d => (
                <tr key={d.id}>
                  <td className="border border-[#D9E3D3] px-2 py-1 font-mono">{d.codDisciplina}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1">{d.disciplina}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1">{d.turno}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="grid grid-cols-2 gap-3 text-[11px]">
            <div className="border border-[#D9E3D3] p-2.5 rounded">
              <strong>Optativas &amp; Orientação:</strong>
              <ul className="pl-4 mt-1 mb-0">
                {dossie.optativasMapa.map(o => (
                  <li key={o.id}>{o.disciplinaProposta || o.nucleo} ({o.turno || '—'})</li>
                ))}
                {dossie.orientacaoMapa.map(or => (
                  <li key={or.id}>Vagas Próx.: {or.vagasProximoPeriodo} · Temas: {or.temas || '—'}</li>
                ))}
              </ul>
            </div>
            <div className="border border-[#D9E3D3] p-2.5 rounded">
              <strong>Licenças, Pesquisa &amp; Extensão:</strong>
              <ul className="pl-4 mt-1 mb-0">
                {dossie.pesquisaMapa.map(p => <li key={p.id}>Pesquisa: {p.nucleoGrupo}</li>)}
                {dossie.extensaoMapa.map(e => <li key={e.id}>{e.tipo}: {e.tituloAcao}</li>)}
                {dossie.afastamentosOficiais.map(a => <li key={a.id}>{a.ano}: {a.modalidade} ({a.origem})</li>)}
              </ul>
            </div>
          </div>
          {renderFooter()}
        </>
      );
    }

    if (mode === 'mapa_rel6') {
      return (
        <>
          {renderHeader(
            `Mapa de Produção Docente — Relatórios Analíticos (${REL6_OPTIONS.find(o => o.id === rel6Id)?.label})`,
            'Impressão analítica oficial SSN/UFF sem exposição de SIAPE ou e-mails.'
          )}
          {renderRel6Block(rel6Id)}
          {renderFooter()}
        </>
      );
    }

    if (mode === 'mapa_entregas') {
      const ativos = state.docentes.filter(d => d.ativo);
      const mapIdent = new Map((mapa?.identificacao || []).map(i => [chaveNormalizada(i.docente), i]));
      const mapVal = new Map((mapa?.validacoes || []).map(v => [chaveNormalizada(v.nome), v]));
      const respCount = ativos.filter(d => mapIdent.has(chaveNormalizada(d.nome))).length;
      const valManCount = ativos.filter(
        d => !mapIdent.has(chaveNormalizada(d.nome)) && mapVal.has(chaveNormalizada(d.nome))
      ).length;
      const pendCount = Math.max(0, ativos.length - respCount - valManCount);
      const pctAdesao = ativos.length ? Math.round(((respCount + valManCount) / ativos.length) * 100) : 0;
      const subsCount = state.docentes.filter(d => d.tipo === 'Substituto').length;
      const aguardCount = state.docentes.filter(d => !d.confirmado).length;
      const dispCount = (mapa?.disciplinas || []).filter(d => d.codDisciplina === 'DISPENSADO').length;
      const optSimCount = (mapa?.optativas || []).filter(
        o => o.confirmado === 'Sim' && !/não tenho interesse|nao tenho interesse/i.test(o.nucleo)
      ).length;
      const licCount = (mapa?.licencas || []).filter(l => !/^não tenho|^nao tenho/i.test(l.modalidade)).length;

      const rowsEnt = sortRecords(
        ativos
          .map(d => {
            const k = chaveNormalizada(d.nome);
            const env = mapIdent.get(k);
            const val = mapVal.get(k);
            const status = env ? 'Formulário enviado' : val ? 'Validado manualmente' : 'Pendente';
            const cargo = env
              ? formatCargoCompleto(env.cargo, env.cargoFuncao, env.cargoOutro)
              : val
              ? formatCargoCompleto(val.cargo, val.cargoFuncao, val.cargoOutro)
              : d.cargo || 'Não exercendo cargo';
            const timestamp = env?.timestamp || val?.dataValidacao || '—';
            return { id: d.id, docente: d.nome, status, cargo, timestamp };
          })
          .filter(it => matchesScreenFilter(it.docente, `${it.cargo} ${it.status}`)),
        it =>
          sortCol === 'cargo'
            ? it.cargo
            : sortCol === 'status'
            ? it.status
            : sortCol === 'timestamp'
            ? it.timestamp
            : it.docente,
        sortDir
      );
      return (
        <>
          {renderHeader(
            'Relatório Consolidado de Entregas (9 Indicadores)',
            `${respCount} envio(s) + ${valManCount} validação(ões) manual(is) de ${ativos.length} docentes ativos`
          )}
          <div className="grid grid-cols-3 gap-2 mb-4 text-[10.5px]">
            <div className="p-2 border border-[#D9E3D3] rounded bg-[#F5F8F3]">Respondentes: <strong>{respCount}/{ativos.length}</strong></div>
            <div className="p-2 border border-[#D9E3D3] rounded bg-[#F5F8F3]">Validados Manuais: <strong>{valManCount}</strong></div>
            <div className="p-2 border border-[#D9E3D3] rounded bg-[#F5F8F3]">Pendentes: <strong>{pendCount}</strong></div>
            <div className="p-2 border border-[#D9E3D3] rounded bg-[#F5F8F3]">Adesão Total: <strong>{pctAdesao}%</strong></div>
            <div className="p-2 border border-[#D9E3D3] rounded bg-[#F5F8F3]">Substitutos: <strong>{subsCount}</strong></div>
            <div className="p-2 border border-[#D9E3D3] rounded bg-[#F5F8F3]">Aguard. Confirmação: <strong>{aguardCount}</strong></div>
            <div className="p-2 border border-[#D9E3D3] rounded bg-[#F5F8F3]">Dispensas Disciplinas: <strong>{dispCount}</strong></div>
            <div className="p-2 border border-[#D9E3D3] rounded bg-[#F5F8F3]">Optativas c/ Interesse: <strong>{optSimCount}</strong></div>
            <div className="p-2 border border-[#D9E3D3] rounded bg-[#F5F8F3]">Licenças Previstas: <strong>{licCount}</strong></div>
          </div>
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr className="bg-[#245A1F] text-white">
                <th className="border border-[#B9C7B2] px-2 py-1.5">Docente</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Situação</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Cargo Declarado</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Último Envio / Validação</th>
              </tr>
            </thead>
            <tbody>
              {rowsEnt.map((it, idx) => (
                <tr key={it.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                  <td className="border border-[#D9E3D3] px-2 py-1 font-medium">{it.docente}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1">{it.status}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1">{it.cargo}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1 tabular-nums">{it.timestamp}</td>
                </tr>
              ))}
              {renderTotalRow(4, 'Totais (Entregas & Validações)', `${rowsEnt.length} docente(s) listado(s)`)}
            </tbody>
          </table>
          {renderFooter()}
        </>
      );
    }

    if (mode === 'historico') {
      const auds = state.auditoria.slice(0, 100);
      return (
        <>
          {renderHeader(
            'Histórico Operacional do Sistema (Últimos 100 Registros)',
            'Auditoria de alterações na Grade, Formulário Externo, Fila de Optativas, Alertas e Validações Manuais.'
          )}
          <table className="w-full border-collapse text-[10.5px]">
            <thead>
              <tr className="bg-[#245A1F] text-white">
                <th className="border border-[#B9C7B2] px-2 py-1.5">Horário</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Operação</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Aba / Módulo</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Campo</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Antes → Depois</th>
              </tr>
            </thead>
            <tbody>
              {auds.map((a, idx) => (
                <tr key={a.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                  <td className="border border-[#D9E3D3] px-2 py-1 tabular-nums">{a.timestamp}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1 font-semibold">{a.operacao}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1">{a.aba}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1 font-medium">{a.campo}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1">
                    {a.antigo} → <strong>{a.novo}</strong>
                  </td>
                </tr>
              ))}
              {renderTotalRow(5, 'Registros de auditoria exibidos', `${auds.length} evento(s)`)}
            </tbody>
          </table>
          {renderFooter()}
        </>
      );
    }

    if (mode === 'mapa_aba') {
      const oriList = sortRecords(
        (mapa?.orientacao || [])
          .filter(r => matchesScreenFilter(r.docente, r.temas))
          .filter(r => {
            if (oriModo === 'todos') return true;
            const temVaga = /^\d+$/.test(r.vagasProximoPeriodo) && Number(r.vagasProximoPeriodo) > 0;
            return oriModo === 'vagas' ? temVaga : !temVaga;
          }),
        r => (sortCol === 'vagas' ? r.vagasProximoPeriodo : r.docente),
        sortDir
      );
      const optList = sortRecords(
        (mapa?.optativas || [])
          .filter(o => matchesScreenFilter(o.docente, `${o.nucleo} ${o.disciplinaProposta}`, o.turno))
          .filter(o => !ocultarSemInteresse || !/não tenho interesse|nao tenho interesse/i.test(o.nucleo)),
        o =>
          sortCol === 'nucleo'
            ? o.nucleo
            : sortCol === 'disciplinaProposta'
            ? o.disciplinaProposta
            : sortCol === 'turno'
            ? o.turno
            : o.docente,
        sortDir
      );
      const licList = sortRecords(
        (mapa?.licencas || [])
          .filter(l => matchesScreenFilter(l.docente, `${l.modalidade} ${l.ano}`))
          .filter(l => !ocultarSemInteresse || !/^não tenho|^nao tenho/i.test(l.modalidade)),
        l => (sortCol === 'modalidade' ? l.modalidade : sortCol === 'ano' ? l.ano : l.docente),
        sortDir
      );
      const discList = sortRecords(
        (mapa?.disciplinas || []).filter(d =>
          matchesScreenFilter(d.docente, `${d.codDisciplina} ${d.disciplina}`, d.turno)
        ),
        d =>
          sortCol === 'codDisciplina'
            ? d.codDisciplina
            : sortCol === 'disciplina'
            ? d.disciplina
            : sortCol === 'turno'
            ? d.turno
            : d.docente,
        sortDir
      );
      const discGrouped = groupDisciplinasMapa(discList, agrupamentoMapa);
      const identList = sortRecords(
        (mapa?.identificacao || []).filter(idReg =>
          matchesScreenFilter(idReg.docente, `${idReg.nivel} ${idReg.cargo}`)
        ),
        idReg =>
          sortCol === 'nivel' ? idReg.nivel : sortCol === 'cargo' ? idReg.cargo : idReg.docente,
        sortDir
      );
      const sugList = sortRecords(
        (mapa?.sugestoes || []).filter(s => matchesScreenFilter(s.docente, s.sugestao)),
        s => s.docente,
        sortDir
      );

      return (
        <>
          {renderHeader(
            `Mapa de Produção Docente — Aba ${abaMapa}`,
            'Impressão sincronizada com ordenação e filtros ativos da tela'
          )}
          {abaMapa === 'Pesquisa' && renderDossiePesqExtBlock(true, false)}
          {abaMapa === 'Extensao' && renderDossiePesqExtBlock(false, true)}
          {abaMapa === 'Orientacao' && (
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#245A1F] text-white">
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Docente</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">
                    Vagas ({oriModo === 'vagas' ? 'Com Vagas' : oriModo === 'indisp' ? 'Indisponíveis' : 'Todos'})
                  </th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Grad. / Pós</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">
                    {oriModo === 'vagas' ? 'Temas de Interesse' : oriModo === 'indisp' ? 'Justificativa' : 'Temas / Justificativa'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {oriList.map((r, i) => (
                  <tr key={r.id} className={i % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                    <td className="border border-[#D9E3D3] px-2 py-1 font-medium">{r.docente}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1 tabular-nums">{r.vagasProximoPeriodo}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1 tabular-nums">{r.orientandosAtuais} / {r.orientandosPosGraduacao}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1">
                      {oriModo === 'vagas'
                        ? r.temas || '—'
                        : oriModo === 'indisp'
                        ? r.justificativa || '—'
                        : r.temas || r.justificativa || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {abaMapa === 'Optativas' && (
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#245A1F] text-white">
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Docente</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Núcleo</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Disciplina Proposta</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Turno</th>
                </tr>
              </thead>
              <tbody>
                {optList.map((o, i) => (
                  <tr key={o.id} className={i % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                    <td className="border border-[#D9E3D3] px-2 py-1 font-medium">{o.docente}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1">{o.nucleo}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1">{o.disciplinaProposta}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1">{o.turno}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {abaMapa === 'Licencas' && (
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#245A1F] text-white">
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Docente</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Modalidade</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Ano</th>
                </tr>
              </thead>
              <tbody>
                {licList.map((l, i) => (
                  <tr key={l.id} className={i % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                    <td className="border border-[#D9E3D3] px-2 py-1 font-medium">{l.docente}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1">{l.modalidade}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1 tabular-nums">{l.ano}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {abaMapa === 'Disciplinas' && agrupamentoMapa !== 'nenhum' && (
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#245A1F] text-white">
                  <th className="border border-[#B9C7B2] px-2 py-1.5">
                    {agrupamentoMapa === 'docente'
                      ? 'Docente'
                      : agrupamentoMapa === 'codigo'
                      ? 'Código'
                      : 'Disciplina'}
                  </th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">
                    {agrupamentoMapa === 'docente' ? 'Código' : 'Docente'}
                  </th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">
                    {agrupamentoMapa === 'disciplina' ? 'Código' : 'Disciplina'}
                  </th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Turno &amp; Dias</th>
                </tr>
              </thead>
              <tbody>
                {discGrouped.flatMap((gr, gIdx) =>
                  gr.registros.map((d, idx) => (
                    <tr key={d.id} className={gIdx % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                      {idx === 0 && (
                        <td
                          rowSpan={gr.registros.length}
                          className="border border-[#D9E3D3] px-2 py-1 font-semibold align-top"
                        >
                          <div>{gr.titulo}</div>
                          {gr.registros.length > 1 && (
                            <div className="text-[9.5px] font-normal text-[#46584A]">{gr.subtitulo}</div>
                          )}
                        </td>
                      )}
                      <td className="border border-[#D9E3D3] px-2 py-1 font-medium">
                        {agrupamentoMapa === 'docente' ? toCodCompleto(d.codDisciplina) : d.docente}
                      </td>
                      <td className="border border-[#D9E3D3] px-2 py-1">
                        {agrupamentoMapa === 'disciplina' ? toCodCompleto(d.codDisciplina) : d.disciplina}
                      </td>
                      <td className="border border-[#D9E3D3] px-2 py-1">
                        {d.turno}
                        {d.diasPreferenciais && d.diasPreferenciais.length > 0
                          ? ` · ${d.diasPreferenciais.join(', ')}`
                          : ''}
                        {d.criterioComissao ? ' · A critério da Comissão' : ''}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
          {((abaMapa === 'Disciplinas' && agrupamentoMapa === 'nenhum') ||
            abaMapa === 'Identificacao' ||
            abaMapa === 'Sugestoes') && (
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#245A1F] text-white">
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Docente</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Informação / Código</th>
                  <th className="border border-[#B9C7B2] px-2 py-1.5">Detalhamento</th>
                </tr>
              </thead>
              <tbody>
                {abaMapa === 'Disciplinas' &&
                  discList.map((d, i) => (
                    <tr key={d.id} className={i % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                      <td className="border border-[#D9E3D3] px-2 py-1 font-medium">{d.docente}</td>
                      <td className="border border-[#D9E3D3] px-2 py-1 font-mono">
                        {toCodCompleto(d.codDisciplina)} · {d.turno}
                      </td>
                      <td className="border border-[#D9E3D3] px-2 py-1">{d.disciplina}</td>
                    </tr>
                  ))}
                {abaMapa === 'Identificacao' &&
                  identList.map((idReg, i) => (
                    <tr key={idReg.id} className={i % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                      <td className="border border-[#D9E3D3] px-2 py-1 font-medium">{idReg.docente}</td>
                      <td className="border border-[#D9E3D3] px-2 py-1">
                        {idReg.nivel} · Licença Próx. Sem.: {idReg.licencaProxSem || '—'}
                      </td>
                      <td className="border border-[#D9E3D3] px-2 py-1">
                        {formatCargoCompleto(idReg.cargo, idReg.cargoFuncao, idReg.cargoOutro)}
                      </td>
                    </tr>
                  ))}
                {abaMapa === 'Sugestoes' &&
                  sugList.map((s, i) => (
                    <tr key={s.id} className={i % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                      <td className="border border-[#D9E3D3] px-2 py-1 font-medium">{s.docente}</td>
                      <td className="border border-[#D9E3D3] px-2 py-1 tabular-nums">{s.timestamp}</td>
                      <td className="border border-[#D9E3D3] px-2 py-1">{s.sugestao}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
          {renderFooter()}
        </>
      );
    }

    if (mode === 'grade_salas') {
      const salasList = salaFiltro
        ? state.salas.filter(s => chaveNormalizada(s.nome) === chaveNormalizada(salaFiltro))
        : sortRecords(state.salas, s => s.nome, 'asc');
      const filterByTurnoIfNeeded = (rows: AlocacaoGrade[], turnoScope?: 'V' | 'N') =>
        rows.filter(g => {
          const isVesp = /^1[46]/.test(g.hor);
          if (turnoScope === 'V') return isVesp;
          if (turnoScope === 'N') return !isVesp;
          if (ensalamentoLayout === 'legado_turno' && filterTurno) {
            return filterTurno === 'Vespertino' ? isVesp : !isVesp;
          }
          return true;
        });

      const renderLegacyEnsalamentoTable = (tituloTurno: string, turnoScope?: 'V' | 'N') => (
        <div className="mb-4">
          {tituloTurno && (
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#1B4332] mb-1.5">
              {tituloTurno}
            </h3>
          )}
          <table className="w-full border-collapse text-[10.5px]">
            <thead>
              <tr className="bg-[#245A1F] text-white">
                <th className="border border-[#B9C7B2] px-2 py-1.5 w-28">SALA / CAP.</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5 w-40">INFRAESTRUTURA</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5 w-24">OCUPAÇÃO</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">DISCIPLINAS E ATIVIDADES NA SALA</th>
              </tr>
            </thead>
            <tbody>
              {salasList.map(s => {
                const alocs = sortRecords(
                  filterByTurnoIfNeeded(
                    grade.filter(g => chaveNormalizada(g.sala) === chaveNormalizada(s.nome)),
                    turnoScope
                  ),
                  a => `${a.dia}-${a.hor}`,
                  'asc'
                );
                const maxTurnos = turnoScope ? 5 : 10;
                const pct = Math.min(100, Math.round((alocs.length / maxTurnos) * 100));
                return (
                  <tr key={`${turnoScope || 'all'}-${s.nome}`} className="bg-white">
                    <td
                      className="border border-[#D9E3D3] px-2 py-1.5 font-bold tabular-nums text-[#1B4332]"
                      style={{ backgroundColor: '#FBF5DF' }}
                    >
                      <div>Sala {s.nome}</div>
                      <div className="text-[9.5px] font-semibold text-[#46584A]">
                        {s.capacidade ? `${s.capacidade} lugares` : s.bloco}
                      </div>
                    </td>
                    <td className="border border-[#D9E3D3] px-2 py-1.5 text-[#46584A]">
                      <div>{s.bloco}</div>
                      <div className="text-[9.5px] font-medium text-[#1B4332]">
                        {s.detalheMobiliario || s.infraestrutura || 'Padrão climatizada'}
                        {s.semArCondicionado ? ' · Sem ar-condicionado' : ''}
                      </div>
                    </td>
                    <td className="border border-[#D9E3D3] px-2 py-1.5">
                      <div className="font-semibold tabular-nums mb-0.5">
                        {alocs.length} de {maxTurnos}
                      </div>
                      <div className="w-full h-1.5 bg-[#E6EDE2] rounded overflow-hidden">
                        <div className="h-full bg-[#245A1F]" style={{ width: `${pct}%` }} />
                      </div>
                    </td>
                    <td className="border border-[#D9E3D3] px-2 py-1.5">
                      {alocs.length === 0 ? (
                        <span className="text-[#6B7A6E]">Sem ocupação registrada.</span>
                      ) : (
                        alocs.map(a => {
                          const discNome = state.catalogoDisciplinas.find(
                            c => toCodCurto(c.codigo) === toCodCurto(a.cod)
                          )?.nome;
                          const vagasLbl =
                            a.vagasEstimadas && s.capacidade
                              ? ` · [${a.vagasEstimadas}/${s.capacidade} lug.]`
                              : '';
                          return (
                            <div key={a.id} className="leading-snug">
                              <strong>{DIAS[a.dia]} {a.hor}</strong> ·{' '}
                              <span className="font-mono font-bold">{toCodCompleto(a.cod)}</span>{' '}
                              {discNome ? `${discNome} ` : ''}[{a.per}] · {a.prof || a.x || 'EV'}
                              {a.turma ? ` · ${a.turma}` : ''}{vagasLbl}
                            </div>
                          );
                        })
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      );

      return (
        <>
          {renderHeader(
            `Ensalamento por Sala — ${
              ensalamentoLayout === 'legado_turno'
                ? filterTurno || 'Separado por Turno (V / N)'
                : ensalamentoLayout === 'legado_completo'
                ? 'Ocupação Completa'
                : 'Folha de Porta'
            } (${semestre})`,
            'Distribuição semanal de ocupação das salas do Bloco E / Gragoatá.'
          )}
          {ensalamentoLayout === 'legado_completo' && renderLegacyEnsalamentoTable('', undefined)}
          {ensalamentoLayout === 'legado_turno' &&
            (filterTurno === 'Vespertino'
              ? renderLegacyEnsalamentoTable('Turno Vespertino (14h–18h)', 'V')
              : filterTurno === 'Noturno'
              ? renderLegacyEnsalamentoTable('Turno Noturno (18h–22h)', 'N')
              : (
                <>
                  {renderLegacyEnsalamentoTable('Turno Vespertino (14h–18h)', 'V')}
                  {renderLegacyEnsalamentoTable('Turno Noturno (18h–22h)', 'N')}
                </>
              ))}
          {ensalamentoLayout === 'cards' && (
            <div className="grid grid-cols-2 gap-3">
              {salasList.map(s => {
                const alocs = grade.filter(g => chaveNormalizada(g.sala) === chaveNormalizada(s.nome));
                return (
                  <div key={s.nome} className="border border-[#B9C7B2] rounded p-2.5 bg-[#F5F8F3]">
                    <div className="font-bold text-[#1B4332] border-b border-[#D9E3D3] pb-1 mb-1.5 flex justify-between gap-2">
                      <span>
                        Sala {s.nome} ({s.capacidade ? `${s.capacidade} lug.` : s.bloco}
                        {s.semArCondicionado ? ' · Sem AC' : ''})
                      </span>
                      <span className="tabular-nums shrink-0">{alocs.length} horário(s)</span>
                    </div>
                    {(s.detalheMobiliario || s.infraestrutura) && (
                      <div className="text-[9.5px] text-[#46584A] mb-1">
                        {s.detalheMobiliario || s.infraestrutura}
                      </div>
                    )}
                    {alocs.length === 0 ? (
                      <div className="text-[10px] text-[#6B7A6E]">Sala sem alocação registrada.</div>
                    ) : (
                      <table className="w-full text-[10px] border-collapse">
                        <tbody>
                          {alocs.map(a => (
                            <tr key={a.id} className="border-b border-[#D9E3D3]/60">
                              <td className="py-0.5 font-semibold">{DIAS[a.dia]} {a.hor}</td>
                              <td className="py-0.5">{toCodCompleto(a.cod)} {a.turma} ({a.per})</td>
                              <td className="py-0.5">{a.prof || a.x || 'EV'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {(() => {
            const reminderRows = salasList
              .map(s => {
                const alocsSala = filterByTurnoIfNeeded(
                  grade.filter(g => chaveNormalizada(g.sala) === chaveNormalizada(s.nome)),
                  undefined
                );
                if (alocsSala.length === 0) return null;
                const evals = alocsSala.map(a => ({
                  aloc: a,
                  eval: avaliarCapacidadeAlocacao(a, state.salas),
                  acoes: sugerirAcoesSalaAlocacao(a, grade, state.salas).slice(0, 2)
                }));
                const hasInfraCaveat = Boolean(
                  s.semArCondicionado ||
                    s.arCondicionado === false ||
                    s.contingencialPos ||
                    s.datashow === 'N' ||
                    s.datashow === 'SIM, S/HDMI' ||
                    s.caixaSom === false
                );
                const hasCapAlert = evals.some(
                  e => e.eval.status === 'tolerancia' || e.eval.status === 'critica'
                );
                if (!hasInfraCaveat && !hasCapAlert) return null;
                return { sala: s, evals, hasInfraCaveat, hasCapAlert };
              })
              .filter(Boolean) as Array<{
              sala: (typeof salasList)[number];
              evals: Array<{
                aloc: AlocacaoGrade;
                eval: ReturnType<typeof avaliarCapacidadeAlocacao>;
                acoes: ReturnType<typeof sugerirAcoesSalaAlocacao>;
              }>;
              hasInfraCaveat: boolean;
              hasCapAlert: boolean;
            }>;

            if (reminderRows.length === 0) return null;

            return (
              <div
                data-print-break="page"
                style={{ pageBreakBefore: 'always', breakBefore: 'page' }}
                className="pt-2 space-y-3"
              >
                {renderHeader(
                  `Relatório Indicativo de Atenção, Capacidade & Infraestrutura (${semestre})`,
                  `Lembrete não-bloqueante para a Comissão de Planejamento — Margem de tolerância de até +${TOLERANCIA_CADEIRAS_LUGARES} cadeiras (empréstimo pontual), climatização, audiovisual e caráter contingencial Pós.`
                )}
                <table className="w-full border-collapse text-[10.5px]">
                  <thead>
                    <tr className="bg-[#1D4ED8] text-white">
                      <th className="border border-[#93C5FD] px-2 py-1.5 w-24">Sala / Cap.</th>
                      <th className="border border-[#93C5FD] px-2 py-1.5 w-44">Condição Térmica &amp; AV</th>
                      <th className="border border-[#93C5FD] px-2 py-1.5">Turmas com Lembrete (Tolerância / Lotação / Infra)</th>
                      <th className="border border-[#93C5FD] px-2 py-1.5 w-52">Sugestões de Troca / Permuta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reminderRows.map((item, idx) => {
                      const { sala: s, evals } = item;
                      const alertasCap = evals.filter(
                        e => e.eval.status === 'tolerancia' || e.eval.status === 'critica'
                      );
                      const turmasExibir = alertasCap.length > 0 ? alertasCap : evals;
                      const todasSugestoes = Array.from(
                        new Set(
                          turmasExibir.flatMap(t => t.acoes.map(a => `${a.titulo} (${a.detalhe})`))
                        )
                      );
                      return (
                        <tr key={s.nome} className={idx % 2 === 0 ? 'bg-white' : 'bg-[#EFF6FF]/40'}>
                          <td className="border border-[#BFDBFE] px-2 py-1.5 font-bold tabular-nums align-top">
                            <div>Sala {s.nome}</div>
                            <div className="text-[9.5px] font-normal text-[#46584A]">
                              {s.capacidade ? `${s.capacidade} lug.` : s.bloco}
                            </div>
                          </td>
                          <td className="border border-[#BFDBFE] px-2 py-1.5 align-top">
                            <div>
                              {(s.semArCondicionado || s.arCondicionado === false)
                                ? 'Sem AC (ventiladores)'
                                : 'Climatizada (AC)'}
                            </div>
                            <div>
                              Datashow: {s.datashow || 'N'} · Som: {s.caixaSom ? 'S' : 'N'}
                            </div>
                            {s.contingencialPos && (
                              <div className="font-semibold text-[#9A6B00]">Contingencial Pós</div>
                            )}
                          </td>
                          <td className="border border-[#BFDBFE] px-2 py-1.5 align-top space-y-1">
                            {turmasExibir.map(t => (
                              <div key={t.aloc.id}>
                                <strong>{toCodCompleto(t.aloc.cod)} {t.aloc.turma}</strong> ({DIAS[t.aloc.dia]} {t.aloc.hor}):{' '}
                                {t.eval.mensagem}
                              </div>
                            ))}
                          </td>
                          <td className="border border-[#BFDBFE] px-2 py-1.5 align-top text-[10px]">
                            {todasSugestoes.length > 0
                              ? todasSugestoes.slice(0, 3).join(' | ')
                              : 'Manter alocação monitorando logística de cadeiras/AV.'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          })()}
          {renderFooter()}
        </>
      );
    }

    if (mode === 'grade_docente') {
      const cargasRaw = computeHorasDocente(
        grade,
        state.docentes,
        state.regrasCH,
        state.padraoCH,
        state.docentesOcultosSemestre[semestre] || []
      ).filter(
        c =>
          (!somenteComTurmas || c.turmas.length > 0) &&
          matchesScreenFilter(c.docente.nome, `${c.docente.apelido} ${c.docente.cargo}`)
      );
      const cargas = sortRecords(
        cargasRaw,
        c =>
          sortCol === 'cargo'
            ? c.docente.cargo || ''
            : sortCol === 'horas'
            ? c.horas
            : sortCol === 'turmas'
            ? c.turmas.map(t => t.cod).join(', ')
            : c.docente.nome,
        sortDir
      );
      return (
        <>
          {renderHeader(
            `Agenda & Carga Horária Docente (${semestre})${somenteComTurmas ? ' — Somente com Turmas' : ''}`,
            'Consolidação de turmas atribuídas e teto administrativo de sala de aula (4h/8h/12h).'
          )}
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr className="bg-[#245A1F] text-white">
                <th className="border border-[#B9C7B2] px-2 py-1.5">Docente</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Cargo</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">CH / Limite</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Turmas e Horários</th>
              </tr>
            </thead>
            <tbody>
              {cargas.map((c, idx) => (
                <tr key={c.docente.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                  <td className="border border-[#D9E3D3] px-2 py-1 font-medium">{c.docente.nome}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1">{c.docente.cargo || '—'}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1 tabular-nums font-bold">
                    {c.horas}h / {c.limiteCH}h
                  </td>
                  <td className="border border-[#D9E3D3] px-2 py-1">
                    {c.turmas
                      .map(t => {
                        const nm = getNomeDisciplinaGrade(t, state.catalogoDisciplinas);
                        return `${toCodCompleto(t.cod)} ${t.turma}${nm ? ` (${nm})` : ''} — ${DIAS[t.dia]} ${t.hor} · Sala ${t.sala}`;
                      })
                      .join(' | ') || 'Sem turma alocada'}
                  </td>
                </tr>
              ))}
              {renderTotalRow(4, 'Docentes contabilizados', `${cargas.length} docente(s)`)}
            </tbody>
          </table>
          {renderFooter()}
        </>
      );
    }

    if (mode === 'grade_eventos') {
      const evs = sortRecords(
        grade.filter(g => g.per === 'EV' || toCodCurto(g.cod) === 'EV'),
        e => e.x || e.cod,
        sortDir
      );
      return (
        <>
          {renderHeader(
            `Reservas de Eventos, Plenárias & Projetos (${semestre})`,
            'Mapa de ocupação institucional (UFFESPA, Plenária Departamental, Círculo de Cultura, Pré-Vestibular).'
          )}
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr className="bg-[#245A1F] text-white">
                <th className="border border-[#B9C7B2] px-2 py-1.5">Atividade / Evento</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Sala</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Dia da Semana</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Horário</th>
              </tr>
            </thead>
            <tbody>
              {evs.map((e, i) => (
                <tr key={e.id} className={i % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                  <td className="border border-[#D9E3D3] px-2 py-1 font-medium">{e.x || e.cod}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1 tabular-nums">{e.sala}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1">{DIAS[e.dia]}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1 tabular-nums">{e.hor}</td>
                </tr>
              ))}
              {renderTotalRow(4, 'Total de reservas EV', `${evs.length} horário(s)`)}
            </tbody>
          </table>
          {renderFooter()}
        </>
      );
    }

    if (mode === 'afastamentos') {
      const afRaw = computeActiveAfastamentos(state.afastamentos, mapa, semestre, state.docentes).filter(
        a => matchesScreenFilter(a.professor, `${a.ano} ${a.modalidade} ${a.plenaria}`)
      );
      const af = sortRecords(
        afRaw,
        a =>
          sortCol === 'professor'
            ? a.professor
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
            : Number(String(a.ano || '').replace(/\D/g, '')) || 0,
        sortCol ? sortDir : 'desc'
      );
      return (
        <>
          {renderHeader(
            `Afastamentos & Licenças — Departamento SSN (${semestre})`,
            'Registro com datas de início e fim, aprovação em plenária e marcador de vigência no semestre.'
          )}
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr className="bg-[#245A1F] text-white">
                <th className="border border-[#B9C7B2] px-2 py-1.5">ANO</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">PROFESSOR/A</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">INÍCIO DA LICENÇA</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">FIM DA LICENÇA</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">PLENÁRIA</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">MODALIDADE</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">ATIVO EM {semestre}</th>
              </tr>
            </thead>
            <tbody>
              {af.map((a, i) => {
                const ativo = isAfastamentoAtivoNoSemestre(a, semestre);
                return (
                  <tr key={a.id} className={i % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                    <td className="border border-[#D9E3D3] px-2 py-1 tabular-nums font-bold">{a.ano}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1 font-medium">{a.professor}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1 tabular-nums">{a.inicio || '—'}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1 tabular-nums">{a.fim || '—'}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1 tabular-nums">{a.plenaria || '—'}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1">{a.modalidade}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1 font-bold">
                      {ativo ? 'Ativo' : '—'}
                    </td>
                  </tr>
                );
              })}
              {renderTotalRow(7, 'Total de afastamentos/licenças', `${af.length} registro(s)`)}
            </tbody>
          </table>
          {renderFooter()}
        </>
      );
    }

    if (mode === 'fila_optativas') {
      const filaRaw = computeFilaCrossCheck(state.filaOptativas, grade, mapa, state.docentes).filter(
        f => matchesScreenFilter(f.docente, `${f.prioridade} ${f.observacoes} ${f.situacaoPrevisao || ''}`)
      );
      const fila = sortRecords(
        filaRaw,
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
      const activeCrit = state.criteriosFila.filter(c => c.ativo);
      return (
        <>
          {renderHeader(
            `Fila de Prioridade de Disciplinas Optativas (${semestre}) · Opção do Planejamento`,
            `${state.criterioFila} — Oferta definida pelo Departamento SSN e Comissão de Planejamento.`
          )}
          <table className="w-full border-collapse text-[11px] mb-4">
            <thead>
              <tr className="bg-[#245A1F] text-white">
                <th className="border border-[#B9C7B2] px-2 py-1.5">#</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Docente</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Histórico</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Situação Auditada &amp; Mapa {semestre}</th>
              </tr>
            </thead>
            <tbody>
              {fila.map((f, i) => (
                <tr key={f.id} className={i % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                  <td className="border border-[#D9E3D3] px-2 py-1 tabular-nums font-bold">{f.posicao || i + 1}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1 font-medium">{f.docente}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1">{f.prioridade}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1">
                    {f.situacaoPrevisao || f.observacoes || 'Apto na fila'}
                    {f.solicitadoNoMapa
                      ? ` · Solicitou no Mapa: ${f.disciplinaMapa} (${f.turnoMapa})`
                      : ''}
                  </td>
                </tr>
              ))}
              {renderTotalRow(4, 'Total na Fila de Optativas', `${fila.length} docente(s)`)}
            </tbody>
          </table>

          <h3 className="text-sm font-bold text-[#1B4332] mb-1.5">
            Critérios Ativos da Fila de Optativas ({activeCrit.length} regra(s))
          </h3>
          <table className="w-full border-collapse text-[10.5px]">
            <thead>
              <tr className="bg-[#245A1F] text-white">
                <th className="border border-[#B9C7B2] px-2 py-1">Código</th>
                <th className="border border-[#B9C7B2] px-2 py-1">Título / Regra</th>
                <th className="border border-[#B9C7B2] px-2 py-1">Detalhamento</th>
                <th className="border border-[#B9C7B2] px-2 py-1">Peso</th>
              </tr>
            </thead>
            <tbody>
              {activeCrit.map((c, idx) => (
                <tr key={c.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                  <td className="border border-[#D9E3D3] px-2 py-1 font-mono font-bold">{c.codigo}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1 font-semibold">{c.titulo}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1">{c.descricao}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1">{c.pontuacao || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {renderFooter()}
        </>
      );
    }

    if (mode === 'projecao_coordenacao') {
      const projRaw = state.projecaoCoordenacao[semestre] || state.projecaoCoordenacao['2027.1'] || [];
      const analise = computeProjecaoVsGrade(projRaw, grade, state.catalogoDisciplinas);
      return (
        <>
          {renderHeader(
            `Projeção da Coordenação de Curso × Capacidade de Turmas (${semestre})`,
            'Padrão 60 alunos/turma · Alerta 61–65 · Sugestão de 2ª turma acima de 65 alunos (exceto Estágio Supervisionado em campo).'
          )}
          <table className="w-full border-collapse text-[10.5px]">
            <thead>
              <tr className="bg-[#245A1F] text-white">
                <th className="border border-[#B9C7B2] px-2 py-1.5">Código (PDF / Cat.)</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Disciplina</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5 text-right">Prev. Alunos</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5 text-center">Prev. vs Grade</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5 text-right">Alunos/Turma</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Diagnóstico / Recomendação</th>
              </tr>
            </thead>
            <tbody>
              {analise.map((it, i) => (
                <tr key={it.projecao.id} className={i % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                  <td className="border border-[#D9E3D3] px-2 py-1 font-mono font-bold">
                    {it.projecao.codigo}
                    {it.projecao.codigoAlternativoPdf ? ` (Alt. ${it.projecao.codigoAlternativoPdf})` : ''}
                  </td>
                  <td className="border border-[#D9E3D3] px-2 py-1 font-medium">
                    {it.projecao.disciplina}
                    {it.projecao.excedentesNoturno ? ' · Excedentes Noturno' : ''}
                  </td>
                  <td className="border border-[#D9E3D3] px-2 py-1 text-right tabular-nums font-bold">
                    {it.projecao.previsaoTotal}
                  </td>
                  <td className="border border-[#D9E3D3] px-2 py-1 text-center tabular-nums">
                    {it.projecao.turmasVespPrevistas}V/{it.projecao.turmasNotPrevistas}N vs {it.turmasAlocadasVesp.length}V/{it.turmasAlocadasNot.length}N
                  </td>
                  <td className="border border-[#D9E3D3] px-2 py-1 text-right tabular-nums">
                    {it.statusLimite === 'campo_estagio' ? 'Campo' : it.alunosPorTurmaMax}
                  </td>
                  <td className="border border-[#D9E3D3] px-2 py-1">{it.recomendacao}</td>
                </tr>
              ))}
              {renderTotalRow(6, 'Total de disciplinas projetadas', `${analise.length} disciplina(s)`)}
            </tbody>
          </table>
          {renderFooter()}
        </>
      );
    }

    if (mode === 'previsao_formulario') {
      const prev = computePrevisaoFormulario(state, semestre);
      return (
        <>
          {renderHeader(
            `Relatório Preditivo de Respostas do Formulário (${semestre})`,
            'Tendência de escolhas docentes, dias da semana preferenciais e sinalizações de licença para planejamento plurianual.'
          )}
          <table className="w-full border-collapse text-[10.5px]">
            <thead>
              <tr className="bg-[#245A1F] text-white">
                <th className="border border-[#B9C7B2] px-2 py-1.5">Docente</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Disciplinas Recorrentes</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Dias Preferenciais &amp; Fila</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Previsão de Licença</th>
              </tr>
            </thead>
            <tbody>
              {prev.itensDocentes.map((it, i) => (
                <tr key={it.docente} className={i % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                  <td className="border border-[#D9E3D3] px-2 py-1 font-semibold">{it.docente}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1">{it.disciplinasRecorrentes.join(', ') || '—'}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1">
                    {it.diasMaisFrequentes.join(', ') || 'Sem dia pref.'} · Fila: {it.aptidaoOptativa}
                  </td>
                  <td className="border border-[#D9E3D3] px-2 py-1">
                    {it.probabilidadeLicenca} — {it.motivoLicenca}
                  </td>
                </tr>
              ))}
              {renderTotalRow(4, 'Docentes analisados', `${prev.totalAnalisados} registro(s)`)}
            </tbody>
          </table>
          {renderFooter()}
        </>
      );
    }

    if (mode === 'dossie_anual_docente') {
      const anoBase = semestre.split('.')[0] || '2027';
      const dossies = buildDossiesAnuaisAno(state, anoBase);
      return (
        <>
          {renderHeader(
            `Dossiê Anual Consolidado por Docente — Ano ${anoBase}`,
            'Registro institucional anual de encargos, orientações, pesquisa (com bolsistas até 100 car.), extensão e afastamentos — Zero PII.'
          )}
          <table className="w-full border-collapse text-[10.5px]">
            <thead>
              <tr className="bg-[#245A1F] text-white">
                <th className="border border-[#B9C7B2] px-2 py-1.5">Docente</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5 text-right">CH Ano</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Disciplinas Ministradas</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Pesquisa &amp; Bolsistas (&lt;=100c)</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Extensão / Licenças</th>
              </tr>
            </thead>
            <tbody>
              {dossies.map((d, i) => (
                <tr key={d.id} className={i % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                  <td className="border border-[#D9E3D3] px-2 py-1 font-semibold">{d.docente}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1 text-right tabular-nums font-bold">{d.chAnualEstimada}h</td>
                  <td className="border border-[#D9E3D3] px-2 py-1">{d.turmasMinistradas.join(', ') || '—'}</td>
                  <td className="border border-[#D9E3D3] px-2 py-1">
                    {d.pesquisasResumo.join('; ') || '—'}
                    {d.bolsistasCreditados.length > 0 ? ` · Bolsistas: ${d.bolsistasCreditados.join('; ')}` : ''}
                  </td>
                  <td className="border border-[#D9E3D3] px-2 py-1">
                    {d.extensoesResumo.join('; ') || '—'}
                    {d.licencasAno.length > 0 ? ` · Lic.: ${d.licencasAno.join(', ')}` : ''}
                  </td>
                </tr>
              ))}
              {renderTotalRow(5, `Docentes consolidados (${anoBase})`, `${dossies.length} registro(s)`)}
            </tbody>
          </table>
          {renderFooter()}
        </>
      );
    }

    // Default: grade_turmas (Matriz Completa / Turno / Lista) or dossie_unificado
    const afastSet = new Set<string>();
    for (const af of computeActiveAfastamentos(state.afastamentos, mapa, semestre, state.docentes)) {
      if (!isAfastamentoAtivoNoSemestre(af, semestre)) continue;
      afastSet.add(chaveNormalizada(af.professor));
      const canon = encontrarDocenteCanonico(af.professor, state.docentes);
      if (canon) {
        afastSet.add(chaveNormalizada(canon.nome));
        afastSet.add(chaveNormalizada(canon.apelido));
      }
    }
    const isCardAfastado = (profStr: string) =>
      profStr
        .split('/')
        .map(s => s.trim())
        .filter(Boolean)
        .some(p => {
          if (afastSet.has(chaveNormalizada(p))) return true;
          const canon = encontrarDocenteCanonico(p, state.docentes);
          return canon ? afastSet.has(chaveNormalizada(canon.nome)) : false;
        });

    const gradeFiltered = grade.filter(row => {
      if (filterTurno) {
        const isVesp = /^1[46]/.test(row.hor);
        if (filterTurno === 'Vespertino' && !isVesp) return false;
        if (filterTurno === 'Noturno' && isVesp) return false;
      }
      return matchesScreenFilter(row.prof, `${row.cod} ${row.turma} ${row.sala} ${row.per} ${row.x}`);
    });
    const gradeSorted = sortRecords(
      gradeFiltered,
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
          : r.cod,
      sortDir
    );

    const renderGradeMatrix = (tituloTurno: string, turnoFilter: 'V' | 'N') => {
      const rowsT = gradeFiltered.filter(r =>
        turnoFilter === 'V' ? /^1[46]/.test(r.hor) : !/^1[46]/.test(r.hor)
      );
      const salasT = sortRecords(
        Array.from(new Set(rowsT.map(r => r.sala).filter(Boolean))),
        s => s,
        'asc'
      );
      return (
        <div key={`mat-${turnoFilter}`} className="mb-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#1B4332] mb-1.5">
            {tituloTurno} ({rowsT.length} turma(s))
          </h3>
          <table className="w-full border-collapse text-[10px] mb-2">
            <thead>
              <tr className="bg-[#245A1F] text-white">
                <th className="border border-[#B9C7B2] px-1.5 py-1.5 w-14">SALA</th>
                {[1, 2, 3, 4, 5].map(d => (
                  <th key={d} className="border border-[#B9C7B2] px-1.5 py-1.5 w-[18%]">
                    {DIAS_UPPER[d]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {salasT.map(sala => (
                <tr key={sala}>
                  <td className="border border-[#D9E3D3] px-1.5 py-1 font-bold tabular-nums bg-[#F5F8F3]">
                    {sala}
                  </td>
                  {([1, 2, 3, 4, 5] as const).map(dia => {
                    const cards = rowsT.filter(r => r.sala === sala && r.dia === dia);
                    return (
                      <td key={dia} className="border border-[#D9E3D3] p-1 bg-white">
                        {cards.map(c => {
                          const afast = isCardAfastado(c.prof);
                          const discNome = getNomeDisciplinaGrade(c, state.catalogoDisciplinas);
                          return (
                            <div
                              key={c.id}
                              className="p-1 mb-1 last:mb-0 rounded border"
                              style={{
                                backgroundColor: afast ? '#FFFBF0' : '#FBFDF9',
                                borderColor: '#D9E3D3',
                                borderLeftWidth: afast ? '3px' : undefined,
                                borderLeftColor: afast ? '#D4A017' : undefined
                              }}
                            >
                              <div className="flex justify-between items-center gap-1 font-bold">
                                <span className="font-mono">{toCodCompleto(c.cod)} {c.turma}</span>
                                <span className="px-1 rounded bg-[#EBF3E8] text-[#1B4332] text-[9px]">
                                  {c.per} · {c.hor}
                                </span>
                              </div>
                              {discNome && c.per !== 'EV' && (
                                <div className="text-[9px] font-medium text-[#1B2A1E] leading-tight">
                                  {discNome}
                                </div>
                              )}
                              <div className="text-[9.5px] text-[#0C1A10] truncate">
                                {c.prof || c.x || 'A definir'}
                              </div>
                              {afast && (
                                <div className="text-[8.5px] font-bold uppercase tracking-wide text-[#9A6B00]">
                                  Em afastamento
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    };

    const showMatrix = mode === 'grade_turmas' && gradeLayout !== 'lista';

    return (
      <>
        {renderHeader(
          mode === 'grade_turmas'
            ? `Grade de Disciplinas & Horários — ${semestre}`
            : `Dossiê Executivo Unificado (Mapa + Planejamento) — ${semestre}`,
          'Documento oficial para divulgação à comunidade acadêmica e setores internos da UFF — Zero PII.'
        )}

        {showMatrix ? (
          <>
            {(gradeLayout === 'matriz_completa' || !filterTurno || filterTurno === 'Vespertino') &&
              renderGradeMatrix('VESPERTINO (14h–18h)', 'V')}
            {(gradeLayout === 'matriz_completa' || !filterTurno || filterTurno === 'Noturno') &&
              renderGradeMatrix('NOTURNO (18h–22h)', 'N')}
          </>
        ) : (
          <table className="w-full border-collapse text-[11px] mb-4">
            <thead>
              <tr className="bg-[#245A1F] text-white">
                <th className="border border-[#B9C7B2] px-2 py-1.5">Código / Disciplina</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Turma</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Período</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Sala</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Dia</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Horário</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Docente(s)</th>
                <th className="border border-[#B9C7B2] px-2 py-1.5">Ênfase / Obs.</th>
              </tr>
            </thead>
            <tbody>
              {gradeSorted.map((row, i) => {
                const discNome = getNomeDisciplinaGrade(row, state.catalogoDisciplinas);
                return (
                  <tr key={row.id} className={i % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                    <td className="border border-[#D9E3D3] px-2 py-1">
                      <span className="font-semibold font-mono tabular-nums">{toCodCompleto(row.cod)}</span>
                      {discNome ? <span className="block text-[10px] text-[#46584A]">{discNome}</span> : null}
                    </td>
                    <td className="border border-[#D9E3D3] px-2 py-1 tabular-nums">{row.turma}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1">{row.per}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1 tabular-nums">{row.sala}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1">{DIAS[row.dia] || row.dia}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1 tabular-nums">{row.hor}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1">{row.prof || 'A definir'}</td>
                    <td className="border border-[#D9E3D3] px-2 py-1">{row.x || '—'}</td>
                  </tr>
                );
              })}
              {renderTotalRow(8, `Total de alocações na Grade ${semestre}`, `${gradeSorted.length} célula(s)`)}
            </tbody>
          </table>
        )}

        {mode === 'dossie_unificado' && renderDossiePesqExtBlock(true, true)}
        {renderFooter()}
      </>
    );
  };

  return (
    <div
      className="print-modal-root fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto modal-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-studio-title"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="print-modal-card w-full max-w-6xl rounded-2xl border shadow-2xl overflow-hidden max-h-[92vh] flex flex-col modal-panel-enter"
        style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
      >
        <div
          className="no-print px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-3"
          style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--line-1)' }}
        >
          <div>
            <h3 id="print-studio-title" className="text-base font-semibold m-0">
              Central de Impressão Personalizada &amp; PDF (A4 Paisagem)
            </h3>
            <p className="text-xs m-0" style={{ color: 'var(--ink-3)' }}>
              Personalize por assunto, docente, sala, aba do Mapa ou Relatório Analítico — SIAPE e e-mails sempre omitidos.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="btn"
            >
              <Download className="w-3.5 h-3.5" />
              Baixar HTML A4
            </button>
            <button
              type="button"
              onClick={() =>
                executeElementPrint(
                  'ssn-print-sheet',
                  `SSN UFF · ${PRINT_MODES.find(m => m.id === mode)?.label || 'Impressão'} (${semestre})`,
                  {
                    orientation: 'landscape',
                    onPrinted: () =>
                      onToast?.('Documento preparado para impressão / PDF em A4 Paisagem.', 'ok'),
                    onError: msg => onToast?.(msg, 'err')
                  }
                )
              }
              className="btn btn-gold"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir / Salvar PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar pré-visualização"
              className="btn"
            >
              <X className="w-3.5 h-3.5" />
              Fechar
            </button>
          </div>
        </div>

        {/* Dynamic Personalization Toolbar */}
        <div
          className="no-print px-5 py-3 border-b flex flex-wrap items-center gap-3 text-xs"
          style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
        >
          <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--brand)' }}>
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Personalização:
          </span>

          <select
            aria-label="Tipo de relatório para impressão"
            value={mode}
            onChange={e => setMode(e.target.value as PrintMode)}
            className="ssn-input px-2.5 py-1.5 font-medium"
          >
            {PRINT_MODES.map(pm => (
              <option key={pm.id} value={pm.id}>
                [{pm.group}] {pm.label}
              </option>
            ))}
          </select>

          {mode === 'mapa_aba' && (
            <select
              aria-label="Aba do Mapa para imprimir"
              value={abaMapa}
              onChange={e => setAbaMapa(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border"
              style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
            >
              {MAPA_ABAS.map(ab => (
                <option key={ab} value={ab}>{ab}</option>
              ))}
            </select>
          )}

          {mode === 'mapa_rel6' && (
            <select
              aria-label="Selecionar relatório dos 6"
              value={rel6Id}
              onChange={e => setRel6Id(e.target.value as NonNullable<PrintRequest['rel6Id']>)}
              className="px-2.5 py-1.5 rounded-lg border"
              style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
            >
              {REL6_OPTIONS.map(o => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
          )}

          {mode === 'resumo_docente' && (
            <select
              aria-label="Selecionar docente"
              value={docenteNome}
              onChange={e => setDocenteNome(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border"
              style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
            >
              {state.docentes.map(d => (
                <option key={d.id} value={d.nome}>{d.apelido} — {d.nome}</option>
              ))}
            </select>
          )}

          {mode === 'grade_turmas' && (
            <select
              aria-label="Formato da Grade"
              value={gradeLayout}
              onChange={e =>
                setGradeLayout(e.target.value as 'matriz_completa' | 'matriz_turno' | 'lista')
              }
              className="px-2.5 py-1.5 rounded-lg border"
              style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
            >
              <option value="matriz_completa">Matriz Semanal (V + N)</option>
              <option value="matriz_turno">Matriz por Turno Selecionado</option>
              <option value="lista">Tabela Corrida (A–Z)</option>
            </select>
          )}

          {mode === 'grade_salas' && (
            <>
              <select
                aria-label="Layout de Ensalamento"
                value={ensalamentoLayout}
                onChange={e =>
                  setEnsalamentoLayout(e.target.value as 'legado_completo' | 'legado_turno' | 'cards')
                }
                className="px-2.5 py-1.5 rounded-lg border"
                style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
              >
                <option value="legado_completo">Tabela Legado (Completa)</option>
                <option value="legado_turno">Tabela Legado (Por Turno V/N)</option>
                <option value="cards">Folhas de Porta (Cartões)</option>
              </select>
              <select
                aria-label="Filtrar sala"
                value={salaFiltro}
                onChange={e => setSalaFiltro(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border"
                style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
              >
                <option value="">Todas as salas ({state.salas.length})</option>
                {state.salas.map(s => (
                  <option key={s.nome} value={s.nome}>Sala {s.nome}</option>
                ))}
              </select>
            </>
          )}

          {mode === 'grade_docente' && (
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={somenteComTurmas}
                onChange={e => setSomenteComTurmas(e.target.checked)}
              />
              Somente docentes com turmas
            </label>
          )}

          {((mode === 'mapa_aba' && abaMapa === 'Pesquisa') ||
            (mode === 'mapa_rel6' &&
              (rel6Id === 'dossie' || rel6Id === 'pesquisa' || rel6Id === 'todos'))) && (
            <select
              aria-label="Âncora da tabela de Pesquisa"
              value={pesqAnchor}
              onChange={e => setPesqAnchor(e.target.value as 'nucleo' | 'pesquisadores' | 'linhas')}
              className="px-2.5 py-1.5 rounded-lg border"
              style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
            >
              <option value="nucleo">1ª col.: Núcleo / Grupo</option>
              <option value="pesquisadores">1ª col.: Pesquisadoras/es</option>
              <option value="linhas">1ª col.: Linhas de Pesquisa</option>
            </select>
          )}

          {((mode === 'mapa_aba' && abaMapa === 'Extensao') ||
            (mode === 'mapa_rel6' &&
              (rel6Id === 'dossie' || rel6Id === 'extensao' || rel6Id === 'todos'))) && (
            <select
              aria-label="Ordenação de Extensão"
              value={extOrder}
              onChange={e =>
                setExtOrder(
                  e.target.value as 'tipo_projeto' | 'curso_primeiro' | 'titulo' | 'coordenacao'
                )
              }
              className="px-2.5 py-1.5 rounded-lg border"
              style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
            >
              <option value="tipo_projeto">Tipo (Projeto → Curso)</option>
              <option value="curso_primeiro">Tipo (Curso → Projeto)</option>
              <option value="titulo">Ordem por Título da Ação</option>
              <option value="coordenacao">Ordem por Coordenação</option>
            </select>
          )}

          {((mode === 'mapa_aba' && abaMapa === 'Orientacao') ||
            (mode === 'mapa_rel6' && rel6Id === 'orientacao')) && (
            <div className="inline-flex rounded-lg border overflow-hidden" style={{ borderColor: 'var(--line-1)' }}>
              <button
                type="button"
                onClick={() => setOriModo('todos')}
                className="px-2.5 py-1 cursor-pointer font-semibold"
                style={{
                  backgroundColor: oriModo === 'todos' ? 'var(--brand)' : 'var(--paper-1)',
                  color: oriModo === 'todos' ? '#fff' : 'var(--ink-2)'
                }}
              >
                Todos
              </button>
              <button
                type="button"
                onClick={() => setOriModo('vagas')}
                className="px-2.5 py-1 cursor-pointer font-semibold"
                style={{
                  backgroundColor: oriModo === 'vagas' ? 'var(--brand)' : 'var(--paper-1)',
                  color: oriModo === 'vagas' ? '#fff' : 'var(--ink-2)'
                }}
              >
                Com Vagas
              </button>
              <button
                type="button"
                onClick={() => setOriModo('indisp')}
                className="px-2.5 py-1 cursor-pointer font-semibold"
                style={{
                  backgroundColor: oriModo === 'indisp' ? 'var(--brand)' : 'var(--paper-1)',
                  color: oriModo === 'indisp' ? '#fff' : 'var(--ink-2)'
                }}
              >
                Com Justificativa
              </button>
            </div>
          )}

          {mode === 'mapa_aba' && abaMapa === 'Disciplinas' && (
            <select
              aria-label="Agrupamento de Disciplinas"
              value={agrupamentoMapa}
              onChange={e =>
                setAgrupamentoMapa(e.target.value as 'nenhum' | 'docente' | 'codigo' | 'disciplina')
              }
              className="px-2.5 py-1.5 rounded-lg border"
              style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
            >
              <option value="nenhum">Sem agrupar</option>
              <option value="docente">Agrupar por Docente</option>
              <option value="codigo">Agrupar por Código</option>
              <option value="disciplina">Agrupar por Disciplina</option>
            </select>
          )}

          {mode === 'mapa_aba' && (abaMapa === 'Optativas' || abaMapa === 'Licencas') && (
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={ocultarSemInteresse}
                onChange={e => setOcultarSemInteresse(e.target.checked)}
              />
              Ocultar &ldquo;Não tenho interesse&rdquo;
            </label>
          )}

          <button
            type="button"
            onClick={() => setSortDir(d => (d === 'asc' ? 'desc' : 'asc'))}
            className="px-2.5 py-1.5 rounded-lg border font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
            title="Alternar sentido da ordenação (A–Z / Z–A)"
          >
            Sentido: {sortDir === 'asc' ? 'A → Z' : 'Z → A'}
          </button>
        </div>

        {/* Printable A4 Canvas */}
        <div id="ssn-print-sheet" className="p-6 overflow-y-auto text-xs bg-white text-[#0C1A10]">
          {renderBody()}
        </div>
      </div>
    </div>
  );
};
