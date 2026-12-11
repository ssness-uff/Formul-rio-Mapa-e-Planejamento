import React, { useEffect, useState } from 'react';
import { BookOpen, Download, FileText, Globe, History, Printer, ShieldCheck, X } from 'lucide-react';
import {
  buildDynamicManuals,
  buildStandaloneManualHtml,
  type ManualSection
} from '../domain/manualBuilder';
import type { UnifiedPlatformState } from '../domain/types';
import { executeElementPrint } from '../utils/printSheet';

interface ManualModalProps {
  open: boolean;
  state: UnifiedPlatformState;
  onClose: () => void;
  onToast?: (msg: string, kind?: 'ok' | 'err' | 'info') => void;
}

type ManualTab = 'operacional' | 'formulario' | 'portal' | 'changelog';

export const ManualModal: React.FC<ManualModalProps> = ({ open, state, onClose, onToast }) => {
  const [tab, setTab] = useState<ManualTab>('operacional');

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

  const bundle = buildDynamicManuals(state);

  const handleDownloadHtmlGuide = () => {
    const kind = tab === 'formulario' ? 'formulario' : 'operacional';
    const html = buildStandaloneManualHtml(bundle, kind);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      kind === 'formulario'
        ? `Manual_Formulario_SSN_v${bundle.versaoSistema}.html`
        : `Manual_Operacoes_SSN_v${bundle.versaoSistema}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderSections = (sections: ManualSection[]) => (
    <div className="space-y-5">
      {sections.map(sec => (
        <section key={sec.id} className="space-y-3 border-b border-[#D9E3D3] pb-4 last:border-b-0">
          <div>
            <h3 className="text-base font-bold text-[#1B4332] m-0">{sec.titulo}</h3>
            <p className="text-xs text-[#46584A] m-0 mt-0.5">{sec.subtitulo}</p>
          </div>
          {sec.blocos.map(bl => (
            <div key={bl.titulo} className="bg-[#F5F8F3] border border-[#D9E3D3] rounded-lg p-3 space-y-1.5">
              <strong className="text-xs text-[#173A2A]">{bl.titulo}</strong>
              <ul className="m-0 pl-4 space-y-1 text-xs text-[#1B2A1E]">
                {bl.itens.map((it, idx) => (
                  <li key={idx}>{it}</li>
                ))}
              </ul>
            </div>
          ))}
          {sec.tabela && (
            <table className="w-full border-collapse text-[11.5px]">
              <thead>
                <tr className="bg-[#245A1F] text-white">
                  {sec.tabela.cabecalhos.map(h => (
                    <th key={h} className="border border-[#B9C7B2] px-2.5 py-1.5 text-left">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sec.tabela.linhas.map((ln, idx) => (
                  <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-[#F5F8F3]'}>
                    {ln.map((cell, ci) => (
                      <td key={ci} className="border border-[#D9E3D3] px-2.5 py-1.5 align-top">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr className="total-row-gold">
                  <td colSpan={sec.tabela.cabecalhos.length} className="border border-[#D4A017] px-2.5 py-1.5">
                    {sec.tabela.rodapeTotal}
                  </td>
                </tr>
              </tbody>
            </table>
          )}
        </section>
      ))}
    </div>
  );

  return (
    <div
      className="print-modal-root fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto modal-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-dlg-title"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="print-modal-card w-full max-w-5xl rounded-2xl border shadow-2xl overflow-hidden max-h-[92vh] flex flex-col modal-panel-enter"
        style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
      >
        <div
          className="no-print px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-3"
          style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--line-1)' }}
        >
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5" style={{ color: 'var(--brand)' }} />
            <div>
              <h3 id="manual-dlg-title" className="text-base font-semibold m-0">
                Manuais Vivos Auto-Atualizáveis · Versão {bundle.versaoSistema}
              </h3>
              <p className="text-xs m-0" style={{ color: 'var(--ink-3)' }}>
                Sincronizado automaticamente com o estado atual ({bundle.semestreAtivo} ativo sobre {bundle.semestreComparacao}).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/Manual_de_Operacoes_Mapa_SSN.pdf"
              download="Manual_de_Operacoes_Mapa_SSN.pdf"
              className="btn btn-primary"
            >
              <Download className="w-3.5 h-3.5" />
              Baixar Manual Operacional (PDF)
            </a>
            <a
              href="/Manual_de_Instrucoes_Formulario_SSN.pdf"
              download="Manual_de_Instrucoes_Formulario_SSN.pdf"
              className="btn"
              style={{ color: 'var(--brand-text)' }}
            >
              <Download className="w-3.5 h-3.5" />
              Baixar Manual do Formulário (PDF)
            </a>
            <button
              type="button"
              onClick={handleDownloadHtmlGuide}
              className="btn"
            >
              <FileText className="w-3.5 h-3.5" />
              Baixar Guia HTML
            </button>
            <button
              type="button"
              onClick={() =>
                executeElementPrint(
                  'ssn-manual-print-sheet',
                  `Manual SSN/UFF v${bundle.versaoSistema}`,
                  {
                    orientation: 'portrait',
                    onPrinted: () =>
                      onToast?.('Manual preparado para impressão / salvamento em PDF.', 'ok'),
                    onError: msg => onToast?.(msg, 'err')
                  }
                )
              }
              className="btn btn-gold"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir Manual / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn"
            >
              <X className="w-3.5 h-3.5" />
              Fechar
            </button>
          </div>
        </div>

        <div
          className="no-print px-5 py-2.5 border-b flex flex-wrap gap-1.5"
          style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
        >
          {[
            { id: 'operacional' as const, label: 'Manual Operacional (Plataforma)', icon: <BookOpen className="w-3.5 h-3.5" /> },
            { id: 'formulario' as const, label: 'Manual do Formulário Externo', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
            { id: 'portal' as const, label: 'Guia de Links, Isolamento & Portal', icon: <Globe className="w-3.5 h-3.5" /> },
            { id: 'changelog' as const, label: 'Atualizações do Programa', icon: <History className="w-3.5 h-3.5" /> }
          ].map(t => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rel-subtab ${active ? 'on' : ''}`}
              >
                {t.icon}
                {t.label}
              </button>
            );
          })}
        </div>

        <div id="ssn-manual-print-sheet" className="p-6 overflow-y-auto bg-white text-[#0F2E12] space-y-4">
          <div className="border-b-2 border-[#245A1F] pb-3 flex justify-between items-end">
            <div>
              <p className="uppercase tracking-widest text-[10px] font-bold text-[#245A1F] m-0">
                Universidade Federal Fluminense · Escola de Serviço Social · Departamento SSN
              </p>
              <h2 className="text-lg font-bold m-0 mt-1 text-[#0C1A10]">
                {tab === 'operacional' && `Manual de Operação Unificada (Mapa + Planejamento)`}
                {tab === 'formulario' && `Manual do Formulário Externo Isolado`}
                {tab === 'portal' && `Arquitetura de Links, Isolamento & Incorporação em Portal`}
                {tab === 'changelog' && `Histórico Vivo de Atualizações do Sistema SSN/UFF`}
              </h2>
            </div>
            <div className="text-right text-[11px] text-[#46584A] tabular-nums">
              <div>Versão <strong>{bundle.versaoSistema}</strong></div>
              <div>Gerado ao vivo em {bundle.geradoEm}</div>
            </div>
          </div>

          {tab === 'operacional' && renderSections(bundle.operacional)}
          {tab === 'formulario' && renderSections(bundle.formularioExterno)}
          {tab === 'portal' && renderSections(bundle.portalEArquitetura)}
          {tab === 'changelog' && (
            <div className="space-y-4">
              {bundle.changelog.map(ch => (
                <div key={ch.versao} className="border border-[#D9E3D3] rounded-lg p-4 bg-[#F5F8F3]">
                  <div className="flex items-center justify-between mb-1.5">
                    <strong className="text-sm text-[#1B4332]">
                      Versão {ch.versao} — {ch.destaque}
                    </strong>
                    <span className="text-xs font-mono text-[#46584A]">{ch.data}</span>
                  </div>
                  <ul className="m-0 pl-4 space-y-1 text-xs text-[#1B2A1E]">
                    {ch.mudancas.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
