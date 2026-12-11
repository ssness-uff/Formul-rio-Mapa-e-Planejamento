import { chaveNormalizada, isDisciplinaOcultaTcc, toCodCompleto } from './normalization';
import type { DisciplinaCatalogo, DocenteUnificado } from './types';

export type CommandCategory = 'acao' | 'navegacao' | 'docente' | 'disciplina';

export interface CommandItem {
  id: string;
  category: CommandCategory;
  title: string;
  subtitle: string;
  keywords: string;
  shortcut?: string;
  payload:
    | { type: 'navigate'; section: string; subtab?: string }
    | { type: 'filter_docente'; docenteNome: string; apelido: string }
    | { type: 'filter_disciplina'; codigo: string; nome: string }
    | { type: 'action'; actionId: 'new_alocacao' | 'undo' | 'print' | 'manual' | 'toggle_theme' | 'clear_filters' };
}

interface BuildCommandItemsParams {
  docentes: DocenteUnificado[];
  catalogo: DisciplinaCatalogo[];
  semestre: string;
  canUndo: boolean;
  hasActiveFilters: boolean;
  theme: 'light' | 'dark';
}

export function buildCommandItems({
  docentes,
  catalogo,
  semestre,
  canUndo,
  hasActiveFilters,
  theme
}: BuildCommandItemsParams): CommandItem[] {
  const items: CommandItem[] = [
    // Ações rápidas
    {
      id: 'act-new-aloc',
      category: 'acao',
      title: 'Nova Alocação na Grade',
      subtitle: `Abrir editor de turma para ${semestre}`,
      keywords: 'nova alocacao turma sala grade criar horario',
      payload: { type: 'action', actionId: 'new_alocacao' }
    },
    {
      id: 'act-print',
      category: 'acao',
      title: 'Imprimir / Exportar PDF',
      subtitle: 'Abrir central de impressão e dossiês',
      keywords: 'imprimir pdf exportar relatorio dossie porta',
      payload: { type: 'action', actionId: 'print' }
    },
    {
      id: 'act-manual',
      category: 'acao',
      title: 'Abrir Manual Vivo do Departamento',
      subtitle: 'Regras atualizadas de planejamento e formulário',
      keywords: 'manual ajuda regras procedimentos documentacao',
      payload: { type: 'action', actionId: 'manual' }
    },
    {
      id: 'act-theme',
      category: 'acao',
      title: theme === 'dark' ? 'Ativar Tema Claro' : 'Ativar Tema Escuro',
      subtitle: 'Alternar aparência visual da plataforma',
      keywords: 'tema claro escuro dark light aparencia',
      payload: { type: 'action', actionId: 'toggle_theme' }
    },
    ...(canUndo
      ? [
          {
            id: 'act-undo',
            category: 'acao' as const,
            title: 'Desfazer Última Alteração',
            subtitle: 'Reverter a edição mais recente no estado local',
            keywords: 'desfazer voltar reverter undo ctrl z',
            shortcut: 'Ctrl+Z',
            payload: { type: 'action' as const, actionId: 'undo' as const }
          }
        ]
      : []),
    ...(hasActiveFilters
      ? [
          {
            id: 'act-clear-filters',
            category: 'acao' as const,
            title: 'Limpar Filtros Ativos',
            subtitle: 'Remover filtros de docente, turno e busca',
            keywords: 'limpar resetar remover filtros busca',
            payload: { type: 'action' as const, actionId: 'clear_filters' as const }
          }
        ]
      : []),

    // Navegação Unificada
    {
      id: 'nav-fluxo',
      category: 'navegacao',
      title: 'Painel Acadêmico & Fluxo do Semestre',
      subtitle: 'Visão geral das 4 etapas, alertas e movimentações',
      keywords: 'inicio painel fluxo etapas dashboard visao geral',
      payload: { type: 'navigate', section: 'fluxo' }
    },
    {
      id: 'nav-feeder',
      category: 'navegacao',
      title: 'Formulário Externo (Recepção)',
      subtitle: 'Enviar ou simular resposta docente sem PII',
      keywords: 'formulario externo respostas enviar coleta preferencias',
      payload: { type: 'navigate', section: 'feeder' }
    },
    {
      id: 'nav-mapa-dados',
      category: 'navegacao',
      title: 'Mapa · Planilhas & Edição',
      subtitle: 'Disciplinas unificadas, Optativas, Orientação, Pesquisa, Extensão e Licenças',
      keywords: 'mapa planilhas edicao disciplinas optativas orientacao pesquisa extensao licencas',
      payload: { type: 'navigate', section: 'mapa', subtab: 'dados' }
    },
    {
      id: 'nav-mapa-alertas',
      category: 'navegacao',
      title: 'Mapa · Alertas & Pendências Cruzadas',
      subtitle: 'Conferência automática Mapa × Grade × Afastamentos',
      keywords: 'mapa alertas pendencias choques inconsistencias',
      payload: { type: 'navigate', section: 'mapa', subtab: 'alertas' }
    },
    {
      id: 'nav-mapa-rel',
      category: 'navegacao',
      title: 'Mapa · 6 Relatórios Analíticos',
      subtitle: 'Alocação, Semáforo de Cobertura, Orientação, Dossiê, Comparação e Ata',
      keywords: 'relatorios semaforo cobertura dossie ata comparacao',
      payload: { type: 'navigate', section: 'mapa', subtab: 'relatorios' }
    },
    {
      id: 'nav-mapa-ent',
      category: 'navegacao',
      title: 'Mapa · Entregas & Validações Manuais',
      subtitle: 'Acompanhar adesão docente e validar entregas manualmente',
      keywords: 'entregas adesao validacoes pendentes envio',
      payload: { type: 'navigate', section: 'mapa', subtab: 'entregas' }
    },
    {
      id: 'nav-plan-grade',
      category: 'navegacao',
      title: 'Planejamento · Grade Unificada',
      subtitle: `Quadro semanal de horários por sala em ${semestre} (Vespertino e Noturno)`,
      keywords: 'grade unificada horarios quadro semanal salas turmas',
      payload: { type: 'navigate', section: 'planejamento', subtab: 'grade' }
    },
    {
      id: 'nav-plan-docentes',
      category: 'navegacao',
      title: 'Planejamento · Docentes & Carga Horária',
      subtitle: 'Teto de CH por cargo e turmas alocadas',
      keywords: 'docentes carga horaria ch teto chefia professores',
      payload: { type: 'navigate', section: 'planejamento', subtab: 'docentes' }
    },
    {
      id: 'nav-plan-ensalamento',
      category: 'navegacao',
      title: 'Planejamento · Ensalamento & Salas',
      subtitle: 'Capacidade de cadeiras, climatização, audiovisual e folha de porta',
      keywords: 'ensalamento salas capacidade ar condicionado datashow espaco avancado',
      payload: { type: 'navigate', section: 'planejamento', subtab: 'ensalamento' }
    },
    {
      id: 'nav-plan-lista',
      category: 'navegacao',
      title: 'Planejamento · Lista Editável da Grade',
      subtitle: 'Edição rápida em tabela ordenável de todas as alocações',
      keywords: 'lista editavel tabela alocacoes editar excluir',
      payload: { type: 'navigate', section: 'planejamento', subtab: 'lista' }
    },
    {
      id: 'nav-plan-afast',
      category: 'navegacao',
      title: 'Planejamento · Afastamentos & Licenças',
      subtitle: 'Licenças oficiais e previsões do Mapa ordenadas por ano recente',
      keywords: 'afastamentos licencas capacitacao pos doutorado',
      payload: { type: 'navigate', section: 'planejamento', subtab: 'afastamentos' }
    },
    {
      id: 'nav-plan-fila',
      category: 'navegacao',
      title: 'Planejamento · Fila de Optativas & Opção do Planejamento',
      subtitle: 'Critérios, simulação silenciosa 5–12 e códigos de turma UFF',
      keywords: 'fila optativas criterios simulacao opcao planejamento',
      payload: { type: 'navigate', section: 'planejamento', subtab: 'fila' }
    },
    {
      id: 'nav-plan-projecao',
      category: 'navegacao',
      title: 'Planejamento · Projeção da Coordenação',
      subtitle: 'Previsão de alunos (60–65/turma) e sugestão de 2ª turma',
      keywords: 'projecao coordenacao alunos vagas segunda turma',
      payload: { type: 'navigate', section: 'planejamento', subtab: 'projecao' }
    },
    {
      id: 'nav-plan-cadastros',
      category: 'navegacao',
      title: 'Planejamento · Cadastros Únicos (Docentes, Disciplinas, Salas)',
      subtitle: 'Editar catálogos compartilhados sem PII',
      keywords: 'cadastros catalogo docentes disciplinas salas infraestrutura',
      payload: { type: 'navigate', section: 'planejamento', subtab: 'cadastros' }
    },
    {
      id: 'nav-hist-plan',
      category: 'navegacao',
      title: 'Histórico, Dossiês Anuais & Ementas',
      subtitle: 'Snapshots semestrais, previsão de respostas e acervo de ementas',
      keywords: 'historico planejamento dossie anual ementas previsao dias preferenciais',
      payload: { type: 'navigate', section: 'historico_planejamento' }
    },
    {
      id: 'nav-auditoria',
      category: 'navegacao',
      title: 'Auditoria Operacional',
      subtitle: 'Registro cronológico de alterações no sistema',
      keywords: 'auditoria log historico alteracoes operacoes',
      payload: { type: 'navigate', section: 'historico' }
    },
    {
      id: 'nav-seg',
      category: 'navegacao',
      title: 'Segurança, Regras & Códigos GS',
      subtitle: 'Governança Zero PII, Apps Script e diagnósticos',
      keywords: 'seguranca scripts apps script gs codigo zero pii',
      payload: { type: 'navigate', section: 'seguranca_codigos' }
    }
  ];

  // Docentes
  for (const d of docentes) {
    items.push({
      id: `doc-${d.id}`,
      category: 'docente',
      title: d.apelido ? `${d.apelido} · ${d.nome}` : d.nome,
      subtitle: `${d.tipo}${d.cargo ? ` · ${d.cargo}` : ''}${!d.ativo ? ' · Inativo' : ''}`,
      keywords: `${d.nome} ${d.apelido} ${d.tipo} ${d.cargo || ''}`,
      payload: { type: 'filter_docente', docenteNome: d.nome, apelido: d.apelido || d.nome }
    });
  }

  // Disciplinas (respeitando ocultação estrita de SSN00303/304/305)
  for (const c of catalogo) {
    if (isDisciplinaOcultaTcc(c.codigo)) continue;
    const codFull = toCodCompleto(c.codigo);
    items.push({
      id: `disc-${codFull}`,
      category: 'disciplina',
      title: `${codFull} — ${c.nome}`,
      subtitle: `${c.tipo}${c.enfase ? ` · ${c.enfase}` : ''}`,
      keywords: `${codFull} ${c.codCurto} ${c.nome} ${c.tipo} ${c.enfase || ''}`,
      payload: { type: 'filter_disciplina', codigo: codFull, nome: c.nome }
    });
  }

  return items;
}

export function searchCommandItems(
  items: CommandItem[],
  rawQuery: string,
  limit = 18
): CommandItem[] {
  const q = chaveNormalizada(rawQuery);
  if (!q) {
    // Quando vazio, prioriza ações rápidas e principais telas de navegação
    const defaults = items.filter(it => it.category === 'acao' || it.category === 'navegacao');
    return defaults.slice(0, limit);
  }

  const tokens = q.split(/\s+/).filter(Boolean);
  const scored: Array<{ item: CommandItem; score: number }> = [];

  for (const item of items) {
    const titleKey = chaveNormalizada(item.title);
    const subKey = chaveNormalizada(item.subtitle);
    const fullKey = chaveNormalizada(`${item.title} ${item.subtitle} ${item.keywords}`);

    if (!tokens.every(t => fullKey.includes(t))) continue;

    let score = 0;
    if (titleKey === q) score += 120;
    else if (titleKey.startsWith(q)) score += 80;
    else if (titleKey.includes(q)) score += 55;
    else if (subKey.includes(q)) score += 30;
    else score += 15;

    if (item.category === 'acao') score += 10;
    else if (item.category === 'navegacao') score += 8;
    else if (item.category === 'docente') score += 4;

    scored.push({ item, score });
  }

  scored.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title, 'pt-BR'));
  return scored.slice(0, limit).map(s => s.item);
}
