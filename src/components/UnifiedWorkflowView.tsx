import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CalendarRange,
  CheckCircle2,
  ClipboardCheck,
  CopyCheck,
  FileCheck2,
  GitCompareArrows,
  History,
  ListOrdered,
  Printer
} from 'lucide-react';
import type { PrimarySection } from './SidebarNav';
import type {
  AlertaMapa,
  AuditEntry,
  PrintRequest,
  UnifiedPlatformState
} from '../domain/types';
import type { WorkflowStageSummary } from '../domain/integration';

interface UnifiedWorkflowViewProps {
  state: UnifiedPlatformState;
  semestre: string;
  stages: WorkflowStageSummary[];
  alertas: AlertaMapa[];
  conflitosCount: number;
  demandaCount: number;
  licencasPrevistasCount: number;
  onNavigate: (sec: PrimarySection, subtab?: string) => void;
  onValidateAlert: (chave: string) => void;
  onConstruirPeloFormulario: () => void;
  onQuickPrint: (req: PrintRequest) => void;
}

export const UnifiedWorkflowView: React.FC<UnifiedWorkflowViewProps> = ({
  state,
  semestre,
  stages,
  alertas,
  conflitosCount,
  demandaCount,
  licencasPrevistasCount,
  onNavigate,
  onValidateAlert,
  onConstruirPeloFormulario,
  onQuickPrint
}) => {
  const mapa = state.mapaPorSemestre[semestre];
  const grade = state.gradesPorSemestre[semestre] || [];
  const totalAtivos = state.docentes.filter(d => d.ativo).length;
  const enviaram = mapa ? new Set(mapa.identificacao.map(i => i.docente)).size : 0;
  const alertasCriticos = alertas.filter(a => !a.validado && a.severidade !== 'info');
  const semBase = state.semestreComparacao || '2026.2';
  const origemLabel = state.origemGrades[semestre] || 'Formulário Externo';

  const stageTarget: Record<number, { sec: PrimarySection; sub?: string }> = {
    1: { sec: 'feeder' },
    2: { sec: 'mapa', sub: 'alertas' },
    3: { sec: 'planejamento', sub: 'grade' },
    4: { sec: 'mapa', sub: 'relatorios' }
  };

  return (
    <div className="space-y-5">
      {/* Academic Cycle Hero */}
      <section className="hero flex flex-col lg:flex-row lg:items-center justify-between gap-4" aria-label="Ciclo acadêmico ativo">
        <div className="space-y-1 relative z-[1] max-w-2xl">
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#DCEFE2]">
            Período {semestre} · Origem: {origemLabel}
          </div>
          <h2 className="text-[20px] sm:text-[22px] font-semibold m-0 leading-snug">
            Painel Acadêmico &amp; Fluxo do Semestre {semestre}
          </h2>
          <p className="text-[13px] text-[#DCEFE2]/90 m-0">
            Grade construída prioritariamente com as {enviaram}/{totalAtivos} respostas recebidas no Formulário Docente; lacunas pontuais podem ser agregadas da base {semBase} sob demanda.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 relative z-[1]">
          <button
            type="button"
            onClick={onConstruirPeloFormulario}
            className="btn btn-gold"
            title={`Reconstruir Grade ${semestre} com as preferências atuais do Formulário`}
          >
            <CopyCheck className="w-3.5 h-3.5" />
            Construir pelo Formulário
          </button>
          <button
            type="button"
            onClick={() => onNavigate('planejamento', 'pendencias')}
            className="btn btn-ghost"
          >
            <GitCompareArrows className="w-3.5 h-3.5" />
            Agregar Lacunas ({semBase})
          </button>
        </div>
      </section>

      {/* Academic KPI Band */}
      <section className="kpis" aria-label="Indicadores acadêmicos do período">
        <div className="kpi">
          <div className="kpi-ic green">
            <FileCheck2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium" style={{ color: 'var(--ink-3)' }}>
              Respostas Mapa ({semestre})
            </div>
            <div className="flex items-baseline gap-2">
              <strong className="text-[22px] font-serif-inst tabular-nums" style={{ color: 'var(--ink-0)' }}>
                {enviaram}/{totalAtivos}
              </strong>
              <span className="text-[11px]" style={{ color: 'var(--brand-text)' }}>
                {demandaCount} opções
              </span>
            </div>
          </div>
        </div>

        <div className="kpi">
          <div className="kpi-ic blue">
            <CalendarRange className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium" style={{ color: 'var(--ink-3)' }}>
              Grade &amp; Ensalamento
            </div>
            <div className="flex items-baseline gap-2">
              <strong className="text-[22px] font-serif-inst tabular-nums" style={{ color: 'var(--ink-0)' }}>
                {grade.length}
              </strong>
              <span
                className="text-[11px] font-medium"
                style={{ color: conflitosCount > 0 ? 'var(--danger)' : 'var(--brand-text)' }}
              >
                {conflitosCount > 0 ? `${conflitosCount} choque(s)` : 'Sem choques'}
              </span>
            </div>
          </div>
        </div>

        <div className="kpi">
          <div className="kpi-ic gold">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium" style={{ color: 'var(--ink-3)' }}>
              Alertas Pendentes
            </div>
            <div className="flex items-baseline gap-2">
              <strong className="text-[22px] font-serif-inst tabular-nums" style={{ color: 'var(--ink-0)' }}>
                {alertasCriticos.length}
              </strong>
              <span className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                {alertas.length} no radar
              </span>
            </div>
          </div>
        </div>

        <div className="kpi">
          <div className="kpi-ic green">
            <ListOrdered className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium" style={{ color: 'var(--ink-3)' }}>
              Licenças &amp; Fila Optativas
            </div>
            <div className="flex items-baseline gap-2">
              <strong className="text-[22px] font-serif-inst tabular-nums" style={{ color: 'var(--ink-0)' }}>
                {state.filaOptativas.length}
              </strong>
              <span className="text-[11px]" style={{ color: 'var(--ink-2)' }}>
                {licencasPrevistasCount} licença(s) Mapa
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Stage Operational Lifecycle Pipeline */}
      <section className="panel" aria-labelledby="pipeline-title">
        <div className="panel-head">
          <div className="flex items-center gap-3">
            <div className="ic" aria-hidden="true">
              <ClipboardCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 id="pipeline-title" className="text-[16px] font-semibold m-0">
                Etapas do Planejamento · Semestre {semestre}
              </h2>
              <p className="text-[12px] m-0 mt-0.5" style={{ color: 'var(--ink-3)' }}>
                Acompanhamento sequencial do recebimento docente até a consolidação da grade e relatórios.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onQuickPrint({ mode: 'mapa_rel6', rel6Id: 'todos' })}
              className="btn"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir 6 Relatórios
            </button>
            <button
              type="button"
              onClick={() => onNavigate('planejamento', 'grade')}
              className="btn btn-primary"
            >
              Abrir Grade {semestre}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {stages.map(st => {
            const target = stageTarget[st.etapa];
            return (
              <button
                key={st.etapa}
                type="button"
                onClick={() => onNavigate(target.sec, target.sub)}
                className="text-left rounded-xl border p-3.5 transition-colors duration-150 cursor-pointer flex flex-col justify-between gap-3"
                style={{
                  backgroundColor: 'var(--paper-0)',
                  borderColor: st.status === 'atencao' ? 'var(--gold)' : 'var(--line-1)'
                }}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-semibold" style={{ color: 'var(--brand-text)' }}>
                      {st.titulo}
                    </span>
                    {st.status === 'ok' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--brand)' }} />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" style={{ color: 'var(--gold)' }} />
                    )}
                  </div>
                  <p className="text-[11.5px] m-0" style={{ color: 'var(--ink-3)' }}>
                    {st.subtitulo}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="prog-track">
                    <div className="prog-fill" style={{ width: `${st.concluidoPct}%` }} />
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span style={{ color: 'var(--ink-2)' }}>{st.indicador}</span>
                    <strong className="tabular-nums" style={{ color: 'var(--brand-text)' }}>
                      {st.concluidoPct}%
                    </strong>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Priority Cross-Project Queue */}
        <section className="panel xl:col-span-7" aria-labelledby="prioridades-title">
          <div className="panel-head">
            <h3 id="prioridades-title" className="text-[15px] font-semibold m-0">
              Alertas &amp; Cruzamentos Prioritários ({alertas.length})
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onQuickPrint({ mode: 'mapa_rel6', rel6Id: 'ata' })}
                className="btn btn-sm"
              >
                <Printer className="w-3.5 h-3.5" />
                Ata
              </button>
              <button
                type="button"
                onClick={() => onNavigate('mapa', 'alertas')}
                className="btn btn-sm"
                style={{ color: 'var(--brand-text)' }}
              >
                Ver todos
              </button>
            </div>
          </div>

          <div className="p-4 space-y-2.5">
            {alertas.length === 0 ? (
              <div className="p-4 text-center text-xs" style={{ color: 'var(--ink-3)' }}>
                Nenhuma inconsistência cruzada pendente neste semestre.
              </div>
            ) : (
              alertas.slice(0, 6).map(al => (
                <div
                  key={al.chave}
                  className={`alert-item ${al.severidade} flex flex-wrap items-start justify-between gap-3`}
                >
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <strong style={{ color: 'var(--ink-0)' }}>{al.docente}</strong>
                      <span className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                        · {al.aba}
                        {al.origemIntegracao ? ' · Cruzamento Mapa × Grade' : ''}
                      </span>
                    </div>
                    <p className="text-xs m-0" style={{ color: 'var(--ink-1)' }}>
                      {al.detalhe}
                    </p>
                  </div>

                  <div className="shrink-0">
                    {!al.validado ? (
                      <button
                        type="button"
                        onClick={() => onValidateAlert(al.chave)}
                        className="btn btn-sm"
                      >
                        Marcar ciente
                      </button>
                    ) : (
                      <span className="text-[11px] font-semibold" style={{ color: 'var(--brand-text)' }}>
                        Validado
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Recent Operational Audit Trail */}
        <section className="panel xl:col-span-5" aria-labelledby="auditoria-title">
          <div className="panel-head">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4" style={{ color: 'var(--brand)' }} />
              <h3 id="auditoria-title" className="text-[15px] font-semibold m-0">
                Movimentações Recentes
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('historico')}
              className="btn btn-sm tabular-nums"
              style={{ color: 'var(--brand-text)' }}
            >
              Ver histórico ({Math.min(100, state.auditoria.length)})
            </button>
          </div>

          <div className="divide-y max-h-[360px] overflow-y-auto" style={{ borderColor: 'var(--line-1)' }}>
            {state.auditoria.slice(0, 8).map((aud: AuditEntry) => (
              <div key={aud.id} className="px-4 py-2.5 text-xs space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <strong style={{ color: 'var(--ink-0)' }}>{aud.campo}</strong>
                  <span className="text-[11px] tabular-nums" style={{ color: 'var(--ink-3)' }}>
                    {aud.timestamp}
                  </span>
                </div>
                <div style={{ color: 'var(--ink-2)' }}>
                  <span className="font-medium">{aud.aba}</span> · {aud.novo}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

