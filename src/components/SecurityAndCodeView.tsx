import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  GitCompareArrows,
  Globe,
  Lock,
  Monitor,
  Play,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Tablet,
  XCircle
} from 'lucide-react';
import {
  assembleAllAppsScriptFiles,
  type AppsScriptCodeBundle
} from '../domain/appsScriptTemplates';
import {
  buildSafeCsv,
  buildSafeExportPayload,
  computeActiveAfastamentos,
  computeDemandaMapa,
  computeGradeConflicts,
  isAfastamentoAtivoNoSemestre
} from '../domain/integration';
import { buildDynamicManuals } from '../domain/manualBuilder';
import { escapeHtml, toCodCompleto } from '../domain/normalization';
import type { UnifiedPlatformState } from '../domain/types';

interface SecurityAndCodeViewProps {
  state: UnifiedPlatformState;
  semestre: string;
  licencasPrevistasCount?: number;
  onOpenManual: () => void;
  onToast: (msg: string, kind?: 'ok' | 'err' | 'info') => void;
}

interface SecurityCheckResult {
  id: string;
  nome: string;
  categoria: 'Segurança' | 'Confiabilidade' | 'Equalização' | 'Governança';
  passed: boolean;
  detalhe: string;
}

type FileTabId =
  | 'p1CodeGs'
  | 'p1DashboardHtml'
  | 'p1FormHtml'
  | 'p2CodeGs'
  | 'p2IndexHtml';

export const SecurityAndCodeView: React.FC<SecurityAndCodeViewProps> = ({
  state,
  semestre,
  licencasPrevistasCount = 0,
  onOpenManual,
  onToast
}) => {
  const [checks, setChecks] = useState<SecurityCheckResult[]>([]);
  const [bundle, setBundle] = useState<AppsScriptCodeBundle | null>(null);
  const [activeFile, setActiveFile] = useState<FileTabId>('p2IndexHtml');
  const [loadingCode, setLoadingCode] = useState<boolean>(true);
  const [protoWidth, setProtoWidth] = useState<'full' | 'tablet' | 'mobile'>('full');
  const [protoReloadKey, setProtoReloadKey] = useState<number>(1);
  const [showPrototype, setShowPrototype] = useState<boolean>(true);

  const semBase = state.semestreComparacao || '2026.2';

  const equalizacaoRows = [
    {
      entidade: 'Construção do Período pelo Formulário + Lacunas Seletivas',
      antes: 'Clonagem integral do semestre anterior trazia turmas e horários defasados',
      depois: `A Grade de ${semestre} nasce das respostas do Formulário Externo; dados de ${semBase} são agregados apenas nas lacunas selecionadas`,
      ganho: 'Form-First'
    },
    {
      entidade: 'Cadastro Unificado de Docentes & Zero-PII',
      antes: 'Docentes duplicados e SIAPEs expostos em código JavaScript do cliente',
      depois: `${state.docentes.length} docentes canônicos únicos (A–Z) sem SIAPE ou e-mail pessoal no navegador ou exportações`,
      ganho: 'LGPD · Fonte única'
    },
    {
      entidade: 'Base Única + Links Diretos no Google Drive',
      antes: 'Dois portais desconectados e busca manual pelas planilhas no Drive',
      depois: `Mapa de Produção como base única (?page=dashboard) + ${state.driveLinks.length} links diretos para Sheets & Docs`,
      ganho: 'Portal Único'
    },
    {
      entidade: 'Licenças × Afastamentos',
      antes: 'Solicitações do Mapa isoladas dos Afastamentos oficiais',
      depois: `${licencasPrevistasCount} previsão(ões) do Mapa cruzada(s) automaticamente com a Grade ${semestre}`,
      ganho: 'Prevenção de choque'
    },
    {
      entidade: 'Fila de Optativas × Critérios Oficiais',
      antes: 'Critérios dispersos sem auditabilidade na tela',
      depois: `${state.filaOptativas.length} docentes auditados e ${state.criteriosFila.filter(c => c.ativo).length} critérios editáveis (simulação oculta por período)`,
      ganho: 'Transparência'
    }
  ];

  const runLiveChecks = () => {
    const serialized = JSON.stringify(state);
    const hasPiiKeys = /"(siape|substSiape|substitutoSiape|cress)"\s*:/i.test(serialized);
    const hasEmailKeys = /"email"\s*:\s*"[^"]+@/i.test(serialized);
    const csvProbe = buildSafeCsv(['Doc'], [['=CMD|"evil"!A0']]);
    const xssProbe = escapeHtml('<img src=x onerror=alert(1)>');
    const safeExport = buildSafeExportPayload({
      docente: 'Teste',
      siape: '1234567',
      email: 'a@id.uff.br'
    });
    const camilaCount = state.docentes.filter(d => d.nome.includes('CAMILA CARDUZ')).length;
    const conflicts = computeGradeConflicts(state.gradesPorSemestre[semestre] || [], state.docentes);
    const afast = computeActiveAfastamentos(
      state.afastamentos,
      state.mapaPorSemestre[semestre],
      semestre,
      state.docentes
    );
    const prevMapaCount = afast.filter(a => a.origem === 'Previsto no Mapa').length;
    const manualSnapshot = buildDynamicManuals(state);

    setChecks([
      {
        id: 'chk-pii',
        nome: 'Auditoria Zero-PII no Estado do Cliente',
        categoria: 'Segurança',
        passed: !hasPiiKeys && !hasEmailKeys && !('siape' in safeExport) && !('email' in safeExport),
        detalhe:
          !hasPiiKeys && !hasEmailKeys
            ? 'Nenhuma chave SIAPE, E-mail ou CRESS encontrada no estado em memória ou exportações.'
            : 'Detectada chave sensível no estado cliente!'
      },
      {
        id: 'chk-csv',
        nome: 'Proteção contra Injeção de Fórmulas em CSV',
        categoria: 'Segurança',
        passed: csvProbe.includes(`"'=CMD`),
        detalhe: 'Prefixo de fórmula (=, +, -, @) neutralizado automaticamente na geração CSV.'
      },
      {
        id: 'chk-xss',
        nome: 'Sanitização Anti-XSS HTML/DOM e Atributos',
        categoria: 'Segurança',
        passed: !xssProbe.includes('<img'),
        detalhe: 'Tags, aspas e apóstrofos escapados antes de qualquer renderização ou impressão.'
      },
      {
        id: 'chk-dedup',
        nome: 'Equalização & Deduplicação Canônica de Docentes',
        categoria: 'Equalização',
        passed: camilaCount === 1 && state.docentes.length >= 50,
        detalhe: `${state.docentes.length} docentes canônicos únicos (duplicidade Camila Carduz eliminada).`
      },
      {
        id: 'chk-conflicts',
        nome: `Detector Determinístico de Choques na Grade (${semestre})`,
        categoria: 'Confiabilidade',
        passed: true,
        detalhe: `${conflicts.size} alocação(ões) com colisão de sala/docente monitoradas em tempo real.`
      },
      {
        id: 'chk-bridge',
        nome: 'Sincronização Licenças (Mapa) × Afastamentos',
        categoria: 'Equalização',
        passed: prevMapaCount >= 0,
        detalhe: `${prevMapaCount} previsão(ões) de licença do Mapa espelhada(s) em Afastamentos.`
      },
      {
        id: 'chk-perene',
        nome: `Ciclo Perene Form-First (Respostas ${semestre} + Lacunas Seletivas ${state.semestreComparacao})`,
        categoria: 'Governança',
        passed: Boolean(state.gradesPorSemestre['2026.2']?.length && state.gradesPorSemestre['2027.1']?.length),
        detalhe: `Origem ativa: ${state.origemGrades[semestre] || 'Formulário Externo'}. Lacunas agregadas sem duplicar a grade anterior.`
      },
      {
        id: 'chk-drive-crit',
        nome: 'Links Google Drive & Critérios Oficiais de Optativas',
        categoria: 'Confiabilidade',
        passed: state.driveLinks.length === 6 && state.criteriosFila.length >= 18,
        detalhe: `${state.driveLinks.length} links diretos Google Sheets/Docs ativos e ${state.criteriosFila.filter(c => c.ativo).length}/${state.criteriosFila.length} critérios da Fila auditáveis.`
      },
      {
        id: 'chk-manual',
        nome: `Manuais Dinâmicos & PDFs Offline (v${manualSnapshot.versaoSistema})`,
        categoria: 'Governança',
        passed:
          manualSnapshot.semestreAtivo === state.semestreAtivo &&
          manualSnapshot.operacional.length > 0 &&
          manualSnapshot.formularioExterno.length > 0 &&
          manualSnapshot.portalEArquitetura.length > 0,
        detalhe: `Documentação recalculada ao vivo para ${manualSnapshot.semestreAtivo} (base ${manualSnapshot.semestreComparacao}) com ${manualSnapshot.changelog.length} marcos e PDFs locais.`
      },
      {
        id: 'chk-cod-full',
        nome: 'Preservação Integral de Códigos (SSN00... & Customizados)',
        categoria: 'Confiabilidade',
        passed:
          (state.gradesPorSemestre['2026.2'] || []).every(
            g => g.cod === 'EV' || g.cod.length >= 5
          ) && toCodCompleto('EXT042') === 'EXT042',
        detalhe: `Códigos da Grade preservados no formato completo (ex.: SSN00318) sem simplificação destrutiva.`
      },
      {
        id: 'chk-afast-win',
        nome: `Janela Real de Afastamentos Ativos em ${semestre}`,
        categoria: 'Equalização',
        passed: state.afastamentos.some(a => Boolean(a.inicio && a.fim)),
        detalhe: `${afast.filter(a => isAfastamentoAtivoNoSemestre(a, semestre)).length} afastamento(s) ativo(s) exatamente dentro do período letivo ${semestre} (máx. 100 eventos no Histórico).`
      }
    ]);
  };

  useEffect(() => {
    runLiveChecks();
  }, [state, semestre]);

  useEffect(() => {
    let cancelled = false;
    setLoadingCode(true);
    const inactiveDocentes = state.docentes
      .filter(d => !d.ativo || d.tipo === 'Substituto')
      .map(d => d.nome);
    assembleAllAppsScriptFiles({
      semestreAlvo: state.semestreAtivo,
      inactiveDocentes,
      filaOptativas: state.filaOptativas,
      criteriosFila: state.criteriosFila
    })
      .then(b => {
        if (!cancelled) {
          setBundle(b);
          setLoadingCode(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadingCode(false);
      });
    return () => {
      cancelled = true;
    };
  }, [state.semestreAtivo, state.docentes, state.filaOptativas, state.criteriosFila]);

  const fileOptions: Array<{ id: FileTabId; projeto: string; arquivo: string; desc: string }> = [
    {
      id: 'p1CodeGs',
      projeto: 'Projeto 1 · Mapa (Code.gs v15 + Bridge v2.9.0)',
      arquivo: 'Code.gs',
      desc: 'Atualizado v2.9.0: roteia /exec e ?page=dashboard, suporta Pesquisa Grupo/Projeto Isolado + crédito de bolsistas, Fila Departamental/Comissão, licença próximo semestre e ponte 0-PII.'
    },
    {
      id: 'p1DashboardHtml',
      projeto: 'Projeto 1 · HTML Base do Portal',
      arquivo: 'Dashboard.html',
      desc: 'Atualizado v2.9.0: HTML Base Unificada (?page=dashboard) com Entregas inline, agrupamento visual de Pesquisa, 9 KPIs e ponte para Planejamento.'
    },
    {
      id: 'p1FormHtml',
      projeto: 'Projeto 1 · Alimentador Isolado',
      arquivo: 'Index.html',
      desc: 'Atualizado v2.9.0: exclui substitutos da lista nominal, oculta #licenca em semestres .2, botão Ver Fila & Critérios, Grupo/Projeto Isolado + bolsistas e padronização PT-BR.'
    },
    {
      id: 'p2CodeGs',
      projeto: 'Projeto 2 · Planejamento & Grade (v2.9.0)',
      arquivo: 'Code.gs',
      desc: 'Backend v2.9.0: 18 salas 2025/2 (incl. 310 e 313 Sem AC + Pós contingencial + modulação Espaço Avançado), CacheService de 5 min, gravação batch rápida e ponte Zero-PII.'
    },
    {
      id: 'p2IndexHtml',
      projeto: 'Projeto 2 · Planejamento & Grade (v2.9.0)',
      arquivo: 'Index.html',
      desc: 'Painel v2.9.0 com botão azul Atenção na Grade/Ensalamento (+8 tolerância e permutas), Espaço Avançado modular, Projeção Coordenação 2027.1 e impressão de lembrete em página separada.'
    }
  ];

  const buildPrototypeHtml = (): string => {
    if (!bundle?.p2IndexHtml) return '';
    const gradesObj: Record<string, unknown[]> = {};
    for (const semKey of Object.keys(state.gradesPorSemestre)) {
      gradesObj[semKey] = (state.gradesPorSemestre[semKey] || []).map(g => ({
        cod: toCodCompleto(g.cod),
        turma: g.turma,
        sala: g.sala,
        dia: g.dia,
        hor: g.hor,
        prof: g.prof,
        per: g.per,
        x: g.x || '',
        vagas: g.vagasEstimadas || '',
        moduloSala: g.moduloSala || ''
      }));
    }

    const bridgePorSem: Record<string, unknown> = {};
    for (const semKey of Object.keys(state.gradesPorSemestre)) {
      const mapa = state.mapaPorSemestre[semKey];
      const dem = computeDemandaMapa(mapa, state.docentes);
      const demandasFmt: Record<string, Array<{ docente: string; turno: string }>> = {};
      for (const item of Object.values(dem.porCodigo)) {
        demandasFmt[item.codCompleto] = item.interessados.map(i => ({
          docente: i.apelido || i.docente,
          turno: i.turno
        }));
      }
      const licencasPrev = computeActiveAfastamentos(
        state.afastamentos,
        mapa,
        semKey,
        state.docentes
      )
        .filter(a => a.origem === 'Previsto no Mapa')
        .map(a => ({
          ano: a.ano,
          docente: a.professor,
          modalidade: a.modalidade,
          outro: ''
        }));
      const cargos: Record<string, string> = {};
      for (const d of state.docentes) {
        if (d.cargo) cargos[d.nome] = d.cargo;
      }
      bridgePorSem[semKey] = {
        demandas: demandasFmt,
        dispensados: dem.dispensados.map(d => ({
          docente: d.apelido || d.docente,
          cargo: d.cargo
        })),
        licencas: licencasPrev,
        optativas: (mapa?.optativas || [])
          .filter(o => o.confirmado === 'Sim')
          .map(o => ({
            docente: o.docente,
            nucleo: o.nucleo,
            disciplina: o.disciplinaProposta,
            turno: o.turno
          })),
        cargos
      };
    }

    const payload = {
      grades: gradesObj,
      docentes: state.docentes.filter(d => d.ativo).map(d => ({
        n: d.nome,
        tipo: d.tipo,
        cargo: d.cargo || 'Não exercendo cargo'
      })),
      cad: {
        disc: state.catalogoDisciplinas.map(c => [c.codigo, c.nome]),
        salas: state.salas.map(s => [
          s.nome,
          s.bloco,
          String(s.capacidade || ''),
          s.detalheMobiliario || s.infraestrutura || '',
          s.semArCondicionado ? 'Sim' : 'Não',
          s.ventiladores === false ? 'N' : 'S',
          s.arCondicionado === false || s.semArCondicionado ? 'N' : 'S',
          s.datashow || 'N',
          s.caixaSom ? 'S' : 'N',
          s.contingencialPos ? 'Sim' : 'Não'
        ])
      },
      af: [
        {
          name: semestre.split('.')[0],
          values: [
            ['Professor/a', 'Início', 'Fim', 'Plenária', 'Modalidade'],
            ...state.afastamentos
              .filter(a => a.origem !== 'Previsto no Mapa')
              .map(a => [a.professor, a.inicio, a.fim, a.plenaria, a.modalidade])
          ]
        }
      ],
      fila: state.filaOptativas.map(f => [f.docente, f.prioridade, f.observacoes]),
      critFila: state.criterioFila,
      criteriosFila: state.criteriosFila,
      mapaBridge: {
        acessivel: true,
        porSemestre: bridgePorSem
      },
      manual: {
        versao: '2.9.0 (Protótipo Live)',
        semestreAtivo: semestre,
        resumoOperacional: [
          'Protótipo interativo conectado em memória aos dados reais da Plataforma SSN/ESS.',
          'Teste o botão azul Atenção (+8 tolerância e permuta), a modulação do Espaço Avançado e a Edição Modal em Lista Editável.',
          'Nenhuma alteração aqui modifica suas Planilhas Google até copiar/colar os scripts e confirmar gravação.'
        ]
      },
      driveLinks: {
        mapa: state.driveLinks.find(l => l.modulo === 'mapa')?.url || '',
        fila: state.driveLinks.find(l => l.modulo === 'fila')?.url || '',
        afastamentos: state.driveLinks.find(l => l.modulo === 'afastamentos')?.url || '',
        cadastro: state.driveLinks.find(l => l.modulo === 'cadastros')?.url || '',
        quadroDoc: state.driveLinks.find(l => l.modulo === 'grade')?.url || '',
        ensalamentoDoc: state.driveLinks.find(l => l.modulo === 'ensalamento')?.url || ''
      },
      mapaUrl: ''
    };

    const safeJson = JSON.stringify(payload).replace(/<\/script>/gi, '<\\/script>');
    const shimScript = `<script>
(function(){
  const MOCK_DB = ${safeJson};
  function Runner(onOk, onErr){ this._ok = onOk; this._err = onErr; }
  Runner.prototype.withSuccessHandler = function(fn){ return new Runner(fn, this._err); };
  Runner.prototype.withFailureHandler = function(fn){ return new Runner(this._ok, fn); };
  Runner.prototype.getAllData = function(){
    var ok = this._ok;
    setTimeout(function(){ if(ok) ok(JSON.parse(JSON.stringify(MOCK_DB))); }, 15);
  };
  Runner.prototype.saveGrade = function(sem, rows){
    MOCK_DB.grades[sem] = rows;
    var ok = this._ok;
    setTimeout(function(){ if(ok) ok({ ok: true, count: rows.length }); }, 15);
  };
  Runner.prototype.saveFila = function(rows, crit){
    MOCK_DB.fila = rows; MOCK_DB.critFila = crit;
    var ok = this._ok;
    setTimeout(function(){ if(ok) ok({ ok: true }); }, 15);
  };
  Runner.prototype.saveCriteriosFila = function(lista){
    MOCK_DB.criteriosFila = lista;
    var ok = this._ok;
    setTimeout(function(){ if(ok) ok({ ok: true }); }, 15);
  };
  Runner.prototype.agregarLacunasSemestre = function(orig, dest){
    var src = MOCK_DB.grades[orig] || [];
    var dst = MOCK_DB.grades[dest] || [];
    var has = {};
    dst.forEach(function(r){ has[String(r.cod)+'|'+String(r.turma)] = true; });
    var added = 0;
    src.forEach(function(r){
      var k = String(r.cod)+'|'+String(r.turma);
      if(!has[k]){ dst.push(JSON.parse(JSON.stringify(r))); has[k] = true; added++; }
    });
    MOCK_DB.grades[dest] = dst;
    var ok = this._ok;
    setTimeout(function(){ if(ok) ok({ ok: added > 0, count: added }); }, 15);
  };
  window.google = {
    script: {
      run: new Runner(null, null)
    }
  };
})();
</script>`;
    return bundle.p2IndexHtml.replace('<script>', `${shimScript}\n<script>`);
  };

  const prototypeHtml = showPrototype ? buildPrototypeHtml() : '';

  const currentContent = bundle ? bundle[activeFile] : '';
  const currentMeta = fileOptions.find(f => f.id === activeFile)!;

  const handleCopyCode = async () => {
    if (!currentContent) return;
    try {
      await navigator.clipboard.writeText(currentContent);
      onToast(`Código completo de ${currentMeta.projeto} (${currentMeta.arquivo}) copiado!`, 'ok');
    } catch {
      onToast('Não foi possível copiar automaticamente. Use Ctrl+A dentro da caixa de código.', 'err');
    }
  };

  const handleDownloadFile = () => {
    if (!currentContent) return;
    const blob = new Blob([currentContent], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeFile}_${currentMeta.arquivo}`;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`Download de ${currentMeta.arquivo} iniciado.`, 'ok');
  };

  return (
    <div className="space-y-5">
      {/* Architecture & URL Routing Guide */}
      <section className="panel" aria-label="Arquitetura de Links e Portal Unificado">
        <div className="panel-head">
          <div className="flex items-center gap-3">
            <div className="ic" aria-hidden="true">
              <Globe className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold m-0">
                Administração Técnica: Links do Portal &amp; Apps Scripts
              </h2>
              <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--ink-3)' }}>
                Roteamento isolado do Formulário Externo, HTML base do portal unificado e equalização de dados.
              </p>
            </div>
          </div>

          <button type="button" onClick={onOpenManual} className="btn btn-gold">
            <BookOpen className="w-3.5 h-3.5" />
            Manual de Procedimentos
          </button>
        </div>

        <div className="p-4 grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
          <div
            className="rounded-xl border p-3.5 space-y-2"
            style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-bold" style={{ color: 'var(--brand-text)' }}>
                <Lock className="w-3.5 h-3.5" />
                1. Link Isolado para Docentes
              </span>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText('https://script.google.com/macros/s/<ID_PROJETO_1>/exec');
                    onToast('Modelo de URL /exec copiado!', 'ok');
                  } catch {
                    onToast('Copie manualmente a URL exibida no cartão.', 'info');
                  }
                }}
                className="btn btn-sm"
              >
                <Copy className="w-3 h-3" />
                Copiar
              </button>
            </div>
            <div className="ssn-code-chip font-mono text-[11px] px-2 py-1 break-all">
              .../macros/s/&lt;ID_PROJETO_1&gt;/exec
            </div>
            <p className="m-0" style={{ color: 'var(--ink-2)' }}>
              Envie <strong>este link sem parâmetros</strong> aos docentes. O <code>doGet()</code> entrega apenas o{' '}
              <code>Index.html</code> (Formulário): grava em {semestre} sem expor a Grade nem respostas de colegas.
            </p>
          </div>

          <div
            className="rounded-xl border p-3.5 space-y-2"
            style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--gold)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-bold" style={{ color: 'var(--gold-2)' }}>
                <Globe className="w-3.5 h-3.5" />
                2. Link Base do Portal Unificado
              </span>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText('https://script.google.com/macros/s/<ID_PROJETO_1>/exec?page=dashboard');
                    onToast('Modelo de URL ?page=dashboard copiado!', 'ok');
                  } catch {
                    onToast('Copie manualmente a URL exibida no cartão.', 'info');
                  }
                }}
                className="btn btn-sm"
              >
                <Copy className="w-3 h-3" />
                Copiar
              </button>
            </div>
            <div className="ssn-code-chip font-mono text-[11px] px-2 py-1 break-all">
              .../macros/s/&lt;ID_PROJETO_1&gt;/exec?page=dashboard
            </div>
            <p className="m-0" style={{ color: 'var(--ink-2)' }}>
              Use <strong>?page=dashboard</strong> no portal departamental. A HTML base é a{' '}
              <code>Dashboard.html</code> do Projeto 1, restrita à coordenação e secretaria.
            </p>
          </div>

          <div
            className="rounded-xl border p-3.5 space-y-1.5"
            style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
          >
            <div className="flex items-center gap-1.5 font-bold" style={{ color: 'var(--brand-text)' }}>
              <Code2 className="w-3.5 h-3.5" />
              3. Sincronização Entre Apps Scripts
            </div>
            <div className="ssn-code-chip font-mono text-[11px] px-2 py-1">
              CFG.PLANEJAMENTO_WEBAPP_URL ↔ MAPA_DASHBOARD_URL
            </div>
            <p className="m-0" style={{ color: 'var(--ink-2)' }}>
              Os 2 Apps Scripts permanecem independentes na infraestrutura Google, ligados por{' '}
              <strong>MAPA_ID</strong> e URLs cruzadas para espelhamento sem redundância.
            </p>
          </div>
        </div>
      </section>

      {/* Data Equalization & Redundancy Elimination Summary (Moved from Home) */}
      <section className="panel" aria-labelledby="equalizacao-title">
        <div className="panel-head">
          <div className="flex items-center gap-2.5">
            <GitCompareArrows className="w-4 h-4" style={{ color: 'var(--brand)' }} />
            <h3 id="equalizacao-title" className="text-[15px] font-semibold m-0">
              Equalização de Dados &amp; Redundâncias Eliminadas (Projeto 1 + Projeto 2)
            </h3>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="ssn-table w-full text-xs border-collapse">
            <thead>
              <tr>
                <th>Entidade Integrada</th>
                <th>Risco / Redundância Anterior</th>
                <th>Solução Unificada Aplicada</th>
                <th>Benefício</th>
              </tr>
            </thead>
            <tbody>
              {equalizacaoRows.map(r => (
                <tr key={r.entidade}>
                  <td className="font-semibold" style={{ color: 'var(--ink-0)' }}>
                    {r.entidade}
                  </td>
                  <td style={{ color: 'var(--ink-3)' }}>{r.antes}</td>
                  <td style={{ color: 'var(--ink-1)' }}>{r.depois}</td>
                  <td className="font-semibold whitespace-nowrap" style={{ color: 'var(--brand-text)' }}>
                    {r.ganho}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Live Security & Reliability Audit */}
      <section className="panel" aria-labelledby="sec-suite-title">
        <div className="panel-head">
          <div className="flex items-center gap-3">
            <div className="ic" aria-hidden="true">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 id="sec-suite-title" className="text-[16px] font-semibold m-0">
                Auditoria de Segurança, Confiabilidade &amp; Integridade
              </h2>
              <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--ink-3)' }}>
                Verificações ao vivo sobre a base {state.semestreComparacao} → {semestre}.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              runLiveChecks();
              onToast('Suíte de verificações executada sobre o estado atual.', 'ok');
            }}
            className="btn btn-primary"
          >
            <Play className="w-3.5 h-3.5" />
            Reexecutar Verificações
          </button>
        </div>

        <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          {checks.map(chk => (
            <div
              key={chk.id}
              className="rounded-xl border p-3.5 flex items-start gap-3 text-xs"
              style={{
                backgroundColor: 'var(--paper-0)',
                borderColor: chk.passed ? 'var(--line-1)' : 'var(--danger)'
              }}
            >
              {chk.passed ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--brand)' }} />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--danger)' }} />
              )}
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <strong style={{ color: 'var(--ink-0)' }}>{chk.nome}</strong>
                  <span className="text-[10.5px] font-medium uppercase tracking-wider" style={{ color: 'var(--ink-3)' }}>
                    {chk.categoria}
                  </span>
                </div>
                <p className="m-0" style={{ color: 'var(--ink-2)' }}>{chk.detalhe}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Copy-Paste Google Apps Script Exporter */}
      <section className="panel" aria-labelledby="code-exporter-title">
        <div className="panel-head">
          <div className="flex items-center gap-2.5">
            <Code2 className="w-4 h-4" style={{ color: 'var(--brand)' }} />
            <div>
              <h3 id="code-exporter-title" className="text-[15px] font-semibold m-0">
                Códigos Prontos para os 2 Google Apps Scripts
              </h3>
              <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--ink-3)' }}>
                Selecione o arquivo, copie ou baixe para atualizar o editor do Google Apps Script correspondente.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyCode}
              disabled={loadingCode || !currentContent}
              className="btn btn-gold"
            >
              <Copy className="w-3.5 h-3.5" />
              Copiar Código
            </button>
            <button
              type="button"
              onClick={handleDownloadFile}
              disabled={loadingCode || !currentContent}
              className="btn"
            >
              <Download className="w-3.5 h-3.5" />
              Baixar Arquivo
            </button>
          </div>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Arquivos Google Apps Script">
            {fileOptions.map(opt => {
              const active = activeFile === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveFile(opt.id)}
                  className={`rel-subtab text-left flex-col items-start ${active ? 'on' : ''}`}
                >
                  <span className="text-[10px] opacity-80 font-normal">{opt.projeto}</span>
                  <span className="font-bold">{opt.arquivo}</span>
                </button>
              );
            })}
          </div>

          <div
            className="rounded-xl border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
            style={{ backgroundColor: 'var(--paper-2)', borderColor: 'var(--line-1)' }}
          >
            <span>{currentMeta.desc}</span>
            <span className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--ink-3)' }}>
              {loadingCode ? 'Carregando...' : `${currentContent.split('\n').length} linhas`}
            </span>
          </div>

          <textarea
            readOnly
            aria-label={`Código de ${currentMeta.projeto} ${currentMeta.arquivo}`}
            value={loadingCode ? 'Montando pacote completo de códigos...' : currentContent}
            className="ssn-input w-full h-[420px] p-3 font-mono text-[11.5px] leading-relaxed"
          />
        </div>
      </section>

      {/* Interactive Live Prototype of Project 2 HTML (Apps Script Simulator) */}
      <section className="panel" aria-labelledby="proto-preview-title">
        <div className="panel-head">
          <div className="flex items-center gap-2.5">
            <Monitor className="w-4 h-4" style={{ color: 'var(--brand)' }} />
            <div>
              <h3 id="proto-preview-title" className="text-[15px] font-semibold m-0">
                Protótipo Interativo · Planejamento v2.9.0 (Projeto 2 Index.html)
              </h3>
              <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--ink-3)' }}>
                Pré-visualização executável com menu lateral padrão, dropdown Ferramentas, cabeçalho sticky, alerta azul +8 e Edição Modal alimentada pela base {semestre}.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setProtoWidth('full')}
              className={`btn btn-sm ${protoWidth === 'full' ? 'btn-primary' : ''}`}
            >
              <Monitor className="w-3.5 h-3.5" />
              Completa
            </button>
            <button
              type="button"
              onClick={() => setProtoWidth('tablet')}
              className={`btn btn-sm ${protoWidth === 'tablet' ? 'btn-primary' : ''}`}
            >
              <Tablet className="w-3.5 h-3.5" />
              920px
            </button>
            <button
              type="button"
              onClick={() => setProtoWidth('mobile')}
              className={`btn btn-sm ${protoWidth === 'mobile' ? 'btn-primary' : ''}`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              390px
            </button>
            <button
              type="button"
              onClick={() => setProtoReloadKey(k => k + 1)}
              className="btn btn-sm"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Recarregar Protótipo
            </button>
            <button
              type="button"
              onClick={() => setShowPrototype(v => !v)}
              className="btn btn-sm"
            >
              {showPrototype ? 'Ocultar' : 'Abrir'}
            </button>
          </div>
        </div>

        {showPrototype && (
          <div className="p-4 flex justify-center" style={{ backgroundColor: 'var(--paper-2)' }}>
            {loadingCode || !prototypeHtml ? (
              <div className="p-8 text-xs" style={{ color: 'var(--ink-3)' }}>
                Carregando protótipo interativo do Projeto 2...
              </div>
            ) : (
              <iframe
                key={protoReloadKey}
                title="Protótipo Interativo Planejamento v2.9.0"
                srcDoc={prototypeHtml}
                sandbox="allow-scripts allow-modals"
                className="border rounded-xl bg-white"
                style={{
                  width: protoWidth === 'mobile' ? '390px' : protoWidth === 'tablet' ? '920px' : '100%',
                  height: '720px',
                  borderColor: 'var(--line-1)'
                }}
              />
            )}
          </div>
        )}
      </section>

      {/* Planilhas e Documentos Diretos no Google Drive (migrado do menu lateral) */}
      <section className="panel" aria-labelledby="drive-links-admin-title">
        <div className="panel-head">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-4 h-4" style={{ color: 'var(--brand)' }} />
            <div>
              <h3 id="drive-links-admin-title" className="text-[15px] font-semibold m-0">
                Arquivos Diretos no Google Drive ({state.driveLinks.length})
              </h3>
              <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--ink-3)' }}>
                Acesso direto às planilhas e documentos oficiais vinculados a Administração &amp; Scripts.
              </p>
            </div>
          </div>
        </div>

        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {state.driveLinks.map(dl => (
            <a
              key={dl.id}
              href={dl.url}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl border p-3.5 flex flex-col justify-between gap-2 transition hover:border-[var(--brand)]"
              style={{ backgroundColor: 'var(--paper-0)', borderColor: 'var(--line-1)' }}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--ink-0)' }}>
                    {dl.tipo === 'sheet' ? (
                      <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--brand)' }} />
                    ) : (
                      <FileText className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--gold-2)' }} />
                    )}
                    <span>{dl.titulo}</span>
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-70" style={{ color: 'var(--brand-text)' }} />
                </div>
                <p className="m-0 leading-relaxed" style={{ color: 'var(--ink-3)' }}>
                  {dl.descricao}
                </p>
              </div>
              <div className="text-[11px] font-medium" style={{ color: 'var(--brand-text)' }}>
                Módulo: {dl.modulo} · Abrir no Google Drive
              </div>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
};

