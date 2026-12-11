import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  BookMarked,
  CalendarClock,
  FileCheck2,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Sparkles,
  UserCheck,
  X
} from 'lucide-react';
import {
  computePrevisaoFormulario
} from '../domain/integration';
import { sortRecords, toCodCompleto } from '../domain/normalization';
import type {
  EmentaRegistro,
  PrintRequest,
  TipoDisciplina,
  UnifiedPlatformState
} from '../domain/types';

export type HistoricoPlanSubTab = 'timeline' | 'previsao' | 'dossie' | 'ementas';

interface HistoricoPlanejamentoViewProps {
  state: UnifiedPlatformState;
  semestre: string;
  onCaptureSnapshot: (sem: string) => void;
  onRebuildDossieAno: (ano: string) => void;
  onSaveEmenta: (item: EmentaRegistro) => void;
  onQuickPrint: (req: PrintRequest) => void;
}

export const HistoricoPlanejamentoView: React.FC<HistoricoPlanejamentoViewProps> = ({
  state,
  semestre,
  onCaptureSnapshot,
  onRebuildDossieAno,
  onSaveEmenta,
  onQuickPrint
}) => {
  const [subTab, setSubTab] = useState<HistoricoPlanSubTab>('timeline');
  const [anoFiltro, setAnoFiltro] = useState<string>(semestre.split('.')[0] || '2027');
  const [searchEmenta, setSearchEmenta] = useState<string>('');
  const [searchDossie, setSearchDossie] = useState<string>('');
  const [editingEmenta, setEditingEmenta] = useState<EmentaRegistro | null>(null);

  useEffect(() => {
    if (!editingEmenta) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setEditingEmenta(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editingEmenta]);

  const snapshots = useMemo(
    () => sortRecords(state.historicoSemestres, s => s.semestre, 'desc'),
    [state.historicoSemestres]
  );

  const previsao = useMemo(
    () => computePrevisaoFormulario(state, semestre),
    [state, semestre]
  );

  const anosDisponiveis = useMemo(() => {
    const set = new Set<string>([
      semestre.split('.')[0] || '2027',
      '2027',
      '2026',
      ...state.dossiesAnuais.map(d => d.ano)
    ]);
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [semestre, state.dossiesAnuais]);

  const dossiesFiltrados = useMemo(() => {
    const q = searchDossie.trim().toLowerCase();
    return sortRecords(
      state.dossiesAnuais.filter(d => {
        if (d.ano !== anoFiltro) return false;
        if (!q) return true;
        return `${d.docente} ${d.turmasMinistradas.join(' ')} ${d.pesquisasResumo.join(' ')} ${d.bolsistasCreditados.join(' ')}`
          .toLowerCase()
          .includes(q);
      }),
      d => d.docente,
      'asc'
    );
  }, [state.dossiesAnuais, anoFiltro, searchDossie]);

  const ementasFiltradas = useMemo(() => {
    const q = searchEmenta.trim().toLowerCase();
    return sortRecords(
      state.bancoEmentas.filter(e => {
        if (!q) return true;
        return `${e.codigo} ${e.disciplina} ${e.ementa} ${e.objetivos || ''} ${e.bibliografia || ''}`
          .toLowerCase()
          .includes(q);
      }),
      e => e.codigo,
      'asc'
    );
  }, [state.bancoEmentas, searchEmenta]);

  const tabs: Array<{ id: HistoricoPlanSubTab; label: string; icon: React.ReactNode }> = [
    { id: 'timeline', label: 'Linha do Tempo & Dias Preferenciais', icon: <CalendarClock className="w-3.5 h-3.5" /> },
    { id: 'previsao', label: 'Relatório Preditivo de Respostas', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'dossie', label: 'Dossiê Anual Docente', icon: <UserCheck className="w-3.5 h-3.5" /> },
    { id: 'ementas', label: 'Acervo de Ementas', icon: <BookMarked className="w-3.5 h-3.5" /> }
  ];

  const handleCreateNewEmenta = () => {
    setEditingEmenta({
      id: `em-${Date.now()}`,
      codigo: 'SSN00',
      disciplina: '',
      tipo: 'Optativa',
      semestreReferencia: semestre,
      docenteAutor: '',
      ementa: '',
      objetivos: '',
      bibliografia: '',
      atualizadoEm: new Date().toISOString().slice(0, 10)
    });
  };

  return (
    <div className="space-y-4">
      <div
        className="rounded-2xl border p-4 shadow-xs flex flex-wrap items-center justify-between gap-3"
        style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Archive className="w-4 h-4" style={{ color: 'var(--brand-text)' }} />
            <h2 className="text-base font-semibold m-0">
              Histórico de Planejamento, Previsão &amp; Acervo Institucional
            </h2>
          </div>
          <p className="text-xs m-0" style={{ color: 'var(--ink-2)' }}>
            Memória plurianual SSN/ESS · Registro semestral de preferências, dossiês anuais impressos (zero PII) e ementas em abas sincronizadas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onCaptureSnapshot(semestre)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
            style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--line-2)' }}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Registrar Snapshot {semestre}
          </button>
          {subTab === 'previsao' && (
            <button
              type="button"
              onClick={() => onQuickPrint({ mode: 'previsao_formulario' })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#F3F8F1] cursor-pointer"
              style={{ backgroundColor: 'var(--brand)' }}
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir Previsão
            </button>
          )}
          {subTab === 'dossie' && (
            <button
              type="button"
              onClick={() => onQuickPrint({ mode: 'dossie_anual_docente' })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#F3F8F1] cursor-pointer"
              style={{ backgroundColor: 'var(--brand)' }}
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir Dossiê {anoFiltro}
            </button>
          )}
        </div>
      </div>

      {/* Sub-tab bar */}
      <div
        className="flex flex-wrap gap-1.5 border-b pb-2"
        style={{ borderColor: 'var(--line-1)' }}
        role="tablist"
        aria-label="Subseções do Histórico de Planejamento"
      >
        {tabs.map(t => {
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(t.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--brand)' : 'var(--paper-1)',
                borderColor: active ? 'var(--brand)' : 'var(--line-1)',
                color: active ? '#F3F8F1' : 'var(--ink-1)'
              }}
            >
              {t.icon}
              {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. LINHA DO TEMPO & DIAS PREFERENCIAIS */}
      {subTab === 'timeline' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div
              className="rounded-xl border p-3.5"
              style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
            >
              <div className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--ink-2)' }}>
                Semestres Arquivados
              </div>
              <div className="text-2xl font-bold tabular-nums mt-1">{snapshots.length}</div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--ink-3)' }}>
                Série contada a partir deste ciclo
              </div>
            </div>
            <div
              className="rounded-xl border p-3.5"
              style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
            >
              <div className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--ink-2)' }}>
                Dias Preferenciais ({semestre})
              </div>
              <div className="text-2xl font-bold tabular-nums mt-1">
                {previsao.rankingDiasPreferenciais[0]?.dia || '2ª / 4ª'}
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--ink-3)' }}>
                Dia com maior procura declarada
              </div>
            </div>
            <div
              className="rounded-xl border p-3.5"
              style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
            >
              <div className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--ink-2)' }}>
                Acervo de Ementas &amp; Dossiês
              </div>
              <div className="text-2xl font-bold tabular-nums mt-1">
                {state.bancoEmentas.length} / {state.dossiesAnuais.length}
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--ink-3)' }}>
                Ementas catalogadas / registros anuais
              </div>
            </div>
          </div>

          <div
            className="rounded-2xl border p-4 shadow-xs space-y-3"
            style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
          >
            <h3 className="text-sm font-semibold m-0">
              Comparativo Histórico por Semestre (Entregas, Grade, CH &amp; Dias Mais Demandados)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                    <th className="py-2 px-3 text-left">Semestre</th>
                    <th className="py-2 px-3 text-left">Capturado em</th>
                    <th className="py-2 px-3 text-right">Docentes Resp.</th>
                    <th className="py-2 px-3 text-right">Turmas Alocadas</th>
                    <th className="py-2 px-3 text-right">Optativas</th>
                    <th className="py-2 px-3 text-right">Licenças</th>
                    <th className="py-2 px-3 text-left">Dias Preferenciais / Síntese</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
                  {snapshots.map(snap => {
                    const topDias = Object.entries(snap.preferenciasDias || {})
                      .filter(([, count]) => count > 0)
                      .sort((a, b) => b[1] - a[1])
                      .map(([dia, count]) => `${dia} (${count})`);
                    return (
                      <tr key={snap.semestre}>
                        <td className="py-2 px-3 font-bold tabular-nums">{snap.semestre}</td>
                        <td className="py-2 px-3 tabular-nums" style={{ color: 'var(--ink-2)' }}>
                          {snap.capturadoEm}
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums">{snap.totalRespondentes}</td>
                        <td className="py-2 px-3 text-right tabular-nums">{snap.totalAlocacoes}</td>
                        <td className="py-2 px-3 text-right tabular-nums font-semibold">{snap.optativasConfirmadas}</td>
                        <td className="py-2 px-3 text-right tabular-nums">{snap.licencasPrevistas}</td>
                        <td className="py-2 px-3">
                          <div className="font-medium">
                            {topDias.join(', ') || 'Sem preferência explícita'}
                          </div>
                          <div className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                            {snap.observacoes}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div
            className="rounded-2xl border p-4 shadow-xs space-y-2.5"
            style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
          >
            <h3 className="text-sm font-semibold m-0">
              Distribuição de Preferência por Dia da Semana ({semestre})
            </h3>
            <div className="space-y-2">
              {previsao.rankingDiasPreferenciais.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--ink-2)' }}>
                  Nenhuma preferência de dia registrada para {semestre} ainda.
                </p>
              ) : (
                previsao.rankingDiasPreferenciais.map(item => {
                  const maxCount = Math.max(
                    1,
                    ...previsao.rankingDiasPreferenciais.map(d => d.contagem)
                  );
                  const pct = Math.round((item.contagem / maxCount) * 100);
                  return (
                    <div key={item.dia} className="grid grid-cols-12 items-center gap-2 text-xs">
                      <div className="col-span-3 sm:col-span-2 font-semibold">{item.dia}</div>
                      <div className="col-span-7 sm:col-span-8 h-2.5 rounded overflow-hidden" style={{ backgroundColor: 'var(--paper-2)' }}>
                        <div
                          className="h-full rounded"
                          style={{ width: `${pct}%`, backgroundColor: 'var(--brand)' }}
                        />
                      </div>
                      <div className="col-span-2 text-right tabular-nums font-semibold">
                        {item.contagem} ind.
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. RELATÓRIO PREDITIVO DE RESPOSTAS */}
      {subTab === 'previsao' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div
              className="rounded-xl border p-3.5"
              style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
            >
              <div className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--ink-2)' }}>
                Docentes Mapeados ({semestre})
              </div>
              <div className="text-2xl font-bold tabular-nums mt-1">{previsao.totalAnalisados}</div>
              <div className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                Cruzamento de respostas do formulário × grade
              </div>
            </div>
            <div
              className="rounded-xl border p-3.5"
              style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
            >
              <div className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--ink-2)' }}>
                Possíveis Licenças / Afastamentos
              </div>
              <div className="text-2xl font-bold tabular-nums mt-1" style={{ color: 'var(--gold-2)' }}>
                {previsao.possiveisLicencas.length}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                Sinalização para cobertura futura no Depto
              </div>
            </div>
            <div
              className="rounded-xl border p-3.5"
              style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
            >
              <div className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--ink-2)' }}>
                Disciplinas + Recorrentes
              </div>
              <div className="text-2xl font-bold tabular-nums mt-1">
                {previsao.disciplinasMaisRecorrentes[0]?.codigo || '—'}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                {previsao.disciplinasMaisRecorrentes[0]?.nome || 'Sem recorrência'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div
              className="rounded-2xl border p-4 shadow-xs space-y-2.5"
              style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
            >
              <h3 className="text-sm font-semibold m-0">
                Previsibilidade Docente para Semestres Futuros ({semestre})
              </h3>
              <div className="overflow-x-auto max-h-96">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                      <th className="py-1.5 px-2.5 text-left">Docente</th>
                      <th className="py-1.5 px-2.5 text-left">Tendência de Disciplinas</th>
                      <th className="py-1.5 px-2.5 text-left">Dias &amp; Fila</th>
                      <th className="py-1.5 px-2.5 text-left">Previsão de Licença</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
                    {previsao.itensDocentes.map(it => (
                      <tr key={it.docente}>
                        <td className="py-1.5 px-2.5 font-semibold">{it.docente}</td>
                        <td className="py-1.5 px-2.5">
                          {it.disciplinasRecorrentes.join(', ') || 'Sem escolha recente'}
                        </td>
                        <td className="py-1.5 px-2.5">
                          <div>{it.diasMaisFrequentes.join(', ') || 'Sem dia preferencial'}</div>
                          <div className="text-[10.5px]" style={{ color: 'var(--ink-3)' }}>
                            Optativa: {it.aptidaoOptativa}
                          </div>
                        </td>
                        <td className="py-1.5 px-2.5">
                          <span style={{ color: it.probabilidadeLicenca !== 'Baixa' ? 'var(--gold-2)' : 'var(--ink-2)' }}>
                            {it.probabilidadeLicenca}: {it.motivoLicenca}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div
              className="rounded-2xl border p-4 shadow-xs space-y-2.5"
              style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
            >
              <h3 className="text-sm font-semibold m-0">
                Disciplinas com Maior Continuidade de Escolha no Formulário
              </h3>
              <div className="overflow-x-auto max-h-96">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                      <th className="py-1.5 px-2.5 text-left">Código</th>
                      <th className="py-1.5 px-2.5 text-left">Disciplina</th>
                      <th className="py-1.5 px-2.5 text-right">Indicações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
                    {previsao.disciplinasMaisRecorrentes.map(d => (
                      <tr key={d.codigo}>
                        <td className="py-1.5 px-2.5 font-mono font-bold">{toCodCompleto(d.codigo)}</td>
                        <td className="py-1.5 px-2.5">{d.nome}</td>
                        <td className="py-1.5 px-2.5 text-right tabular-nums font-semibold">
                          {d.ocorrencias}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. DOSSIÊ ANUAL DOCENTE */}
      {subTab === 'dossie' && (
        <div
          className="rounded-2xl border p-4 shadow-xs space-y-3"
          style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="dossie-ano-sel" className="text-xs font-semibold">
                Ano-base do Dossiê:
              </label>
              <select
                id="dossie-ano-sel"
                value={anoFiltro}
                onChange={e => setAnoFiltro(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg text-xs border font-semibold tabular-nums"
                style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
              >
                {anosDisponiveis.map(a => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => onRebuildDossieAno(anoFiltro)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--line-2)' }}
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                Consolidar Dossiê {anoFiltro}
              </button>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5" style={{ color: 'var(--ink-3)' }} />
              <input
                type="text"
                value={searchDossie}
                onChange={e => setSearchDossie(e.target.value)}
                placeholder="Filtrar docente ou bolsista..."
                className="pl-8 pr-3 py-1.5 rounded-lg text-xs border w-60"
                style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                  <th className="py-2 px-2.5 text-left">Docente</th>
                  <th className="py-2 px-2.5 text-right">CH Anual</th>
                  <th className="py-2 px-2.5 text-left">Disciplinas Ministradas</th>
                  <th className="py-2 px-2.5 text-left">Orientações</th>
                  <th className="py-2 px-2.5 text-left">Pesquisa &amp; Bolsistas (máx. 100c)</th>
                  <th className="py-2 px-2.5 text-left">Extensão &amp; Licenças</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
                {dossiesFiltrados.map(d => (
                  <tr key={d.id}>
                    <td className="py-2 px-2.5 font-semibold">{d.docente}</td>
                    <td className="py-2 px-2.5 text-right tabular-nums font-bold">{d.chAnualEstimada}h</td>
                    <td className="py-2 px-2.5">{d.turmasMinistradas.join(', ') || '—'}</td>
                    <td className="py-2 px-2.5">{d.orientacoesResumo}</td>
                    <td className="py-2 px-2.5">
                      <div>{d.pesquisasResumo.join('; ') || '—'}</div>
                      {d.bolsistasCreditados.length > 0 && (
                        <div className="text-[10.5px] font-medium mt-0.5" style={{ color: 'var(--brand-text)' }}>
                          Bolsistas: {d.bolsistasCreditados.join('; ')}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-2.5">
                      <div>{d.extensoesResumo.join('; ') || '—'}</div>
                      {d.licencasAno.length > 0 && (
                        <div className="text-[10.5px]" style={{ color: 'var(--gold-2)' }}>
                          Licenças: {d.licencasAno.join(', ')}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {dossiesFiltrados.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-4 text-center" style={{ color: 'var(--ink-2)' }}>
                      Nenhum dossiê consolidado para {anoFiltro}. Clique em "Consolidar Dossiê {anoFiltro}" acima.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. ACERVO DE EMENTAS */}
      {subTab === 'ementas' && (
        <div
          className="rounded-2xl border p-4 shadow-xs space-y-3"
          style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5" style={{ color: 'var(--ink-3)' }} />
              <input
                type="text"
                value={searchEmenta}
                onChange={e => setSearchEmenta(e.target.value)}
                placeholder="Buscar código, disciplina ou ementa..."
                className="pl-8 pr-3 py-1.5 rounded-lg text-xs border w-72"
                style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
              />
            </div>
            <button
              type="button"
              onClick={handleCreateNewEmenta}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#F3F8F1] cursor-pointer"
              style={{ backgroundColor: 'var(--brand)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              Adicionar Ementa ao Acervo
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1' }}>
                  <th className="py-2 px-2.5 text-left">Código</th>
                  <th className="py-2 px-2.5 text-left">Disciplina</th>
                  <th className="py-2 px-2.5 text-left">Tipo / Semestre Ref.</th>
                  <th className="py-2 px-2.5 text-left">Ementa &amp; Referências</th>
                  <th className="py-2 px-2.5 text-left">Atualização</th>
                  <th className="py-2 px-2.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--line-1)' }}>
                {ementasFiltradas.map(em => (
                  <tr key={em.id}>
                    <td className="py-2 px-2.5 font-mono font-bold">{toCodCompleto(em.codigo)}</td>
                    <td className="py-2 px-2.5 font-semibold">{em.disciplina}</td>
                    <td className="py-2 px-2.5 tabular-nums">
                      {em.tipo} · {em.semestreReferencia}
                    </td>
                    <td className="py-2 px-2.5">
                      <div>{em.ementa}</div>
                      {(em.objetivos || em.bibliografia) && (
                        <div className="text-[10.5px] mt-0.5" style={{ color: 'var(--ink-3)' }}>
                          {em.objetivos ? `Obj.: ${em.objetivos}` : ''}
                          {em.objetivos && em.bibliografia ? ' · ' : ''}
                          {em.bibliografia ? `Ref.: ${em.bibliografia}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-2.5 tabular-nums">{em.atualizadoEm}</td>
                    <td className="py-2 px-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setEditingEmenta({ ...em })}
                        className="px-2.5 py-1 rounded border text-[11px] font-medium cursor-pointer"
                        style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                      >
                        Editar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal de edição/criação de ementa */}
      {editingEmenta && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 modal-backdrop-enter"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ementa-modal-title"
          onClick={e => {
            if (e.target === e.currentTarget) setEditingEmenta(null);
          }}
        >
          <div
            className="w-full max-w-lg rounded-2xl border p-5 space-y-3 shadow-2xl modal-panel-enter"
            style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
          >
            <div className="flex items-center justify-between">
              <h3 id="ementa-modal-title" className="text-sm font-semibold m-0">
                Acervo Institucional de Ementas
              </h3>
              <button
                type="button"
                onClick={() => setEditingEmenta(null)}
                aria-label="Fechar modal"
                className="p-1 rounded-lg border cursor-pointer"
                style={{ borderColor: 'var(--line-1)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div>
                <label className="block font-semibold mb-1">Código</label>
                <input
                  value={editingEmenta.codigo}
                  onChange={e => setEditingEmenta({ ...editingEmenta, codigo: e.target.value.toUpperCase() })}
                  className="w-full px-2.5 py-1.5 rounded-lg border font-mono"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Tipo</label>
                <select
                  value={editingEmenta.tipo}
                  onChange={e => setEditingEmenta({ ...editingEmenta, tipo: e.target.value as TipoDisciplina })}
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                >
                  <option value="Obrigatoria">Obrigatória</option>
                  <option value="Optativa">Optativa</option>
                  <option value="Estagio">Estágio</option>
                  <option value="TCC">TCC</option>
                  <option value="Outro">Outro</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Semestre Ref.</label>
                <input
                  value={editingEmenta.semestreReferencia}
                  onChange={e => setEditingEmenta({ ...editingEmenta, semestreReferencia: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border tabular-nums"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block font-semibold mb-1">Nome da Disciplina</label>
                <input
                  value={editingEmenta.disciplina}
                  onChange={e => setEditingEmenta({ ...editingEmenta, disciplina: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block font-semibold mb-1">Ementa</label>
                <textarea
                  rows={4}
                  value={editingEmenta.ementa}
                  onChange={e => setEditingEmenta({ ...editingEmenta, ementa: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block font-semibold mb-1">Objetivos / Bibliografia (opcional)</label>
                <input
                  value={editingEmenta.objetivos || ''}
                  onChange={e => setEditingEmenta({ ...editingEmenta, objetivos: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingEmenta(null)}
                className="px-3.5 py-1.5 rounded-lg text-xs border cursor-pointer"
                style={{ borderColor: 'var(--line-2)' }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveEmenta({
                    ...editingEmenta,
                    atualizadoEm: new Date().toISOString().slice(0, 10)
                  });
                  setEditingEmenta(null);
                }}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold text-[#F3F8F1] cursor-pointer"
                style={{ backgroundColor: 'var(--brand)' }}
              >
                Salvar no Acervo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
