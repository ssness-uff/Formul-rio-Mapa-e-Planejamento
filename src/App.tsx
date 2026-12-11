import React, { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { FilterX, Menu, Search, X } from 'lucide-react';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { ConfirmDialog, ToastContainer, type ToastAction, type ToastItem } from './components/Dialogs';
import { ExternalFormFeederView } from './components/ExternalFormFeederView';
import { HeaderBar } from './components/HeaderBar';
import { HistoricoPlanejamentoView } from './components/HistoricoPlanejamentoView';
import { HistoricoView } from './components/HistoricoView';
import { ManualModal } from './components/ManualModal';
import { MapaProducaoView, type MapaSubTab } from './components/MapaProducaoView';
import { PlanejamentoView, type PlanejamentoSubTab } from './components/PlanejamentoView';
import { PrintPreviewDialog } from './components/PrintPreviewDialog';
import { SecurityAndCodeView } from './components/SecurityAndCodeView';
import { SidebarNav, type PrimarySection } from './components/SidebarNav';
import { UnifiedWorkflowView } from './components/UnifiedWorkflowView';
import { buildCommandItems, type CommandItem } from './domain/commandSearch';
import {
  agregarLacunasSemestreAnterior,
  applyFeederSubmission,
  buildDossiesAnuaisAno,
  captureHistoricoSnapshot,
  clonarBaseSemestre,
  computeActiveAfastamentos,
  computeCrossProjectAlerts,
  computeGradeConflicts,
  computeWorkflowProgress,
  construirGradeDoFormulario,
  criarSemestrePeloFormulario,
  reorderFilaOptativas,
  validateFormSubmission
} from './domain/integration';
import { chaveNormalizada, normSemestre, toCodCompleto } from './domain/normalization';
import { createInitialPlatformState } from './domain/seedData';
import type { User } from 'firebase/auth';
import { GoogleSheetsSyncModal } from './components/GoogleSheetsSyncModal';
import {
  clearCachedAccessToken,
  getCachedAccessToken,
  googleSignIn,
  googleSignOut,
  initGoogleAuth
} from './services/googleAuth';
import {
  appendFeederSubmissionToMapaSheet,
  createBaseIntegradaSpreadsheet,
  executeConfirmedSheetsWrite,
  loadAllFromGoogleSheets,
  loadSavedSheetIds,
  saveSheetIds,
  SheetsAuthError,
  type SheetIdsConfig,
  type SheetsSyncReport,
  type SheetWriteTargetId
} from './services/googleSheetsSync';
import type {
  AfastamentoRow,
  AlocacaoGrade,
  AuditEntry,
  CriterioFilaItem,
  DisciplinaCatalogo,
  DocenteUnificado,
  EmentaRegistro,
  FormFeederPayload,
  PrintRequest,
  ProjecaoDisciplinaCurso,
  SalaCadastro,
  UnifiedPlatformState
} from './domain/types';

function appendAudit(
  auditoria: AuditEntry[],
  entry: Omit<AuditEntry, 'id' | 'timestamp' | 'usuario'>,
  prefix = 'aud'
): AuditEntry[] {
  return [
    {
      id: `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toLocaleTimeString('pt-BR'),
      usuario: 'coordenacao.ssn@id.uff.br',
      ...entry
    },
    ...auditoria
  ].slice(0, 100);
}

export default function App() {
  const [store, setStore] = useState<{
    present: UnifiedPlatformState;
    past: UnifiedPlatformState[];
  }>(() => ({
    present: createInitialPlatformState(),
    past: []
  }));
  const state = store.present;
  const canUndo = store.past.length > 0;

  const [activeSection, setActiveSection] = useState<PrimarySection>('fluxo');
  const [mapaSubTab, setMapaSubTab] = useState<MapaSubTab>('dados');
  const [planSubTab, setPlanSubTab] = useState<PlanejamentoSubTab>('grade');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  const [filterDocente, setFilterDocente] = useState<string>('');
  const [filterTurno, setFilterTurno] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [, startTransition] = useTransition();

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [showNewSemDialog, setShowNewSemDialog] = useState(false);
  const [printRequest, setPrintRequest] = useState<PrintRequest | null>(null);
  const [showManualModal, setShowManualModal] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [quickAddNonce, setQuickAddNonce] = useState(0);

  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [hasGoogleToken, setHasGoogleToken] = useState(false);
  const [sheetsBusy, setSheetsBusy] = useState(false);
  const [sheetIds, setSheetIds] = useState<SheetIdsConfig>(() => loadSavedSheetIds());
  const [dirtyTargets, setDirtyTargets] = useState<SheetWriteTargetId[]>([]);
  const [lastSyncReport, setLastSyncReport] = useState<SheetsSyncReport | null>(null);
  const [sheetsModalView, setSheetsModalView] = useState<
    null | 'sync' | 'confirm_write' | 'confirm_create_base'
  >(null);
  const [pendingFeederForSheet, setPendingFeederForSheet] = useState<FormFeederPayload | null>(null);

  const markDirty = useCallback((...targets: SheetWriteTargetId[]) => {
    setDirtyTargets(prev => {
      const next = new Set(prev);
      targets.forEach(t => next.add(t));
      return Array.from(next);
    });
  }, []);

  const pushToast = useCallback(
    (message: string, kind: 'ok' | 'err' | 'info' = 'info', action?: ToastAction) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts(prev => [...prev.slice(-3), { id, message, kind, action }]);
    },
    []
  );

  const undoRef = useRef<() => void>(() => {});

  useEffect(() => {
    return initGoogleAuth(
      user => {
        setGoogleUser(user);
        setHasGoogleToken(true);
      },
      user => {
        setGoogleUser(user);
        setHasGoogleToken(Boolean(getCachedAccessToken()));
      }
    );
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    document.body.classList.toggle('printing-active', Boolean(printRequest) || showManualModal);
    return () => {
      document.body.classList.remove('printing-active');
    };
  }, [printRequest, showManualModal]);

  const commitState = useCallback(
    (
      updater: (prev: UnifiedPlatformState) => UnifiedPlatformState,
      toastMsg?: string,
      dirty?: SheetWriteTargetId[]
    ) => {
      setStore(curr => ({
        present: updater(curr.present),
        past: [curr.present, ...curr.past].slice(0, 15)
      }));
      if (dirty && dirty.length > 0) {
        markDirty(...dirty);
      }
      if (toastMsg) {
        pushToast(toastMsg, 'ok', {
          label: 'Desfazer',
          onClick: () => undoRef.current()
        });
      }
    },
    [pushToast, markDirty]
  );

  const handleReadFromSheets = useCallback(
    async (tokenOverride?: string, idsOverride?: SheetIdsConfig) => {
      const token = tokenOverride || getCachedAccessToken();
      if (!token) {
        setHasGoogleToken(false);
        setSheetsModalView('sync');
        pushToast('Conecte sua conta Google para ler as planilhas.', 'info');
        return;
      }
      setSheetsBusy(true);
      try {
        const activeIds = idsOverride || sheetIds;
        const { nextState, report } = await loadAllFromGoogleSheets(
          token,
          activeIds,
          store.present
        );
        setStore(curr => ({
          present: nextState,
          past: [curr.present, ...curr.past].slice(0, 15)
        }));
        setLastSyncReport(report);
        setDirtyTargets([]);
        const okCount = report.items.filter(i => i.ok).length;
        pushToast(
          `Sincronização concluída (${okCount}/${report.items.length} fontes Google Sheets).`,
          okCount === report.items.length ? 'ok' : 'info'
        );
      } catch (err: any) {
        if (err instanceof SheetsAuthError) {
          clearCachedAccessToken();
          setHasGoogleToken(false);
          setSheetsModalView('sync');
          pushToast(err.message, 'err');
        } else {
          pushToast(err?.message || 'Erro ao ler Planilhas Google.', 'err');
        }
      } finally {
        setSheetsBusy(false);
      }
    },
    [sheetIds, store.present, pushToast]
  );

  const handleGoogleSignIn = useCallback(async () => {
    setSheetsBusy(true);
    try {
      const { user, accessToken } = await googleSignIn();
      setGoogleUser(user);
      setHasGoogleToken(true);
      pushToast(`Conectado como ${user.email || user.displayName}. Carregando planilhas...`, 'ok');
      await handleReadFromSheets(accessToken);
    } catch (err: any) {
      pushToast(err?.message || 'Autenticação Google cancelada ou não concluída.', 'err');
      setSheetsBusy(false);
    }
  }, [handleReadFromSheets, pushToast]);

  const handleGoogleSignOut = useCallback(async () => {
    await googleSignOut();
    setGoogleUser(null);
    setHasGoogleToken(false);
    pushToast('Sessão Google desconectada.', 'info');
  }, [pushToast]);

  const handleSaveSheetIds = useCallback(
    (cfg: SheetIdsConfig) => {
      const saved = saveSheetIds(cfg);
      setSheetIds(saved);
      setStore(curr => ({
        ...curr,
        present: {
          ...curr.present,
          driveLinks: curr.present.driveLinks.map(l => {
            if (l.id === 'drv-mapa') return { ...l, url: `https://docs.google.com/spreadsheets/d/${saved.mapaId}/edit` };
            if (l.id === 'drv-fila') return { ...l, url: `https://docs.google.com/spreadsheets/d/${saved.filaId}/edit` };
            if (l.id === 'drv-afast') return { ...l, url: `https://docs.google.com/spreadsheets/d/${saved.afastId}/edit` };
            if (l.id === 'drv-cad') return { ...l, url: `https://docs.google.com/spreadsheets/d/${saved.cadId}/edit` };
            return l;
          })
        }
      }));
      pushToast('IDs das planilhas salvos.', 'ok');
    },
    [pushToast]
  );

  const handleConfirmWriteSheets = useCallback(
    async (targets: SheetWriteTargetId[]) => {
      const token = getCachedAccessToken();
      if (!token) {
        clearCachedAccessToken();
        setHasGoogleToken(false);
        setSheetsModalView('sync');
        pushToast('Sessão expirada. Entre novamente com o Google para gravar.', 'err');
        return;
      }
      setSheetsBusy(true);
      try {
        const report = await executeConfirmedSheetsWrite(targets, sheetIds, store.present, token);
        setLastSyncReport(report);
        const succeededIds = targets.filter((_, idx) => report.items[idx]?.ok);
        setDirtyTargets(prev => prev.filter(id => !succeededIds.includes(id)));
        setStore(curr => ({
          ...curr,
          present: {
            ...curr.present,
            auditoria: appendAudit(curr.present.auditoria, {
              aba: 'Google Sheets (Gravação)',
              campo: `${succeededIds.length} bloco(s)`,
              antigo: 'Edição local',
              novo: report.items.map(i => `${i.modulo}: ${i.ok ? 'OK' : 'Falha'}`).join(' | '),
              operacao: 'sync_bridge'
            })
          }
        }));
        const okCount = report.items.filter(i => i.ok).length;
        pushToast(
          `Gravação no Google Sheets concluída (${okCount}/${report.items.length} bloco(s)).`,
          okCount === report.items.length ? 'ok' : 'err'
        );
        if (okCount === report.items.length) {
          setSheetsModalView('sync');
        }
      } catch (err: any) {
        if (err instanceof SheetsAuthError) {
          clearCachedAccessToken();
          setHasGoogleToken(false);
          setSheetsModalView('sync');
        }
        pushToast(err?.message || 'Erro ao gravar no Google Sheets.', 'err');
      } finally {
        setSheetsBusy(false);
      }
    },
    [sheetIds, store.present, pushToast]
  );

  const handleConfirmCreateBase = useCallback(async () => {
    const token = getCachedAccessToken();
    if (!token) {
      setHasGoogleToken(false);
      setSheetsModalView('sync');
      pushToast('Entre com o Google antes de criar a Planilha Base.', 'err');
      return;
    }
    setSheetsBusy(true);
    try {
      const newId = await createBaseIntegradaSpreadsheet(token, store.present);
      const nextIds = saveSheetIds({ ...sheetIds, baseId: newId });
      setSheetIds(nextIds);
      setDirtyTargets(prev => prev.filter(t => t !== 'grade_base' && t !== 'cadastros_base'));
      setSheetsModalView('sync');
      pushToast(`Planilha Base criada e sincronizada! ID: ${newId}`, 'ok');
    } catch (err: any) {
      if (err instanceof SheetsAuthError) {
        clearCachedAccessToken();
        setHasGoogleToken(false);
      }
      pushToast(err?.message || 'Erro ao criar Planilha Base.', 'err');
    } finally {
      setSheetsBusy(false);
    }
  }, [sheetIds, store.present, pushToast]);

  const handleUndo = useCallback(() => {
    if (!canUndo) return;
    setStore(curr => {
      if (curr.past.length === 0) return curr;
      const [latest, ...rest] = curr.past;
      return { present: latest, past: rest };
    });
    pushToast('Última alteração desfeita.', 'info');
  }, [canUndo, pushToast]);

  useEffect(() => {
    undoRef.current = handleUndo;
  }, [handleUndo]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette(v => !v);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (canUndo) {
          e.preventDefault();
          handleUndo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canUndo, handleUndo]);

  const sem = state.semestreAtivo;
  const gradeAtiva = state.gradesPorSemestre[sem] || [];
  const mapaAtivo = state.mapaPorSemestre[sem];

  const alertas = useMemo(() => computeCrossProjectAlerts(state, sem), [state, sem]);
  const alertasPendentes = useMemo(
    () => alertas.filter(a => !a.validado && a.severidade !== 'info').length,
    [alertas]
  );
  const conflitos = useMemo(
    () => computeGradeConflicts(gradeAtiva, state.docentes),
    [gradeAtiva, state.docentes]
  );
  const stages = useMemo(() => computeWorkflowProgress(state, sem), [state, sem]);
  const licencasPrevistasCount = useMemo(
    () =>
      computeActiveAfastamentos(state.afastamentos, mapaAtivo, sem, state.docentes).filter(
        a => a.origem === 'Previsto no Mapa'
      ).length,
    [state.afastamentos, mapaAtivo, sem, state.docentes]
  );

  const { enviaramCount, totalAtivosCount, pendentesEntregaCount } = useMemo(() => {
    const ativos = state.docentes.filter(d => d.ativo);
    const respSet = new Set((mapaAtivo?.identificacao || []).map(i => chaveNormalizada(i.docente)));
    const valSet = new Set((mapaAtivo?.validacoes || []).map(v => chaveNormalizada(v.nome)));
    const pendentes = ativos.filter(
      d => !respSet.has(chaveNormalizada(d.nome)) && !valSet.has(chaveNormalizada(d.nome))
    ).length;
    return {
      enviaramCount: respSet.size,
      totalAtivosCount: ativos.length,
      pendentesEntregaCount: pendentes
    };
  }, [state.docentes, mapaAtivo]);

  const handleNavigate = useCallback((sec: PrimarySection, sub?: string) => {
    if (sec === 'mapa' && sub) setMapaSubTab(sub as MapaSubTab);
    if (sec === 'planejamento' && sub) setPlanSubTab(sub as PlanejamentoSubTab);
    setActiveSection(sec);
  }, []);

  const handleFeedSubmission = useCallback(
    (payload: FormFeederPayload) => {
      const validation = validateFormSubmission(payload, state.docentes);
      if (!validation.ok) {
        if (validation.errors.length > 0) {
          pushToast(validation.errors[0], 'err');
        }
        return { ok: false, errors: validation.errors };
      }

      commitState(
        prev => applyFeederSubmission(prev, payload).state,
        `Resposta para ${validation.semestreNormalizado} integrada à Base Unificada.`,
        ['fila']
      );
      if (getCachedAccessToken()) {
        setPendingFeederForSheet(payload);
      }
      return { ok: true, errors: [] };
    },
    [state.docentes, commitState, pushToast]
  );

  const handleConfirmAppendFeederToSheet = useCallback(async () => {
    const payload = pendingFeederForSheet;
    setPendingFeederForSheet(null);
    if (!payload) return;
    const token = getCachedAccessToken();
    if (!token) {
      setHasGoogleToken(false);
      pushToast('Sessão Google expirada. Conecte novamente para gravar na planilha.', 'err');
      return;
    }
    setSheetsBusy(true);
    try {
      await appendFeederSubmissionToMapaSheet(sheetIds.mapaId, payload, token);
      pushToast('Resposta gravada nas abas oficiais do Mapa no Google Sheets.', 'ok');
    } catch (err: any) {
      if (err instanceof SheetsAuthError) {
        clearCachedAccessToken();
        setHasGoogleToken(false);
      }
      pushToast(err?.message || 'Erro ao gravar envio no Google Sheets.', 'err');
    } finally {
      setSheetsBusy(false);
    }
  }, [pendingFeederForSheet, sheetIds.mapaId, pushToast]);

  const handleValidateAlert = useCallback(
    (chave: string) => {
      commitState(
        prev => ({
          ...prev,
          alertasResolvidos: { ...prev.alertasResolvidos, [chave]: 'validado' },
          auditoria: appendAudit(prev.auditoria, {
            aba: `Alertas ${prev.semestreAtivo}`,
            campo: chave,
            antigo: 'Pendente',
            novo: 'Validado pela coordenação',
            operacao: 'validate_alert'
          })
        }),
        'Alerta validado.',
        ['mapa_alertas']
      );
    },
    [commitState]
  );

  const handleIgnoreAlert = useCallback(
    (chave: string) => {
      commitState(
        prev => ({
          ...prev,
          alertasResolvidos: { ...prev.alertasResolvidos, [chave]: 'excluido' },
          auditoria: appendAudit(
            prev.auditoria,
            {
              aba: `Alertas ${prev.semestreAtivo}`,
              campo: chave,
              antigo: 'Pendente',
              novo: 'Arquivado pela coordenação',
              operacao: 'validate_alert'
            },
            'aud-ign'
          )
        }),
        undefined,
        ['mapa_alertas']
      );
      pushToast('Alerta arquivado.', 'info');
    },
    [commitState, pushToast]
  );

  const handleConfirmDocente = useCallback(
    (docId: string) => {
      commitState(
        prev => {
          const target = prev.docentes.find(d => d.id === docId);
          return {
            ...prev,
            docentes: prev.docentes.map(d => (d.id === docId ? { ...d, confirmado: true } : d)),
            auditoria: appendAudit(
              prev.auditoria,
              {
                aba: 'Cadastros Unificados',
                campo: target?.apelido || docId,
                antigo: 'Aguardando confirmação',
                novo: 'Docente confirmado',
                operacao: 'update'
              },
              'aud-conf'
            )
          };
        },
        'Docente confirmado no cadastro unificado.',
        ['mapa_docentes', 'cadastros_base']
      );
    },
    [commitState]
  );

  const handleSaveAlocacao = useCallback(
    (item: AlocacaoGrade) => {
      commitState(
        prev => {
          const cur = prev.gradesPorSemestre[prev.semestreAtivo] || [];
          const exists = cur.some(x => x.id === item.id);
          const updated = exists ? cur.map(x => (x.id === item.id ? item : x)) : [...cur, item];
          return {
            ...prev,
            gradesPorSemestre: {
              ...prev.gradesPorSemestre,
              [prev.semestreAtivo]: updated
            },
            auditoria: appendAudit(prev.auditoria, {
              aba: `Grade ${prev.semestreAtivo}`,
              campo: `${item.cod} ${item.turma}`,
              antigo: exists ? 'Edição' : 'Nova alocação',
              novo: `${item.prof || 'A definir'} · Sala ${item.sala} (${item.hor})`,
              operacao: exists ? 'update' : 'insert'
            })
          };
        },
        `Alocação ${item.cod} ${item.turma} salva na Grade ${sem}.`,
        ['grade_base']
      );
    },
    [commitState, sem]
  );

  const handleDeleteAlocacao = useCallback(
    (id: number) => {
      commitState(
        prev => {
          const cur = prev.gradesPorSemestre[prev.semestreAtivo] || [];
          const removed = cur.find(x => x.id === id);
          return {
            ...prev,
            gradesPorSemestre: {
              ...prev.gradesPorSemestre,
              [prev.semestreAtivo]: cur.filter(x => x.id !== id)
            },
            auditoria: appendAudit(
              prev.auditoria,
              {
                aba: `Grade ${prev.semestreAtivo}`,
                campo: removed ? `${removed.cod} ${removed.turma}` : `Alocação #${id}`,
                antigo: removed ? `${removed.prof || 'A definir'} · Sala ${removed.sala}` : 'Alocada',
                novo: 'Removida da Grade',
                operacao: 'delete'
              },
              'aud-del'
            )
          };
        },
        undefined,
        ['grade_base']
      );
      pushToast('Alocação removida da Grade.', 'info');
    },
    [commitState, pushToast]
  );

  const handleToggleStatusGrade = useCallback(() => {
    commitState(
      prev => {
        const cur = prev.statusGrades[prev.semestreAtivo] || 'rascunho';
        const next = cur === 'confirmado' ? 'rascunho' : 'confirmado';
        return {
          ...prev,
          statusGrades: { ...prev.statusGrades, [prev.semestreAtivo]: next },
          auditoria: appendAudit(
            prev.auditoria,
            {
              aba: `Grade ${prev.semestreAtivo}`,
              campo: 'Status de publicação',
              antigo: cur,
              novo: next,
              operacao: 'update'
            },
            'aud-st'
          )
        };
      },
      'Status de publicação do quadro atualizado.',
      ['grade_base']
    );
  }, [commitState]);

  const handleToggleDocenteProp = useCallback(
    (docId: string, field: 'ativo' | 'confirmado') => {
      commitState(
        prev => {
          const target = prev.docentes.find(d => d.id === docId);
          const nextVal = target ? !target[field] : true;
          return {
            ...prev,
            docentes: prev.docentes.map(d => (d.id === docId ? { ...d, [field]: nextVal } : d)),
            auditoria: appendAudit(
              prev.auditoria,
              {
                aba: 'Cadastros Unificados · Docentes',
                campo: `${target?.apelido || docId} (${field})`,
                antigo: String(!nextVal),
                novo: String(nextVal),
                operacao: 'update'
              },
              'aud-docprop'
            )
          };
        },
        'Cadastro de docente atualizado no catálogo único.',
        ['mapa_docentes', 'cadastros_base']
      );
    },
    [commitState]
  );

  const handleUpdateDocente = useCallback(
    (docente: DocenteUnificado) => {
      commitState(
        prev => {
          const exists = prev.docentes.some(d => d.id === docente.id);
          const nextDocentes = exists
            ? prev.docentes.map(d => (d.id === docente.id ? docente : d))
            : [...prev.docentes, docente];
          return {
            ...prev,
            docentes: nextDocentes,
            auditoria: appendAudit(
              prev.auditoria,
              {
                aba: 'Cadastros Unificados · Docentes',
                campo: docente.apelido || docente.nome,
                antigo: exists ? 'Cadastro docente' : 'Novo docente',
                novo: `${docente.nome} (${docente.tipo}${docente.nivel ? ` · ${docente.nivel}` : ''})`,
                operacao: exists ? 'update' : 'insert'
              },
              'aud-doc'
            )
          };
        },
        `Docente ${docente.apelido || docente.nome} salvo no catálogo único.`,
        ['mapa_docentes', 'cadastros_base']
      );
    },
    [commitState]
  );

  const handleSaveDisciplinaCatalogo = useCallback(
    (disc: DisciplinaCatalogo) => {
      const normalizedCod = toCodCompleto(disc.codigo);
      const cleanDisc: DisciplinaCatalogo = {
        ...disc,
        codigo: normalizedCod,
        codCurto: normalizedCod.replace(/^SSN0*/i, '') || normalizedCod
      };
      commitState(
        prev => {
          const exists = prev.catalogoDisciplinas.some(
            c => toCodCompleto(c.codigo) === normalizedCod
          );
          const nextCatalogo = exists
            ? prev.catalogoDisciplinas.map(c =>
                toCodCompleto(c.codigo) === normalizedCod ? cleanDisc : c
              )
            : [...prev.catalogoDisciplinas, cleanDisc];
          return {
            ...prev,
            catalogoDisciplinas: nextCatalogo,
            auditoria: appendAudit(
              prev.auditoria,
              {
                aba: 'Cadastros Unificados · Disciplinas',
                campo: cleanDisc.codigo,
                antigo: exists ? 'Edição catálogo' : 'Nova disciplina',
                novo: `${cleanDisc.nome} (${cleanDisc.tipo}${cleanDisc.enfase ? ` · ${cleanDisc.enfase}` : ''})`,
                operacao: exists ? 'update' : 'insert'
              },
              'aud-disc'
            )
          };
        },
        `Disciplina ${cleanDisc.codigo} salva no catálogo oficial.`,
        ['mapa_catalogo', 'cadastros_base']
      );
    },
    [commitState]
  );

  const handleSaveSala = useCallback(
    (sala: SalaCadastro, originalNome?: string) => {
      const cleanNome = sala.nome.trim();
      if (!cleanNome) return;
      const cleanSala: SalaCadastro = {
        ...sala,
        nome: cleanNome,
        bloco: sala.bloco.trim() || 'Bloco E — ESS',
        capacidade: sala.capacidade ? Math.max(0, Number(sala.capacidade)) : undefined,
        infraestrutura: sala.infraestrutura?.trim() || undefined,
        semArCondicionado: Boolean(sala.semArCondicionado || sala.arCondicionado === false),
        arCondicionado: sala.arCondicionado ?? !sala.semArCondicionado,
        ventiladores: sala.ventiladores ?? true,
        datashow: sala.datashow || 'N',
        caixaSom: sala.caixaSom ?? false,
        contingencialPos: Boolean(sala.contingencialPos)
      };
      commitState(
        prev => {
          const matchKey = chaveNormalizada(originalNome || cleanNome);
          const exists = prev.salas.some(s => chaveNormalizada(s.nome) === matchKey);
          const nextSalas = exists
            ? prev.salas.map(s => (chaveNormalizada(s.nome) === matchKey ? cleanSala : s))
            : [...prev.salas, cleanSala];
          return {
            ...prev,
            salas: nextSalas,
            auditoria: appendAudit(
              prev.auditoria,
              {
                aba: 'Cadastros Unificados · Salas',
                campo: cleanSala.nome,
                antigo: exists ? 'Edição sala' : 'Nova sala',
                novo: `${cleanSala.capacidade ? `${cleanSala.capacidade} lug.` : 'Cap. N/D'}${cleanSala.semArCondicionado ? ' · Sem AC' : ''}${cleanSala.infraestrutura ? ` · ${cleanSala.infraestrutura}` : ''}`,
                operacao: exists ? 'update' : 'insert'
              },
              'aud-sala'
            )
          };
        },
        `Sala ${cleanSala.nome} salva com especificações de capacidade.`,
        ['cadastros_base']
      );
    },
    [commitState]
  );

  const handleAddAfastamento = useCallback(
    (row: AfastamentoRow) => {
      commitState(
        prev => ({
          ...prev,
          afastamentos: [row, ...prev.afastamentos],
          auditoria: appendAudit(
            prev.auditoria,
            {
              aba: 'Afastamentos & Licenças',
              campo: row.professor,
              antigo: 'Novo registro',
              novo: `${row.modalidade} (${row.inicio || '—'} a ${row.fim || '—'})`,
              operacao: 'insert'
            },
            'aud-af'
          )
        }),
        `Afastamento registrado para ${row.professor}.`,
        ['afastamentos']
      );
    },
    [commitState]
  );

  const handleUpdateAfastamento = useCallback(
    (row: AfastamentoRow) => {
      commitState(
        prev => ({
          ...prev,
          afastamentos: prev.afastamentos.map(a => (a.id === row.id ? row : a)),
          auditoria: appendAudit(
            prev.auditoria,
            {
              aba: 'Afastamentos & Licenças',
              campo: row.professor,
              antigo: 'Edição licença',
              novo: `${row.modalidade} (${row.inicio || '—'} a ${row.fim || '—'})`,
              operacao: 'update'
            },
            'aud-afupd'
          )
        }),
        `Afastamento de ${row.professor} atualizado.`,
        ['afastamentos']
      );
    },
    [commitState]
  );

  const handleReorderFila = useCallback(
    (id: string, action: 'up' | 'down' | 'remove') => {
      commitState(
        prev => {
          const alvo = prev.filaOptativas.find(f => f.id === id);
          const nextFila = reorderFilaOptativas(prev.filaOptativas, id, action);
          const actionLabel =
            action === 'up'
              ? 'Movido para cima'
              : action === 'down'
              ? 'Movido para baixo'
              : 'Removido da fila';
          return {
            ...prev,
            filaOptativas: nextFila,
            auditoria: appendAudit(
              prev.auditoria,
              {
                aba: 'Fila de Optativas',
                campo: alvo?.docente || id,
                antigo: alvo ? `Posição #${alvo.posicao}` : 'Fila',
                novo: actionLabel,
                operacao: 'reorder_fila'
              },
              'aud-fila'
            )
          };
        },
        action === 'remove'
          ? 'Docente removido da Fila de Optativas.'
          : 'Ordem da Fila de Optativas atualizada.',
        ['fila']
      );
    },
    [commitState]
  );

  const handleCloneBase = useCallback(
    (origem: string, destino: string) => {
      commitState(
        prev => clonarBaseSemestre(prev, origem, destino),
        `Grade de ${origem} clonada para ${destino} em modo rascunho.`,
        ['grade_base']
      );
    },
    [commitState]
  );

  const handleConstruirPeloFormulario = useCallback(() => {
    commitState(
      prev => construirGradeDoFormulario(prev, prev.semestreAtivo),
      `Grade de ${sem} construída prioritariamente com as respostas do Formulário Externo.`,
      ['grade_base']
    );
  }, [commitState, sem]);

  const handleAgregarLacunas = useCallback(
    (
      origem: string,
      modo: 'obrigatorias_sem_cobertura' | 'eventos_ev' | 'codigos_especificos',
      codigosSelecionados?: string[]
    ) => {
      commitState(
        prev =>
          agregarLacunasSemestreAnterior(prev, origem, prev.semestreAtivo, {
            modo,
            codigosSelecionados
          }),
        `Lacunas selecionadas de ${origem} agregadas em ${sem} sem sobrescrever o Formulário.`,
        ['grade_base']
      );
    },
    [commitState, sem]
  );

  const handleSaveCriteriosFila = useCallback(
    (criterios: CriterioFilaItem[]) => {
      commitState(
        prev => ({
          ...prev,
          criteriosFila: criterios,
          auditoria: appendAudit(
            prev.auditoria,
            {
              aba: 'Critérios Fila de Optativas',
              campo: `${criterios.filter(c => c.ativo).length} critério(s) ativo(s)`,
              antigo: `${prev.criteriosFila.length} regra(s)`,
              novo: `${criterios.length} regra(s) salvas`,
              operacao: 'update'
            },
            'aud-crit'
          )
        }),
        'Critérios da Fila de Optativas atualizados.'
      );
    },
    [commitState]
  );

  const handleChangeOptativasPlanejamento = useCallback(
    (qtd: number, targetSem?: string) => {
      const safeQtd = Math.max(1, Math.min(20, Math.round(qtd)));
      const alvoSem = targetSem || sem;
      const legacyCenario: 'padrao_7' | 'prograd_9' | 'ampliado_10' =
        safeQtd >= 10 ? 'ampliado_10' : safeQtd >= 8 ? 'prograd_9' : 'padrao_7';
      commitState(
        prev => ({
          ...prev,
          cenarioOptativas: alvoSem === sem ? legacyCenario : prev.cenarioOptativas,
          qtdOptativasPlanejamento: alvoSem === sem ? safeQtd : prev.qtdOptativasPlanejamento,
          optativasTurmasPorSemestre: {
            ...(prev.optativasTurmasPorSemestre || {}),
            [alvoSem]: safeQtd
          },
          auditoria: appendAudit(
            prev.auditoria,
            {
              aba: 'Fila de Optativas · Opção do planejamento',
              campo: `Oferta simulada (${alvoSem})`,
              antigo: 'Cálculo anterior',
              novo: `Opção do planejamento atualizada para ${alvoSem}`,
              operacao: 'update'
            },
            'aud-opt'
          )
        }),
        `Opção do planejamento aplicada para ${alvoSem} (cálculo oculto atualizado).`,
        ['cadastros_base']
      );
    },
    [commitState, sem]
  );

  const handleSaveProjecao = useCallback(
    (targetSem: string, item: ProjecaoDisciplinaCurso) => {
      commitState(
        prev => {
          const list = prev.projecaoCoordenacao[targetSem] || [];
          const exists = list.some(p => p.id === item.id);
          const nextList = exists
            ? list.map(p => (p.id === item.id ? item : p))
            : [...list, item];
          return {
            ...prev,
            projecaoCoordenacao: { ...prev.projecaoCoordenacao, [targetSem]: nextList },
            auditoria: appendAudit(
              prev.auditoria,
              {
                aba: 'Planejamento · Projeção Coordenação',
                campo: `${targetSem} · ${item.codigo}`,
                antigo: exists ? 'Edição projeção' : 'Nova projeção',
                novo: `${item.previsaoTotal} alunos (${item.turmasVespPrevistas}V/${item.turmasNotPrevistas}N)`,
                operacao: exists ? 'update' : 'insert'
              },
              'aud-proj'
            )
          };
        },
        `Projeção de ${item.codigo} atualizada para ${targetSem}.`,
        ['historico_acervo']
      );
    },
    [commitState]
  );

  const handleCaptureSnapshot = useCallback(
    (targetSem: string) => {
      commitState(
        prev => {
          const snap = captureHistoricoSnapshot(prev, targetSem);
          const filtered = prev.historicoSemestres.filter(h => h.semestre !== targetSem);
          return {
            ...prev,
            historicoSemestres: [snap, ...filtered],
            auditoria: appendAudit(
              prev.auditoria,
              {
                aba: 'Histórico de Planejamento · Snapshot',
                campo: targetSem,
                antigo: 'Snapshot anterior',
                novo: `${snap.totalAlocacoes} turmas · ${snap.totalRespondentes} resp.`,
                operacao: 'insert'
              },
              'aud-snap'
            )
          };
        },
        `Snapshot do semestre ${targetSem} registrado no Histórico de Planejamento.`,
        ['historico_acervo']
      );
    },
    [commitState]
  );

  const handleRebuildDossieAno = useCallback(
    (ano: string) => {
      commitState(
        prev => {
          const gerados = buildDossiesAnuaisAno(prev, ano);
          const outrosAnos = prev.dossiesAnuais.filter(d => d.ano !== ano);
          return {
            ...prev,
            dossiesAnuais: [...gerados, ...outrosAnos],
            auditoria: appendAudit(
              prev.auditoria,
              {
                aba: 'Histórico de Planejamento · Dossiê Anual',
                campo: `Ano ${ano}`,
                antigo: 'Consolidação anterior',
                novo: `${gerados.length} docente(s) consolidado(s)`,
                operacao: 'insert'
              },
              'aud-dos'
            )
          };
        },
        `Dossiê anual de ${ano} consolidado com ${state.docentes.length} cadastros avaliados.`,
        ['historico_acervo']
      );
    },
    [commitState, state.docentes.length]
  );

  const handleSaveEmenta = useCallback(
    (item: EmentaRegistro) => {
      commitState(
        prev => {
          const exists = prev.bancoEmentas.some(e => e.id === item.id);
          const next = exists
            ? prev.bancoEmentas.map(e => (e.id === item.id ? item : e))
            : [item, ...prev.bancoEmentas];
          return {
            ...prev,
            bancoEmentas: next,
            auditoria: appendAudit(
              prev.auditoria,
              {
                aba: 'Histórico · Acervo de Ementas',
                campo: item.codigo,
                antigo: exists ? 'Edição ementa' : 'Nova ementa',
                novo: `${item.disciplina} (${item.tipo} · ${item.semestreReferencia})`,
                operacao: exists ? 'update' : 'insert'
              },
              'aud-em'
            )
          };
        },
        `Ementa de ${item.codigo} salva no Acervo Institucional.`,
        ['historico_acervo']
      );
    },
    [commitState]
  );

  const handleCreateSemestre = (rawInput?: string) => {
    setShowNewSemDialog(false);
    const norm = normSemestre(rawInput);
    if (!norm || !/^\d{4}\.[12]$/.test(norm)) {
      pushToast('Formato inválido. Use AAAA.1 ou AAAA.2 (ex.: 2027.2).', 'err');
      return;
    }
    commitState(
      prev => criarSemestrePeloFormulario(prev, norm),
      `Semestre ${norm} criado a partir do Formulário Externo (use "Agregar Lacunas" se faltar alguma disciplina de ${sem}).`,
      ['grade_base']
    );
  };

  const clearAllFilters = useCallback(() => {
    setFilterDocente('');
    setFilterTurno('');
    setSearchQuery('');
  }, []);

  const hasActiveFilters = Boolean(filterDocente || filterTurno || searchQuery);

  const commandItems = useMemo(
    () =>
      buildCommandItems({
        docentes: state.docentes,
        catalogo: state.catalogoDisciplinas,
        semestre: sem,
        canUndo,
        hasActiveFilters,
        theme
      }),
    [state.docentes, state.catalogoDisciplinas, sem, canUndo, hasActiveFilters, theme]
  );

  const handleExecuteCommand = useCallback(
    (item: CommandItem) => {
      const p = item.payload;
      if (p.type === 'navigate') {
        handleNavigate(p.section as PrimarySection, p.subtab);
      } else if (p.type === 'filter_docente') {
        startTransition(() => setFilterDocente(p.docenteNome));
        if (activeSection !== 'mapa' && activeSection !== 'planejamento') {
          handleNavigate('planejamento', 'docentes');
        }
        pushToast(`Filtro aplicado: ${p.apelido}`, 'info');
      } else if (p.type === 'filter_disciplina') {
        startTransition(() => setSearchQuery(p.codigo));
        const keepsCourseSearch =
          activeSection === 'mapa' ||
          (activeSection === 'planejamento' &&
            (planSubTab === 'grade' ||
              planSubTab === 'lista' ||
              planSubTab === 'projecao' ||
              planSubTab === 'cadastros'));
        if (!keepsCourseSearch) {
          handleNavigate('planejamento', 'grade');
        }
        pushToast(`Busca filtrada por ${p.codigo}`, 'info');
      } else if (p.type === 'action') {
        if (p.actionId === 'new_alocacao') {
          handleNavigate('planejamento', 'grade');
          setQuickAddNonce(n => n + 1);
        } else if (p.actionId === 'undo') {
          handleUndo();
        } else if (p.actionId === 'print') {
          setPrintRequest({ mode: 'dossie_unificado', filterDocente, filterTurno, searchQuery });
        } else if (p.actionId === 'manual') {
          setShowManualModal(true);
        } else if (p.actionId === 'toggle_theme') {
          setTheme(t => (t === 'light' ? 'dark' : 'light'));
        } else if (p.actionId === 'clear_filters') {
          clearAllFilters();
          pushToast('Filtros removidos.', 'info');
        }
      }
    },
    [
      activeSection,
      clearAllFilters,
      filterDocente,
      filterTurno,
      handleNavigate,
      handleUndo,
      planSubTab,
      pushToast,
      searchQuery
    ]
  );

  const activeSectionLabelMap: Record<PrimarySection, string> = {
    fluxo: 'Painel Acadêmico',
    feeder: 'Formulário Externo',
    mapa: 'Mapa de Produção',
    planejamento: 'Planejamento & Grade',
    historico: 'Auditoria Operacional',
    historico_planejamento: 'Histórico & Dossiês',
    seguranca_codigos: 'Segurança & Scripts'
  };

  return (
    <div className="min-h-screen flex flex-col">
      <a href="#main-content" className="skip-link">
        Pular para o conteúdo principal
      </a>

      <HeaderBar
        semestreAtivo={sem}
        semestreComparacao={state.semestreComparacao}
        semestresDisponiveis={state.semestresDisponiveis}
        enviaramCount={enviaramCount}
        totalAtivosCount={totalAtivosCount}
        onChangeSemestre={s =>
          setStore(curr => ({
            ...curr,
            present: { ...curr.present, semestreAtivo: s }
          }))
        }
        onChangeComparacao={c =>
          setStore(curr => ({
            ...curr,
            present: { ...curr.present, semestreComparacao: c }
          }))
        }
        onAddSemestre={() => setShowNewSemDialog(true)}
        alertCount={alertasPendentes}
        onOpenAlerts={() => handleNavigate('mapa', 'alertas')}
        canUndo={canUndo}
        onUndo={handleUndo}
        onOpenPrint={() => setPrintRequest({ mode: 'dossie_unificado' })}
        onOpenManual={() => setShowManualModal(true)}
        onOpenCommandPalette={() => setShowCommandPalette(true)}
        theme={theme}
        onToggleTheme={() => setTheme(t => (t === 'light' ? 'dark' : 'light'))}
        googleConnected={hasGoogleToken}
        googleUserEmail={googleUser?.email}
        sheetsBusy={sheetsBusy}
        dirtySheetsCount={dirtyTargets.length}
        onGoogleSignIn={handleGoogleSignIn}
        onReadFromSheets={() => handleReadFromSheets()}
        onOpenWriteSheets={() => setSheetsModalView('confirm_write')}
        onOpenSheetsConfig={() => setSheetsModalView('sync')}
      />

      <div className="max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-[262px_minmax(0,1fr)] gap-[22px] items-start flex-1">
        <SidebarNav
          activeSection={activeSection}
          onSelectSection={sec => setActiveSection(sec)}
          mapaSubTab={mapaSubTab}
          onSelectMapaSubTab={sub => {
            setMapaSubTab(sub);
            setActiveSection('mapa');
          }}
          planSubTab={planSubTab}
          onSelectPlanSubTab={sub => {
            setPlanSubTab(sub);
            setActiveSection('planejamento');
          }}
          onQuickPrint={req =>
            setPrintRequest({
              filterDocente,
              filterTurno,
              searchQuery,
              ...req
            })
          }
          onOpenManual={() => setShowManualModal(true)}
          docentes={state.docentes}
          filterDocente={filterDocente}
          onChangeFilterDocente={val => startTransition(() => setFilterDocente(val))}
          filterTurno={filterTurno}
          onChangeFilterTurno={val => startTransition(() => setFilterTurno(val))}
          searchQuery={searchQuery}
          onChangeSearchQuery={val => startTransition(() => setSearchQuery(val))}
          onClearFilters={clearAllFilters}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
          badges={{
            alertasPendentes,
            conflitosGrade: conflitos.size,
            enviosMapa: mapaAtivo?.identificacao.length || 0,
            pendentesEntrega: pendentesEntregaCount,
            auditoriaCount: Math.min(100, state.auditoria.length)
          }}
        />

        <main id="main-content" className="min-w-0 w-full space-y-3">
          {/* Mobile quick navigation bar (<1024px) keeps main content above the fold */}
          <div
            className="no-print lg:hidden flex items-center justify-between gap-2 px-3 py-2 rounded-xl border"
            style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-1)' }}
          >
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-expanded={mobileNavOpen}
              className="btn btn-sm"
            >
              <Menu className="w-4 h-4" />
              <span>Menu &amp; Filtros</span>
            </button>
            <span className="text-xs font-semibold truncate" style={{ color: 'var(--brand-text)' }}>
              {activeSectionLabelMap[activeSection]}
            </span>
            <button
              type="button"
              onClick={() => setShowCommandPalette(true)}
              aria-label="Abrir busca rápida"
              className="btn btn-sm px-2"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Global active filter bar so filtered views are never ambiguous */}
          {hasActiveFilters && (
            <div
              className="no-print flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl border text-xs"
              style={{
                backgroundColor: 'var(--brand-soft)',
                borderColor: 'var(--brand)',
                color: 'var(--brand-text)'
              }}
              role="region"
              aria-label="Filtros ativos"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">Filtros ativos:</span>
                {filterDocente && (
                  <button
                    type="button"
                    onClick={() => setFilterDocente('')}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium cursor-pointer"
                    style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-2)', color: 'var(--ink-0)' }}
                  >
                    Docente: {filterDocente}
                    <X className="w-3 h-3" />
                  </button>
                )}
                {filterTurno && (
                  <button
                    type="button"
                    onClick={() => setFilterTurno('')}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium cursor-pointer"
                    style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-2)', color: 'var(--ink-0)' }}
                  >
                    Turno: {filterTurno}
                    <X className="w-3 h-3" />
                  </button>
                )}
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium cursor-pointer"
                    style={{ backgroundColor: 'var(--paper-1)', borderColor: 'var(--line-2)', color: 'var(--ink-0)' }}
                  >
                    Busca: &ldquo;{searchQuery}&rdquo;
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center gap-1 text-[11px] font-semibold underline cursor-pointer"
                style={{ color: 'var(--brand-text)' }}
              >
                <FilterX className="w-3.5 h-3.5" />
                Limpar todos
              </button>
            </div>
          )}

          <div key={activeSection} className="view-transition">
            {activeSection === 'fluxo' && (
              <UnifiedWorkflowView
                state={state}
                semestre={sem}
                stages={stages}
                alertas={alertas}
                conflitosCount={conflitos.size}
                demandaCount={mapaAtivo?.disciplinas.length || 0}
                licencasPrevistasCount={licencasPrevistasCount}
                onNavigate={handleNavigate}
                onValidateAlert={handleValidateAlert}
                onConstruirPeloFormulario={handleConstruirPeloFormulario}
                onQuickPrint={req => setPrintRequest(req)}
              />
            )}

            {activeSection === 'feeder' && (
              <ExternalFormFeederView
                semestreAlvo={sem}
                inactiveDocentes={state.docentes
                  .filter(d => !d.ativo || d.tipo === 'Substituto')
                  .map(d => d.nome)}
                filaOptativas={state.filaOptativas}
                criteriosFila={state.criteriosFila}
                onFeedSubmission={handleFeedSubmission}
                onNavigateToMapa={() => handleNavigate('mapa', 'dados')}
              />
            )}

            {activeSection === 'mapa' && (
              <MapaProducaoView
                state={state}
                semestre={sem}
                alertas={alertas}
                filterDocente={filterDocente}
                filterTurno={filterTurno}
                searchQuery={searchQuery}
                initialSubTab={mapaSubTab}
                onValidateAlert={handleValidateAlert}
                onIgnoreAlert={handleIgnoreAlert}
                onConfirmDocente={handleConfirmDocente}
                onUpdateState={(updater, msg) =>
                  commitState(updater, msg, [
                    'mapa_validacoes',
                    'mapa_alertas',
                    'mapa_catalogo',
                    'mapa_docentes'
                  ])
                }
                onQuickPrint={req => setPrintRequest(req)}
                onToast={pushToast}
              />
            )}

            {activeSection === 'planejamento' && (
              <PlanejamentoView
                state={state}
                semestre={sem}
                filterDocente={filterDocente}
                filterTurno={filterTurno}
                searchQuery={searchQuery}
                initialSubTab={planSubTab}
                quickAddNonce={quickAddNonce}
                onClearFilters={clearAllFilters}
                onSaveAlocacao={handleSaveAlocacao}
                onDeleteAlocacao={handleDeleteAlocacao}
                onToggleStatusGrade={handleToggleStatusGrade}
                onToggleDocenteProp={handleToggleDocenteProp}
                onUpdateDocente={handleUpdateDocente}
                onSaveDisciplinaCatalogo={handleSaveDisciplinaCatalogo}
                onSaveSala={handleSaveSala}
                onAddAfastamento={handleAddAfastamento}
                onUpdateAfastamento={handleUpdateAfastamento}
                onReorderFila={handleReorderFila}
                onCloneBase={handleCloneBase}
                onConstruirPeloFormulario={handleConstruirPeloFormulario}
                onAgregarLacunas={handleAgregarLacunas}
                onSaveCriteriosFila={handleSaveCriteriosFila}
                onChangeOptativasPlanejamento={handleChangeOptativasPlanejamento}
                onSaveProjecao={handleSaveProjecao}
                onQuickPrint={req => setPrintRequest(req)}
                onToast={pushToast}
              />
            )}

            {activeSection === 'historico' && (
              <HistoricoView
                auditoria={state.auditoria}
                semestre={sem}
                onQuickPrint={req => setPrintRequest(req)}
                onToast={pushToast}
              />
            )}

            {activeSection === 'historico_planejamento' && (
              <HistoricoPlanejamentoView
                state={state}
                semestre={sem}
                onCaptureSnapshot={handleCaptureSnapshot}
                onRebuildDossieAno={handleRebuildDossieAno}
                onSaveEmenta={handleSaveEmenta}
                onQuickPrint={req => setPrintRequest(req)}
              />
            )}

            {activeSection === 'seguranca_codigos' && (
              <SecurityAndCodeView
                state={state}
                semestre={sem}
                licencasPrevistasCount={licencasPrevistasCount}
                onOpenManual={() => setShowManualModal(true)}
                onToast={pushToast}
              />
            )}
          </div>
        </main>
      </div>

      <ConfirmDialog
        open={showNewSemDialog}
        title="Criar Novo Semestre (Construção pelo Formulário)"
        message={`Informe o novo período letivo (ex.: 2027.2). O sistema abrirá o semestre em rascunho pronto para receber respostas do Formulário Externo — sem clonar automaticamente toda a grade de ${sem}; lacunas específicas poderão ser agregadas depois sob demanda.`}
        inputPlaceholder="Ex.: 2027.2"
        requireInput
        confirmLabel="Criar Semestre pelo Formulário"
        onConfirm={handleCreateSemestre}
        onCancel={() => setShowNewSemDialog(false)}
      />

      <ConfirmDialog
        open={Boolean(pendingFeederForSheet)}
        title="Gravar resposta no Google Sheets?"
        message={
          pendingFeederForSheet
            ? `Deseja gravar também o envio de ${pendingFeederForSheet.identificacao.substNome || pendingFeederForSheet.identificacao.nome} (${pendingFeederForSheet.semestre}) diretamente nas abas da Planilha Mapa de Produção Docente no Google Sheets?`
            : ''
        }
        confirmLabel="Confirmar gravação no Mapa (Sheets)"
        onConfirm={handleConfirmAppendFeederToSheet}
        onCancel={() => setPendingFeederForSheet(null)}
      />

      <GoogleSheetsSyncModal
        open={Boolean(sheetsModalView)}
        initialView={sheetsModalView || 'sync'}
        user={googleUser}
        hasToken={hasGoogleToken}
        busy={sheetsBusy}
        sheetIds={sheetIds}
        dirtyTargets={dirtyTargets}
        lastReport={lastSyncReport}
        state={state}
        onClose={() => setSheetsModalView(null)}
        onSignIn={handleGoogleSignIn}
        onSignOut={handleGoogleSignOut}
        onSaveIds={handleSaveSheetIds}
        onLoadFromSheets={() => handleReadFromSheets()}
        onConfirmWriteSheets={handleConfirmWriteSheets}
        onConfirmCreateBase={handleConfirmCreateBase}
      />

      <PrintPreviewDialog
        open={Boolean(printRequest)}
        request={printRequest}
        state={state}
        semestre={sem}
        onClose={() => setPrintRequest(null)}
        onToast={pushToast}
      />

      <ManualModal
        open={showManualModal}
        state={state}
        onClose={() => setShowManualModal(false)}
        onToast={pushToast}
      />

      <CommandPaletteModal
        open={showCommandPalette}
        items={commandItems}
        onClose={() => setShowCommandPalette(false)}
        onExecute={handleExecuteCommand}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={id => setToasts(prev => prev.filter(t => t.id !== id))}
      />
    </div>
  );
}
