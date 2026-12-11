import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  ExternalLink,
  FileSpreadsheet,
  LogOut,
  PlusCircle,
  RefreshCw,
  Save,
  X,
  XCircle
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  DEFAULT_SHEET_IDS,
  describePendingWriteTargets,
  extractSpreadsheetId,
  type SheetIdsConfig,
  type SheetsSyncReport,
  type SheetWriteTargetId
} from '../services/googleSheetsSync';
import type { UnifiedPlatformState } from '../domain/types';

interface GoogleSheetsSyncModalProps {
  open: boolean;
  initialView: 'sync' | 'confirm_write' | 'confirm_create_base';
  user: User | null;
  hasToken: boolean;
  busy: boolean;
  sheetIds: SheetIdsConfig;
  dirtyTargets: SheetWriteTargetId[];
  lastReport: SheetsSyncReport | null;
  state: UnifiedPlatformState;
  onClose: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveIds: (cfg: SheetIdsConfig) => void;
  onLoadFromSheets: () => Promise<void>;
  onConfirmWriteSheets: (targets: SheetWriteTargetId[]) => Promise<void>;
  onConfirmCreateBase: () => Promise<void>;
}

const ALL_WRITE_TARGETS: SheetWriteTargetId[] = [
  'grade_base',
  'cadastros_base',
  'historico_acervo',
  'fila',
  'afastamentos',
  'mapa_validacoes',
  'mapa_alertas',
  'mapa_catalogo',
  'mapa_docentes'
];

export const GoogleSignInButton: React.FC<{
  onClick: () => void;
  disabled?: boolean;
  label?: string;
  compact?: boolean;
}> = ({ onClick, disabled, label = 'Entrar com Google', compact = false }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={`inline-flex items-center gap-2 rounded-lg border font-medium transition shadow-xs cursor-pointer disabled:opacity-60 ${
      compact ? 'px-2.5 py-1.5 text-[12px]' : 'px-3.5 py-2 text-[13px]'
    }`}
    style={{
      backgroundColor: '#FFFFFF',
      color: '#1F1F1F',
      borderColor: '#747775'
    }}
  >
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      className={compact ? 'w-4 h-4 shrink-0' : 'w-[18px] h-[18px] shrink-0'}
      aria-hidden="true"
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
    <span>{label}</span>
  </button>
);

export const GoogleSheetsSyncModal: React.FC<GoogleSheetsSyncModalProps> = ({
  open,
  initialView,
  user,
  hasToken,
  busy,
  sheetIds,
  dirtyTargets,
  lastReport,
  state,
  onClose,
  onSignIn,
  onSignOut,
  onSaveIds,
  onLoadFromSheets,
  onConfirmWriteSheets,
  onConfirmCreateBase
}) => {
  const [view, setView] = useState<'sync' | 'confirm_write' | 'confirm_create_base'>(initialView);
  const [draftIds, setDraftIds] = useState<SheetIdsConfig>(sheetIds);
  const [selectedTargets, setSelectedTargets] = useState<SheetWriteTargetId[]>([]);

  useEffect(() => {
    if (open) {
      setView(initialView);
      setDraftIds(sheetIds);
      setSelectedTargets(dirtyTargets.length > 0 ? [...dirtyTargets] : ['grade_base', 'fila']);
    }
  }, [open, initialView, sheetIds, dirtyTargets]);

  useEffect(() => {
    if (!open || busy) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  const targetInfos = describePendingWriteTargets(ALL_WRITE_TARGETS, state, draftIds);
  const selectedInfos = targetInfos.filter(t => selectedTargets.includes(t.id));
  const needsBaseForSelection = selectedTargets.some(
    t => t === 'grade_base' || t === 'cadastros_base' || t === 'historico_acervo'
  );
  const missingBaseId = needsBaseForSelection && !extractSpreadsheetId(draftIds.baseId);

  const toggleTarget = (id: SheetWriteTargetId) => {
    setSelectedTargets(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleApplyIds = () => {
    onSaveIds({
      mapaId: extractSpreadsheetId(draftIds.mapaId) || DEFAULT_SHEET_IDS.mapaId,
      filaId: extractSpreadsheetId(draftIds.filaId) || DEFAULT_SHEET_IDS.filaId,
      afastId: extractSpreadsheetId(draftIds.afastId) || DEFAULT_SHEET_IDS.afastId,
      cadId: extractSpreadsheetId(draftIds.cadId) || DEFAULT_SHEET_IDS.cadId,
      baseId: extractSpreadsheetId(draftIds.baseId)
    });
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 modal-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gs-sync-dlg-title"
      onClick={e => {
        if (!busy && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden modal-panel-enter"
        style={{
          backgroundColor: 'var(--paper-1)',
          borderColor: 'var(--line-1)'
        }}
      >
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between gap-3"
          style={{ backgroundColor: 'var(--brand)', color: '#F3F8F1', borderColor: 'var(--brand-2)' }}
        >
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-[#D4A017]" />
            <div>
              <h3 id="gs-sync-dlg-title" className="text-sm sm:text-base font-semibold m-0">
                Integração Direta com Planilhas Google · SSN/UFF
              </h3>
              <p className="text-[11px] text-[#DCEFE2] m-0">
                Leitura e gravação autenticadas nas planilhas do departamento (sem expor SIAPE/E-mail no painel).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de planilhas"
            className="btn btn-ghost px-2 py-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {/* Account Bar */}
          <div
            className="rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3"
            style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
          >
            <div className="space-y-0.5">
              <div className="font-semibold text-[13px]" style={{ color: 'var(--ink-0)' }}>
                {hasToken && user
                  ? `Conectado como ${user.email || user.displayName || 'Conta Google'}`
                  : 'Sessão Google Planilhas desconectada'}
              </div>
              <div style={{ color: 'var(--ink-3)' }}>
                {hasToken
                  ? 'Permissão ativa em memória nesta sessão para ler e gravar nas planilhas autorizadas.'
                  : 'Entre com sua conta Google institucional (@id.uff.br / proprietária das planilhas) para sincronizar dados reais.'}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {hasToken ? (
                <button
                  type="button"
                  onClick={onSignOut}
                  disabled={busy}
                  className="btn btn-sm"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Desconectar
                </button>
              ) : (
                <GoogleSignInButton
                  onClick={onSignIn}
                  disabled={busy}
                  label="Entrar com Google"
                />
              )}
            </div>
          </div>

          {view === 'confirm_create_base' ? (
            <div
              className="rounded-xl border p-4 space-y-3"
              style={{ backgroundColor: 'var(--gold-soft)', borderColor: 'var(--gold)' }}
            >
              <div className="flex items-start gap-2.5">
                <PlusCircle className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--gold-2)' }} />
                <div className="space-y-1">
                  <h4 className="text-sm font-bold m-0" style={{ color: 'var(--ink-0)' }}>
                    Confirmar criação da planilha &ldquo;Planejamento SSN — Base Integrada&rdquo;?
                  </h4>
                  <p className="m-0" style={{ color: 'var(--ink-2)' }}>
                    Será criada uma nova Planilha Google na sua conta com as abas{' '}
                    <strong>Aulas, Semestres, Disciplinas, Salas, RegrasCH, Config, DocentesCfg, ProjecaoCoordenacao, BancoEmentas, HistoricoPlanejamento e DossiesAnuais</strong>, já preenchida com a Grade e o acervo atual.
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={() => setView('sync')} className="btn" disabled={busy}>
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={onConfirmCreateBase}
                  disabled={busy || !hasToken}
                  className="btn btn-primary"
                >
                  <Database className="w-3.5 h-3.5" />
                  {busy ? 'Criando planilha...' : 'Confirmar criação da Planilha Base'}
                </button>
              </div>
            </div>
          ) : view === 'confirm_write' ? (
            <div className="space-y-3">
              <div
                className="rounded-xl border p-3.5 flex items-start gap-2.5"
                style={{ backgroundColor: 'var(--gold-soft)', borderColor: 'var(--gold)' }}
              >
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--gold-2)' }} />
                <div>
                  <div className="font-bold text-[13px]" style={{ color: 'var(--ink-0)' }}>
                    Confirmação obrigatória antes de gravar no Google Sheets
                  </div>
                  <p className="m-0 mt-0.5" style={{ color: 'var(--ink-2)' }}>
                    Selecione exatamente quais planilhas e abas deseja atualizar agora. Colunas confidenciais de servidor (SIAPE e E-mail no Mapa) são preservadas intactas.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {targetInfos.map(info => {
                  const checked = selectedTargets.includes(info.id);
                  const isDirty = dirtyTargets.includes(info.id);
                  return (
                    <label
                      key={info.id}
                      className="flex items-start gap-3 p-3 rounded-xl border cursor-pointer"
                      style={{
                        backgroundColor: checked ? 'var(--brand-soft)' : 'var(--paper-0)',
                        borderColor: checked ? 'var(--brand)' : 'var(--line-1)'
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleTarget(info.id)}
                        className="mt-1"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold" style={{ color: 'var(--ink-0)' }}>
                            {info.titulo}
                          </span>
                          {isDirty && (
                            <span
                              className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
                              style={{ backgroundColor: 'var(--gold-soft)', color: 'var(--gold-2)' }}
                            >
                              Alterado nesta sessão
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5" style={{ color: 'var(--ink-3)' }}>
                          {info.planilha} · Abas: <strong>{info.abas}</strong> ·{' '}
                          <strong>{info.itensAfetados}</strong> registro(s)
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>

              {missingBaseId && (
                <div
                  className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2"
                  style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--gold)' }}
                >
                  <span style={{ color: 'var(--ink-1)' }}>
                    Para gravar <strong>Grade</strong> ou <strong>Cadastros da Base</strong>, informe o ID da Planilha Base (Projeto 2) ou crie uma nova agora.
                  </span>
                  <button
                    type="button"
                    onClick={() => setView('confirm_create_base')}
                    className="btn btn-sm btn-gold"
                    disabled={!hasToken || busy}
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    Criar Planilha Base
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--line-1)' }}>
                <button type="button" onClick={() => setView('sync')} className="btn" disabled={busy}>
                  Voltar aos IDs e Leitura
                </button>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={onClose} className="btn" disabled={busy}>
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => onConfirmWriteSheets(selectedTargets)}
                    disabled={busy || !hasToken || selectedInfos.length === 0 || missingBaseId}
                    className="btn btn-primary"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {busy
                      ? 'Gravando no Google Sheets...'
                      : `Confirmar gravação (${selectedInfos.length} bloco(s))`}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Actions bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onLoadFromSheets}
                    disabled={busy || !hasToken}
                    className="btn btn-primary"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'opacity-50' : ''}`} />
                    {busy ? 'Lendo Planilhas...' : 'Carregar Tudo das Planilhas'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setView('confirm_write')}
                    disabled={busy || !hasToken}
                    className="btn btn-gold"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Gravar Alterações no Sheets
                    {dirtyTargets.length > 0 ? ` (${dirtyTargets.length})` : ''}
                  </button>
                </div>
                {!extractSpreadsheetId(draftIds.baseId) && (
                  <button
                    type="button"
                    onClick={() => setView('confirm_create_base')}
                    disabled={busy || !hasToken}
                    className="btn btn-sm"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    Criar Planilha Base do Planejamento
                  </button>
                )}
              </div>

              {/* Spreadsheet IDs Configuration */}
              <div
                className="rounded-xl border p-4 space-y-3"
                style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-[13px] font-semibold m-0" style={{ color: 'var(--ink-0)' }}>
                      IDs das 5 Planilhas Integradas (aceita ID ou URL do Google Drive)
                    </h4>
                    <p className="m-0 mt-0.5" style={{ color: 'var(--ink-3)' }}>
                      Os IDs oficiais do SSN já vêm preenchidos. Cole apenas o ID ou link da sua planilha{' '}
                      <strong>Base Integrada (Projeto 2)</strong> caso já exista.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setDraftIds({ ...DEFAULT_SHEET_IDS })}
                      className="btn btn-sm"
                    >
                      Restaurar padrão SSN
                    </button>
                    <button type="button" onClick={handleApplyIds} className="btn btn-sm btn-primary">
                      Salvar IDs
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(
                    [
                      ['baseId', '5. Base Integrada Planejamento (Grade / Aulas / Salas)', 'Cole o ID ou link (ou clique em Criar Planilha Base)'],
                      ['mapaId', '1. Mapa de Produção Docente (Projeto 1)', 'ID do Mapa de Produção'],
                      ['filaId', '2. Fila de Optativas', 'ID da Fila de Optativas'],
                      ['afastId', '3. Afastamentos & Licenças', 'ID de Afastamentos'],
                      ['cadId', '4. Cadastro Docentes (sem SIAPE no cliente)', 'ID de Cadastro Docentes']
                    ] as Array<[keyof SheetIdsConfig, string, string]>
                  ).map(([key, label, placeholder]) => {
                    const cleanId = extractSpreadsheetId(draftIds[key]);
                    return (
                      <div key={key} className={key === 'baseId' ? 'md:col-span-2' : ''}>
                        <div className="flex items-center justify-between mb-1">
                          <label htmlFor={`gs-id-${key}`} className="font-semibold" style={{ color: 'var(--ink-1)' }}>
                            {label}
                          </label>
                          {cleanId && (
                            <a
                              href={`https://docs.google.com/spreadsheets/d/${cleanId}/edit`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] hover:underline"
                              style={{ color: 'var(--brand-text)' }}
                            >
                              Abrir no Drive <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                        <input
                          id={`gs-id-${key}`}
                          type="text"
                          value={draftIds[key]}
                          onChange={e => setDraftIds(prev => ({ ...prev, [key]: e.target.value }))}
                          placeholder={placeholder}
                          className="ssn-input w-full px-2.5 py-1.5 font-mono text-[11px]"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Last Sync Report */}
              {lastReport && (
                <div
                  className="rounded-xl border p-3.5 space-y-2"
                  style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold" style={{ color: 'var(--ink-0)' }}>
                      Última sincronização ({lastReport.timestamp})
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {lastReport.items.map((it, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border px-2.5 py-2 flex items-start gap-2"
                        style={{
                          backgroundColor: it.ok ? 'var(--brand-soft)' : 'var(--gold-soft)',
                          borderColor: it.ok ? 'var(--brand)' : 'var(--gold)'
                        }}
                      >
                        {it.ok ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--brand-text)' }} />
                        ) : (
                          <XCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--danger)' }} />
                        )}
                        <div>
                          <div className="font-semibold" style={{ color: 'var(--ink-0)' }}>
                            {it.modulo}
                          </div>
                          <div style={{ color: 'var(--ink-2)' }}>{it.detalhe}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
