import React, { useMemo, useState } from 'react';
import { Download, History, Printer, Search } from 'lucide-react';
import { buildSafeCsv } from '../domain/integration';
import { chaveNormalizada } from '../domain/normalization';
import type { AuditEntry, PrintRequest } from '../domain/types';

interface HistoricoViewProps {
  auditoria: AuditEntry[];
  semestre: string;
  onQuickPrint: (req: PrintRequest) => void;
  onToast: (msg: string, kind?: 'ok' | 'err' | 'info') => void;
}

const OP_LABEL: Record<AuditEntry['operacao'], { label: string; bg: string; fg: string }> = {
  insert: { label: 'Inclusão', bg: 'var(--brand-soft)', fg: 'var(--brand-text)' },
  update: { label: 'Edição', bg: 'var(--paper-2)', fg: 'var(--ink-1)' },
  delete: { label: 'Exclusão', bg: 'var(--danger-bg)', fg: 'var(--danger)' },
  replace: { label: 'Substituição', bg: 'var(--gold-soft)', fg: 'var(--gold-2)' },
  sync_bridge: { label: 'Formulário / Ponte', bg: 'var(--brand-soft)', fg: 'var(--brand-text)' },
  validate_alert: { label: 'Validação Alerta', bg: 'var(--brand-soft)', fg: 'var(--brand-text)' },
  reorder_fila: { label: 'Fila Optativas', bg: 'var(--gold-soft)', fg: 'var(--gold-2)' },
  manual_validation: { label: 'Validação Manual', bg: 'var(--brand-soft)', fg: 'var(--brand-text)' }
};

export const HistoricoView: React.FC<HistoricoViewProps> = ({
  auditoria,
  semestre,
  onQuickPrint,
  onToast
}) => {
  const [query, setQuery] = useState('');
  const [opFilter, setOpFilter] = useState<'todos' | AuditEntry['operacao']>('todos');

  const recent100 = useMemo(() => auditoria.slice(0, 100), [auditoria]);

  const filtered = useMemo(() => {
    const q = chaveNormalizada(query);
    return recent100.filter(item => {
      if (opFilter !== 'todos' && item.operacao !== opFilter) return false;
      if (q) {
        const hay = chaveNormalizada(
          `${item.aba} ${item.campo} ${item.antigo} ${item.novo} ${item.usuario}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [recent100, query, opFilter]);

  const handleExportCsv = () => {
    const headers = ['Data/Hora', 'Operação', 'Aba/Módulo', 'Campo/Alvo', 'Anterior', 'Novo', 'Responsável'];
    const rows = filtered.map(a => [
      a.timestamp,
      OP_LABEL[a.operacao]?.label || a.operacao,
      a.aba,
      a.campo,
      a.antigo,
      a.novo,
      a.usuario
    ]);
    const csv = buildSafeCsv(headers, rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `historico_ssn_${semestre}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`Histórico (${filtered.length} evento(s)) exportado com segurança.`, 'ok');
  };

  return (
    <div className="space-y-4">
      <div className="panel">
        <div className="panel-head">
          <div className="flex items-center gap-3 min-w-0">
            <div className="ic" aria-hidden="true">
              <History className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold m-0 leading-tight">
                Histórico Operacional &amp; Auditoria ({recent100.length}/100)
              </h2>
              <p className="text-[12px] m-0 mt-0.5 truncate" style={{ color: 'var(--ink-3)' }}>
                Registro das 100 últimas inclusões, edições, exclusões, validações e movimentações da Fila.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onQuickPrint({ mode: 'historico', searchQuery: query })}
              className="btn btn-gold"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir Histórico (A4)
            </button>
            <button type="button" onClick={handleExportCsv} className="btn">
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
          </div>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search
                className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--ink-3)' }}
              />
              <input
                type="search"
                aria-label="Buscar no histórico"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Filtrar por aba, docente, disciplina ou alteração..."
                className="ssn-input w-full pl-8 pr-3 py-1.5"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="hist-op-filter" className="font-semibold" style={{ color: 'var(--ink-2)' }}>
                Operação:
              </label>
              <select
                id="hist-op-filter"
                value={opFilter}
                onChange={e => setOpFilter(e.target.value as 'todos' | AuditEntry['operacao'])}
                className="ssn-input px-2.5 py-1.5"
              >
                <option value="todos">Todas ({recent100.length})</option>
                <option value="insert">Inclusões</option>
                <option value="update">Edições</option>
                <option value="delete">Exclusões</option>
                <option value="sync_bridge">Formulário / Ponte</option>
                <option value="validate_alert">Validações de Alerta</option>
                <option value="manual_validation">Validações Manuais</option>
                <option value="reorder_fila">Fila de Optativas</option>
                <option value="replace">Substituições / Clones</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="ssn-table w-full text-xs border-collapse">
              <thead>
                <tr>
                  <th>Horário</th>
                  <th>Operação</th>
                  <th>Aba / Módulo</th>
                  <th>Alvo / Campo</th>
                  <th>Antes → Depois</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center" style={{ color: 'var(--ink-3)' }}>
                      Nenhum evento encontrado para o filtro selecionado.
                    </td>
                  </tr>
                ) : (
                  filtered.map(item => {
                    const meta = OP_LABEL[item.operacao] || OP_LABEL.update;
                    return (
                      <tr key={item.id}>
                        <td className="tabular-nums whitespace-nowrap" style={{ color: 'var(--ink-3)' }}>
                          {item.timestamp}
                        </td>
                        <td className="whitespace-nowrap">
                          <span
                            className="px-2 py-0.5 rounded-md text-[11px] font-semibold"
                            style={{ backgroundColor: meta.bg, color: meta.fg }}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="font-medium">{item.aba}</td>
                        <td className="font-semibold" style={{ color: 'var(--ink-0)' }}>
                          {item.campo}
                        </td>
                        <td>
                          <span style={{ color: 'var(--ink-3)' }}>{item.antigo}</span>
                          <span className="mx-1.5 opacity-60">→</span>
                          <span className="font-medium" style={{ color: 'var(--ink-1)' }}>
                            {item.novo}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
