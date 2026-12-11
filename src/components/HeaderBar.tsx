import React from 'react';
import { Bell, BookOpen, FileSpreadsheet, Moon, Plus, Printer, RefreshCw, Save, Search, Sun, Undo2 } from 'lucide-react';
import { GoogleSignInButton } from './GoogleSheetsSyncModal';

interface HeaderBarProps {
  semestreAtivo: string;
  semestreComparacao: string;
  semestresDisponiveis: string[];
  enviaramCount: number;
  totalAtivosCount: number;
  onChangeSemestre: (sem: string) => void;
  onChangeComparacao: (sem: string) => void;
  onAddSemestre: () => void;
  alertCount: number;
  onOpenAlerts: () => void;
  canUndo: boolean;
  onUndo: () => void;
  onOpenPrint: () => void;
  onOpenManual: () => void;
  onOpenCommandPalette: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  googleConnected: boolean;
  googleUserEmail?: string | null;
  sheetsBusy?: boolean;
  dirtySheetsCount?: number;
  onGoogleSignIn: () => void;
  onReadFromSheets: () => void;
  onOpenWriteSheets: () => void;
  onOpenSheetsConfig: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  semestreAtivo,
  semestreComparacao,
  semestresDisponiveis,
  enviaramCount,
  totalAtivosCount,
  onChangeSemestre,
  onChangeComparacao,
  onAddSemestre,
  alertCount,
  onOpenAlerts,
  canUndo,
  onUndo,
  onOpenPrint,
  onOpenManual,
  onOpenCommandPalette,
  theme,
  onToggleTheme,
  googleConnected,
  googleUserEmail,
  sheetsBusy = false,
  dirtySheetsCount = 0,
  onGoogleSignIn,
  onReadFromSheets,
  onOpenWriteSheets,
  onOpenSheetsConfig
}) => {
  const adesaoPct =
    totalAtivosCount > 0 ? Math.min(100, Math.round((enviaramCount / totalAtivosCount) * 100)) : 0;

  return (
    <div className="no-print">
      <header className="dept-header">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="crest font-serif-inst font-bold" aria-hidden="true">
              SSN
            </div>
            <div className="min-w-0">
              <h1 className="text-[20px] sm:text-[22px] font-semibold m-0 leading-tight">
                Mapa de Produção &amp; Planejamento SSN/ESS
              </h1>
              <p className="text-[12.5px] text-[#DCEFE2] m-0 mt-0.5 truncate">
                Departamento de Serviço Social · UFF · Período {semestreAtivo}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenCommandPalette}
              title="Busca rápida e navegação (Ctrl+K)"
              aria-label="Abrir busca rápida e navegação"
              className="btn btn-ghost"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Busca rápida</span>
              <kbd className="hidden lg:inline-block px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono">
                Ctrl+K
              </kbd>
            </button>

            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Desfazer última alteração (Ctrl+Z)"
              aria-label="Desfazer última alteração"
              className="btn btn-ghost"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Desfazer</span>
            </button>

            <button
              type="button"
              onClick={onOpenManual}
              className="btn btn-ghost"
              title="Abrir Manual de Procedimentos do Departamento"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Manual</span>
            </button>

            <button
              type="button"
              onClick={onOpenPrint}
              className="btn btn-gold"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir / PDF</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
              title={theme === 'dark' ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
              className="btn btn-ghost px-2.5"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <div className="subbar">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="meta-control">
              <label htmlFor="hdr-sem-select" className="font-medium">
                Período ativo:
              </label>
              <select
                id="hdr-sem-select"
                value={semestreAtivo}
                onChange={e => onChangeSemestre(e.target.value)}
                className="bg-transparent font-semibold focus:outline-none cursor-pointer pr-1 tabular-nums"
                style={{ color: 'var(--ink-0)' }}
              >
                {semestresDisponiveis.map(s => (
                  <option
                    key={s}
                    value={s}
                    style={{ backgroundColor: 'var(--paper-1)', color: 'var(--ink-0)' }}
                  >
                    {s}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={onAddSemestre}
                title="Criar novo semestre de planejamento (ex.: 2027.2)"
                aria-label="Criar novo semestre"
                className="p-0.5 rounded hover:opacity-75 transition-opacity duration-150 cursor-pointer"
                style={{ color: 'var(--brand-text)' }}
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="meta-control hidden sm:inline-flex">
              <label htmlFor="hdr-cmp-select" className="font-medium">
                Base comparativa:
              </label>
              <select
                id="hdr-cmp-select"
                value={semestreComparacao}
                onChange={e => onChangeComparacao(e.target.value)}
                className="bg-transparent font-semibold focus:outline-none cursor-pointer pr-1 tabular-nums"
                style={{ color: 'var(--ink-0)' }}
              >
                {semestresDisponiveis
                  .filter(s => s !== semestreAtivo)
                  .map(s => (
                    <option
                      key={s}
                      value={s}
                      style={{ backgroundColor: 'var(--paper-1)', color: 'var(--ink-0)' }}
                    >
                      {s}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 ml-auto">
            <div className="flex items-center gap-2.5 text-[12px]" style={{ color: 'var(--ink-2)' }}>
              <span className="tabular-nums">
                Adesão Mapa: <strong style={{ color: 'var(--ink-0)' }}>{enviaramCount}/{totalAtivosCount}</strong>
              </span>
              <div
                className="prog-track w-28 sm:w-36"
                role="progressbar"
                aria-valuenow={adesaoPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Adesão ao Mapa em ${semestreAtivo}: ${adesaoPct}%`}
              >
                <div className="prog-fill" style={{ width: `${adesaoPct}%` }} />
              </div>
              <span className="font-semibold tabular-nums" style={{ color: 'var(--brand-text)' }}>
                {adesaoPct}%
              </span>
            </div>

            <button
              type="button"
              onClick={onOpenAlerts}
              className="btn btn-sm"
              aria-label={`Ver ${alertCount} pendências e alertas cruzados`}
            >
              <Bell className="w-3.5 h-3.5" style={{ color: alertCount > 0 ? 'var(--gold-2)' : 'var(--brand)' }} />
              <span>Alertas</span>
              <strong
                className="tabular-nums"
                style={{ color: alertCount > 0 ? 'var(--danger)' : 'var(--brand-text)' }}
              >
                {alertCount}
              </strong>
            </button>

            {googleConnected ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={onReadFromSheets}
                  disabled={sheetsBusy}
                  title={googleUserEmail ? `Conectado: ${googleUserEmail}. Clique para atualizar das Planilhas Google.` : 'Atualizar dados das Planilhas Google'}
                  className="btn btn-sm"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${sheetsBusy ? 'opacity-50' : ''}`} />
                  <span className="hidden md:inline">{sheetsBusy ? 'Atualizando...' : 'Atualizar Sheets'}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenWriteSheets}
                  disabled={sheetsBusy}
                  className={`btn btn-sm ${dirtySheetsCount > 0 ? 'btn-gold' : ''}`}
                  title="Revisar e confirmar gravação das alterações nas Planilhas Google"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Gravar Sheets{dirtySheetsCount > 0 ? ` (${dirtySheetsCount})` : ''}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenSheetsConfig}
                  className="btn btn-sm"
                  aria-label="Configurar planilhas Google integradas"
                  title="Configurar IDs das 5 Planilhas Google"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" style={{ color: 'var(--brand-text)' }} />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <GoogleSignInButton
                  compact
                  onClick={onGoogleSignIn}
                  disabled={sheetsBusy}
                  label="Conectar Google Sheets"
                />
                <button
                  type="button"
                  onClick={onOpenSheetsConfig}
                  className="btn btn-sm"
                  aria-label="Configurar planilhas Google integradas"
                  title="Configurar Planilhas Google"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" style={{ color: 'var(--brand-text)' }} />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};


