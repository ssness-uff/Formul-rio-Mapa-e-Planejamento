import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  BarChart3,
  BookOpen,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Code2,
  FileSpreadsheet,
  FileText,
  FilterX,
  Folder,
  FolderOpen,
  GitCompare,
  History,
  Layers,
  LayoutDashboard,
  ListChecks,
  ListOrdered,
  Printer,
  Search,
  ShieldAlert,
  Users,
  X
} from 'lucide-react';
import type { MapaSubTab } from './MapaProducaoView';
import type { PlanejamentoSubTab } from './PlanejamentoView';
import { sortRecords } from '../domain/normalization';
import type { DocenteUnificado, PrintRequest } from '../domain/types';

export type PrimarySection =
  | 'fluxo'
  | 'feeder'
  | 'mapa'
  | 'planejamento'
  | 'historico'
  | 'seguranca_codigos'
  | 'historico_planejamento';

interface SidebarNavProps {
  activeSection: PrimarySection;
  onSelectSection: (section: PrimarySection) => void;
  mapaSubTab: MapaSubTab;
  onSelectMapaSubTab: (sub: MapaSubTab) => void;
  planSubTab: PlanejamentoSubTab;
  onSelectPlanSubTab: (sub: PlanejamentoSubTab) => void;
  onQuickPrint: (req: PrintRequest) => void;
  onOpenManual: () => void;
  docentes: DocenteUnificado[];
  filterDocente: string;
  onChangeFilterDocente: (val: string) => void;
  filterTurno: string;
  onChangeFilterTurno: (val: string) => void;
  searchQuery: string;
  onChangeSearchQuery: (val: string) => void;
  onClearFilters: () => void;
  badges: {
    alertasPendentes: number;
    conflitosGrade: number;
    enviosMapa: number;
    pendentesEntrega: number;
    auditoriaCount?: number;
  };
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  activeSection,
  onSelectSection,
  mapaSubTab,
  onSelectMapaSubTab,
  planSubTab,
  onSelectPlanSubTab,
  onQuickPrint,
  onOpenManual,
  docentes,
  filterDocente,
  onChangeFilterDocente,
  filterTurno,
  onChangeFilterTurno,
  searchQuery,
  onChangeSearchQuery,
  onClearFilters,
  badges,
  mobileOpen = false,
  onCloseMobile
}) => {
  const [openMapaFolder, setOpenMapaFolder] = useState<boolean>(true);
  const [openPlanFolder, setOpenPlanFolder] = useState<boolean>(true);
  const [openAdminFolder, setOpenAdminFolder] = useState<boolean>(false);

  useEffect(() => {
    if (activeSection === 'mapa') setOpenMapaFolder(true);
    if (activeSection === 'planejamento') setOpenPlanFolder(true);
    if (
      activeSection === 'feeder' ||
      activeSection === 'seguranca_codigos' ||
      activeSection === 'historico_planejamento'
    ) {
      setOpenAdminFolder(true);
    }
  }, [activeSection]);

  useEffect(() => {
    if (!mobileOpen || !onCloseMobile) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen, onCloseMobile]);

  const sortedDocentes = useMemo(
    () => sortRecords(docentes, d => d.apelido, 'asc'),
    [docentes]
  );

  const scrollMobileToMain = () => {
    if (onCloseMobile && mobileOpen) {
      onCloseMobile();
    }
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      const mainEl = document.querySelector('main');
      mainEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const mapaChildren: Array<{
    id: MapaSubTab;
    label: string;
    icon: React.ReactNode;
    badge?: number | string;
    badgeWarn?: boolean;
    printPreset: PrintRequest;
  }> = [
    {
      id: 'dados',
      label: 'Planilhas & Edição',
      icon: <FileText className="w-3.5 h-3.5 shrink-0" />,
      printPreset: { mode: 'mapa_aba', abaMapa: 'Disciplinas' }
    },
    {
      id: 'pendencias',
      label: 'Entregas & Pendências',
      icon: <ListChecks className="w-3.5 h-3.5 shrink-0" />,
      badge: badges.pendentesEntrega > 0 ? badges.pendentesEntrega : undefined,
      printPreset: { mode: 'mapa_entregas' }
    },
    {
      id: 'alertas',
      label: 'Alertas & Consistência',
      icon: <ShieldAlert className="w-3.5 h-3.5 shrink-0" />,
      badge: badges.alertasPendentes > 0 ? badges.alertasPendentes : undefined,
      badgeWarn: badges.alertasPendentes > 0,
      printPreset: { mode: 'mapa_rel6', rel6Id: 'ata' }
    },
    {
      id: 'relatorios',
      label: '6 Relatórios Analíticos',
      icon: <BarChart3 className="w-3.5 h-3.5 shrink-0" />,
      printPreset: { mode: 'mapa_rel6', rel6Id: 'todos' }
    }
  ];

  const planChildren: Array<{
    id: PlanejamentoSubTab;
    label: string;
    icon: React.ReactNode;
    printPreset: PrintRequest;
  }> = [
    {
      id: 'grade',
      label: 'Grade Unificada',
      icon: <CalendarDays className="w-3.5 h-3.5 shrink-0" />,
      printPreset: { mode: 'grade_turmas' }
    },
    {
      id: 'docentes',
      label: 'Docentes & CH',
      icon: <Users className="w-3.5 h-3.5 shrink-0" />,
      printPreset: { mode: 'grade_docente' }
    },
    {
      id: 'ensalamento',
      label: 'Ensalamento por Sala',
      icon: <Building2 className="w-3.5 h-3.5 shrink-0" />,
      printPreset: { mode: 'grade_salas' }
    },
    {
      id: 'lista',
      label: 'Lista Editável (A–Z)',
      icon: <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />,
      printPreset: { mode: 'grade_turmas' }
    },
    {
      id: 'afastamentos',
      label: 'Afastamentos & Licenças',
      icon: <Layers className="w-3.5 h-3.5 shrink-0" />,
      printPreset: { mode: 'afastamentos' }
    },
    {
      id: 'fila',
      label: 'Fila de Optativas',
      icon: <ListOrdered className="w-3.5 h-3.5 shrink-0" />,
      printPreset: { mode: 'fila_optativas' }
    },
    {
      id: 'cadastros',
      label: 'Cadastros Unificados',
      icon: <BookOpen className="w-3.5 h-3.5 shrink-0" />,
      printPreset: { mode: 'dossie_unificado' }
    },
    {
      id: 'projecao',
      label: 'Projeção da Coordenação',
      icon: <BarChart3 className="w-3.5 h-3.5 shrink-0" />,
      printPreset: { mode: 'projecao_coordenacao' }
    },
    {
      id: 'pendencias',
      label: 'Pendências Cruzadas',
      icon: <GitCompare className="w-3.5 h-3.5 shrink-0" />,
      printPreset: { mode: 'dossie_unificado' }
    }
  ];

  const adminChildren: Array<{
    id: 'feeder' | 'seguranca_codigos' | 'historico_planejamento';
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'feeder',
      label: 'Simulador Formulário',
      icon: <ClipboardList className="w-3.5 h-3.5 shrink-0" />
    },
    {
      id: 'seguranca_codigos',
      label: 'Códigos GS & Auditoria',
      icon: <Code2 className="w-3.5 h-3.5 shrink-0" />
    },
    {
      id: 'historico_planejamento',
      label: 'Histórico de Planejamento',
      icon: <Archive className="w-3.5 h-3.5 shrink-0" />
    }
  ];

  const hasActiveFilter = Boolean(filterDocente || filterTurno || searchQuery);
  const isAdminActive =
    activeSection === 'feeder' ||
    activeSection === 'seguranca_codigos' ||
    activeSection === 'historico_planejamento';

  return (
    <>
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-[60] bg-black/50 lg:hidden modal-backdrop-enter"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        className={
          mobileOpen
            ? 'no-print fixed inset-y-0 left-0 z-[61] w-[290px] max-w-[88vw] overflow-y-auto p-3.5 space-y-3.5 shadow-2xl drawer-panel-enter lg:static lg:inset-auto lg:z-auto lg:w-full lg:max-w-none lg:overflow-visible lg:p-0 lg:shadow-none'
            : 'no-print hidden lg:block w-full lg:sticky lg:top-4 space-y-3.5'
        }
        style={mobileOpen ? { backgroundColor: 'var(--paper-0)' } : undefined}
        aria-label="Navegação e filtros da plataforma"
      >
        {mobileOpen && (
          <div className="flex items-center justify-between px-1 pb-1 lg:hidden">
            <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--brand-text)' }}>
              Menu &amp; Filtros SSN
            </span>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Fechar menu lateral"
              className="btn btn-sm p-1.5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        <div className="botanical-rail">
          <nav className="p-2 space-y-0.5" aria-label="Menu departamental">
          <div className="nav-sep-lbl">Navegação</div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onSelectSection('fluxo');
                scrollMobileToMain();
              }}
              aria-current={activeSection === 'fluxo' ? 'page' : undefined}
              className={`nav-item flex-1 min-w-0 justify-between ${activeSection === 'fluxo' ? 'on' : ''}`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <LayoutDashboard className="w-4 h-4 shrink-0" />
                <span className="truncate">Painel Acadêmico</span>
              </span>
              {badges.alertasPendentes > 0 && (
                <span
                  className="text-[11px] font-bold tabular-nums shrink-0"
                  style={{ color: activeSection === 'fluxo' ? 'var(--danger)' : '#F5D36A' }}
                >
                  {badges.alertasPendentes}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => onQuickPrint({ mode: 'dossie_unificado' })}
              title="Imprimir Dossiê Unificado"
              aria-label="Imprimir Painel Acadêmico"
              className="rail-print-btn shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="nav-sep-lbl">Módulos</div>

          {/* Folder Accordion: Mapa de Produção */}
          <div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-expanded={openMapaFolder}
                onClick={() => {
                  if (activeSection === 'mapa') {
                    setOpenMapaFolder(v => !v);
                  } else {
                    onSelectSection('mapa');
                    setOpenMapaFolder(true);
                  }
                }}
                className={`nav-item flex-1 min-w-0 justify-between ${activeSection === 'mapa' ? 'on' : ''}`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {openMapaFolder ? (
                    <FolderOpen className="w-4 h-4 shrink-0" />
                  ) : (
                    <Folder className="w-4 h-4 shrink-0" />
                  )}
                  <span className="truncate">Mapa de Produção</span>
                </span>
                <span className="flex items-center gap-1.5 shrink-0">
                  <span
                    className="text-[11px] tabular-nums"
                    style={{ color: activeSection === 'mapa' ? 'var(--ink-2)' : 'rgba(169, 199, 139, 0.85)' }}
                  >
                    {badges.enviosMapa}
                  </span>
                  {openMapaFolder ? (
                    <ChevronDown className="w-3.5 h-3.5 opacity-75" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 opacity-75" />
                  )}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onQuickPrint({ mode: 'mapa_rel6', rel6Id: 'alocacao' })}
                title="Imprimir Mapa de Produção"
                aria-label="Imprimir Mapa de Produção"
                className="rail-print-btn shrink-0"
              >
                <Printer className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="accordion-grid" data-open={openMapaFolder ? 'true' : 'false'}>
              <div className="accordion-inner">
                <div
                  className="ml-4 mr-1 my-1 pl-2 border-l space-y-0.5"
                  style={{ borderColor: 'rgba(169, 199, 139, 0.25)' }}
                >
                  {mapaChildren.map(child => {
                    const isChildActive = activeSection === 'mapa' && mapaSubTab === child.id;
                    return (
                      <div key={child.id} className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectMapaSubTab(child.id);
                            scrollMobileToMain();
                          }}
                          className={`nav-subitem flex-1 min-w-0 ${isChildActive ? 'on' : ''}`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            {child.icon}
                            <span className="truncate">{child.label}</span>
                          </span>
                          {child.badge !== undefined && (
                            <span
                              className="text-[10.5px] font-bold tabular-nums shrink-0"
                              style={{
                                color: isChildActive
                                  ? '#FFFFFF'
                                  : child.badgeWarn
                                  ? '#F5D36A'
                                  : 'rgba(169, 199, 139, 0.9)'
                              }}
                            >
                              {child.badge}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onQuickPrint(child.printPreset)}
                          title={`Imprimir ${child.label}`}
                          aria-label={`Imprimir ${child.label}`}
                          className="rail-print-btn shrink-0"
                        >
                          <Printer className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Folder Accordion: Planejamento & Grade */}
          <div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-expanded={openPlanFolder}
                onClick={() => {
                  if (activeSection === 'planejamento') {
                    setOpenPlanFolder(v => !v);
                  } else {
                    onSelectSection('planejamento');
                    setOpenPlanFolder(true);
                  }
                }}
                className={`nav-item flex-1 min-w-0 justify-between ${activeSection === 'planejamento' ? 'on' : ''}`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {openPlanFolder ? (
                    <FolderOpen className="w-4 h-4 shrink-0" />
                  ) : (
                    <Folder className="w-4 h-4 shrink-0" />
                  )}
                  <span className="truncate">Planejamento &amp; Grade</span>
                </span>
                <span className="flex items-center gap-1.5 shrink-0">
                  {badges.conflitosGrade > 0 && (
                    <span
                      className="text-[11px] font-bold tabular-nums"
                      style={{ color: activeSection === 'planejamento' ? 'var(--danger)' : '#F5D36A' }}
                    >
                      {badges.conflitosGrade}
                    </span>
                  )}
                  {openPlanFolder ? (
                    <ChevronDown className="w-3.5 h-3.5 opacity-75" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 opacity-75" />
                  )}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onQuickPrint({ mode: 'grade_turmas' })}
                title="Imprimir Planejamento & Grade"
                aria-label="Imprimir Planejamento & Grade"
                className="rail-print-btn shrink-0"
              >
                <Printer className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="accordion-grid" data-open={openPlanFolder ? 'true' : 'false'}>
              <div className="accordion-inner">
                <div
                  className="ml-4 mr-1 my-1 pl-2 border-l space-y-0.5"
                  style={{ borderColor: 'rgba(169, 199, 139, 0.25)' }}
                >
                  {planChildren.map(child => {
                    const isChildActive =
                      activeSection === 'planejamento' && planSubTab === child.id;
                    return (
                      <div key={child.id} className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectPlanSubTab(child.id);
                            scrollMobileToMain();
                          }}
                          className={`nav-subitem flex-1 min-w-0 justify-start ${isChildActive ? 'on' : ''}`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            {child.icon}
                            <span className="truncate">{child.label}</span>
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onQuickPrint(child.printPreset)}
                          title={`Imprimir ${child.label}`}
                          aria-label={`Imprimir ${child.label}`}
                          className="rail-print-btn shrink-0"
                        >
                          <Printer className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="nav-sep-lbl">Governança</div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onSelectSection('historico');
                scrollMobileToMain();
              }}
              aria-current={activeSection === 'historico' ? 'page' : undefined}
              className={`nav-item flex-1 min-w-0 justify-between ${activeSection === 'historico' ? 'on' : ''}`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <History className="w-4 h-4 shrink-0" />
                <span className="truncate">Histórico</span>
              </span>
              {typeof badges.auditoriaCount === 'number' && (
                <span
                  className="text-[11px] tabular-nums shrink-0"
                  style={{ color: activeSection === 'historico' ? 'var(--ink-2)' : 'rgba(169, 199, 139, 0.85)' }}
                >
                  {Math.min(100, badges.auditoriaCount)}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => onQuickPrint({ mode: 'historico' })}
              title="Imprimir Histórico de Auditoria"
              aria-label="Imprimir Histórico"
              className="rail-print-btn shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenManual}
            className="nav-item"
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span className="truncate">Manual de Procedimentos</span>
          </button>

          <div className="nav-sep-lbl">Administração</div>

          <div>
            <button
              type="button"
              aria-expanded={openAdminFolder}
              onClick={() => setOpenAdminFolder(v => !v)}
              className={`nav-item justify-between ${isAdminActive ? 'on' : ''}`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Code2 className="w-4 h-4 shrink-0" />
                <span className="truncate">Administração &amp; Scripts</span>
              </span>
              {openAdminFolder ? (
                <ChevronDown className="w-3.5 h-3.5 opacity-75 shrink-0" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 opacity-75 shrink-0" />
              )}
            </button>

            <div className="accordion-grid" data-open={openAdminFolder ? 'true' : 'false'}>
              <div className="accordion-inner">
                <div
                  className="ml-4 mr-1 my-1 pl-2 border-l space-y-0.5"
                  style={{ borderColor: 'rgba(169, 199, 139, 0.25)' }}
                >
                  {adminChildren.map(child => {
                    const active = activeSection === child.id;
                    return (
                      <button
                        key={child.id}
                        type="button"
                        onClick={() => {
                          onSelectSection(child.id);
                          scrollMobileToMain();
                        }}
                        aria-current={active ? 'page' : undefined}
                        className={`nav-subitem justify-start ${active ? 'on' : ''}`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          {child.icon}
                          <span className="truncate">{child.label}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </nav>
      </div>

      {/* Filtros Contextuais */}
      <div className="panel p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-bold uppercase tracking-widest" style={{ color: 'var(--ink-3)' }}>
            Filtros Contextuais
          </span>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={onClearFilters}
              className="inline-flex items-center gap-1 text-[11px] font-semibold hover:underline cursor-pointer"
              style={{ color: 'var(--brand)' }}
            >
              <FilterX className="w-3 h-3" />
              Limpar
            </button>
          )}
        </div>

        <div>
          <label
            htmlFor="sb-search"
            className="block text-[11.5px] font-semibold mb-1"
            style={{ color: 'var(--ink-2)' }}
          >
            Busca rápida
          </label>
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--ink-3)' }}
            />
            <input
              id="sb-search"
              type="search"
              value={searchQuery}
              onChange={e => onChangeSearchQuery(e.target.value)}
              placeholder="Disciplina, sala, núcleo..."
              className="ssn-input w-full pl-8 pr-2.5 py-1.5 text-xs"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="sb-docente"
            className="block text-[11.5px] font-semibold mb-1"
            style={{ color: 'var(--ink-2)' }}
          >
            Docente (A–Z)
          </label>
          <select
            id="sb-docente"
            value={filterDocente}
            onChange={e => onChangeFilterDocente(e.target.value)}
            className="ssn-input w-full px-2.5 py-1.5 text-xs"
          >
            <option value="">Todos ({sortedDocentes.length})</option>
            {sortedDocentes.map(d => (
              <option key={d.id} value={d.nome}>
                {d.apelido} — {d.nome}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="sb-turno"
            className="block text-[11.5px] font-semibold mb-1"
            style={{ color: 'var(--ink-2)' }}
          >
            Turno
          </label>
          <select
            id="sb-turno"
            value={filterTurno}
            onChange={e => onChangeFilterTurno(e.target.value)}
            className="ssn-input w-full px-2.5 py-1.5 text-xs"
          >
            <option value="">Todos os turnos</option>
            <option value="Vespertino">Vespertino (14h–18h)</option>
            <option value="Noturno">Noturno (18h–22h)</option>
            <option value="Ambas">Ambas</option>
          </select>
        </div>
      </div>
    </aside>
    </>
  );
};

