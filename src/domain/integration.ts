import {
  CARGOS_COM_ESPECIFICACAO,
  CARGOS_PRO_REITORIA,
  CARGOS_SEM_CHEFIA,
  chaveNormalizada,
  emailInstitucionalValido,
  encontrarDocenteCanonico,
  formatarNomeProprioPt,
  formatarTextoPadraoPt,
  formatCargoCompleto,
  gerarCodigoTurmaOptativa,
  getApelidoDocente,
  isDisciplinaOcultaTcc,
  limparTexto,
  normSemestre,
  parsePtBrDate,
  redactSensitiveFields,
  sanitizeCsvCell,
  similaridadeNomes,
  sortRecords,
  toCodCompleto,
  toCodCurto
} from './normalization';
import type {
  AfastamentoRow,
  AlertaMapa,
  AlocacaoGrade,
  AuditEntry,
  DisciplinaCatalogo,
  DisciplinaEscolhaRegistro,
  DocenteUnificado,
  DossieAnualRegistro,
  ExtensaoRegistro,
  FilaOptativaItem,
  FormFeederPayload,
  HistoricoSemestreSnapshot,
  IdentificacaoRegistro,
  LicencaRegistro,
  MapaSemestreData,
  OptativaInteresseRegistro,
  OrientacaoRegistro,
  PesquisaRegistro,
  ProjecaoDisciplinaCurso,
  RegraCH,
  SalaCadastro,
  SugestaoRegistro,
  UnifiedPlatformState
} from './types';

export interface FormValidationResult {
  ok: boolean;
  errors: string[];
  semestreNormalizado: string;
  nomeCanonico: string;
}

export function validateFormSubmission(
  payload: FormFeederPayload,
  docentes: DocenteUnificado[],
  options: { enforceDeadline?: boolean } = {}
): FormValidationResult {
  const errors: string[] = [];

  if (options.enforceDeadline) {
    errors.push('O prazo oficial de envio deste semestre está encerrado.');
  }

  const sem = normSemestre(payload.semestre);
  if (!sem || !/^\d{4}\.[12]$/.test(sem)) {
    errors.push('Semestre inválido (esperado formato YYYY.1 ou YYYY.2).');
  }

  const email = limparTexto(payload.identificacao?.email, 160).toLowerCase();
  if (!emailInstitucionalValido(email)) {
    errors.push('É obrigatório utilizar um e-mail institucional (@uff.br ou @id.uff.br).');
  }

  const selNome = limparTexto(payload.identificacao?.nome, 140);
  const rawNome =
    selNome === 'OUTRO_SUBSTITUTO' || selNome === 'Substituto' || selNome === 'Novo docente'
      ? limparTexto(payload.identificacao.substNome, 140)
      : selNome;

  if (!rawNome || rawNome.length < 4) {
    errors.push('Nome completo do(a) docente é obrigatório.');
  }

  const cargo = limparTexto(payload.identificacao?.cargo, 140);
  if (!cargo) {
    errors.push('Selecione sua condição/cargo administrativo.');
  }

  const cargoFuncao = limparTexto(payload.identificacao?.cargoFuncao, 80);
  if (CARGOS_PRO_REITORIA.includes(cargo) && !cargoFuncao) {
    errors.push('Selecione o Cargo/Função exercido na Pró-Reitoria.');
  }

  const cargoOutro = limparTexto(payload.identificacao?.cargoOutro, 40);
  if (
    payload.identificacao?.cargoOutro &&
    payload.identificacao.cargoOutro.trim().length > 40
  ) {
    errors.push('Especificação de outro cargo deve ter no máximo 40 caracteres.');
  }

  if (CARGOS_COM_ESPECIFICACAO.includes(cargo) && !cargoOutro) {
    errors.push('Informe a especificação do cargo selecionado.');
  }

  const licOutro = limparTexto(payload.licenca?.outro, 20);
  if (payload.licenca?.outro && payload.licenca.outro.trim().length > 20) {
    errors.push('Especificação da licença ("Outro") deve ter no máximo 20 caracteres.');
  }

  const exerceChefia = !CARGOS_SEM_CHEFIA.includes(cargo);
  const temLicencaProxSem = payload.identificacao?.licencaProxSem === 'Sim';
  const dispensaMotivo =
    payload.disciplinasDispensaMotivo || (exerceChefia ? 'chefia' : temLicencaProxSem ? 'licenca' : '');
  if (payload.disciplinasDispensado) {
    if (dispensaMotivo === 'licenca' && !temLicencaProxSem) {
      errors.push('Dispensa por licença exige informar licença no próximo semestre.');
    } else if (dispensaMotivo !== 'licenca' && !exerceChefia && !temLicencaProxSem) {
      errors.push('Dispensa de disciplinas exige cargo administrativo/chefia ou licença no próximo semestre.');
    }
  }

  const escolhidas = (payload.disciplinasGraduacao || []).filter(
    d =>
      limparTexto(d.codigo, 30) &&
      limparTexto(d.turno, 30) &&
      !isDisciplinaOcultaTcc(d.codigo)
  );
  if (!payload.disciplinasDispensado && escolhidas.length < 4) {
    errors.push('Indique ao menos 4 disciplinas/turnos de preferência (ou marque dispensa por cargo/licença).');
  }

  for (const p of payload.pesquisa || []) {
    if (p.tipoBolsa && p.tipoBolsa.trim().length > 50) {
      errors.push('Descrição de tipo de bolsa de pesquisa excede 50 caracteres.');
    }
    if (p.nomesBolsistas && p.nomesBolsistas.trim().length > 100) {
      errors.push('Nomes dos(as) bolsistas de pesquisa excedem 100 caracteres.');
    }
  }
  for (const ex of payload.extensao || []) {
    if (ex.tipoBolsa && ex.tipoBolsa.trim().length > 50) {
      errors.push('Descrição de tipo de bolsa de extensão excede 50 caracteres.');
    }
  }

  const match = encontrarDocenteCanonico(rawNome, docentes);
  const nomeCanonico = match ? match.nome : rawNome.toUpperCase();

  return {
    ok: errors.length === 0,
    errors,
    semestreNormalizado: sem || payload.semestre,
    nomeCanonico
  };
}

function nowFormatted(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/**
 * Applies a validated external form feeder payload into the unified state:
 * - Replaces prior records of that faculty member in the target semester (SUBSTITUIR_ENVIO_ANTERIOR)
 * - Strips PII (never stores raw SIAPE, Email, CRESS in state)
 * - Auto-equalizes Docente cargo & new substitute registration into the single canonical catalog
 * - Appends a trace entry to auditoria
 */
export function applyFeederSubmission(
  state: UnifiedPlatformState,
  payload: FormFeederPayload,
  options: { enforceDeadline?: boolean } = {}
): { state: UnifiedPlatformState; validation: FormValidationResult } {
  const validation = validateFormSubmission(payload, state.docentes, options);
  if (!validation.ok) {
    return { state, validation };
  }

  const sem = validation.semestreNormalizado;
  const ts = nowFormatted();
  const nomeDocente = validation.nomeCanonico;
  const keyDoc = chaveNormalizada(nomeDocente);
  const isSubstituto =
    payload.identificacao.nome === 'OUTRO_SUBSTITUTO' || payload.identificacao.nome === 'Substituto';

  // Ensure canonical docente exists and sync cargo
  const cargoFinal = limparTexto(payload.identificacao.cargo, 140);
  const cargoNorm = CARGOS_SEM_CHEFIA.includes(cargoFinal) ? '' : cargoFinal;
  let docentesAtualizados = [...state.docentes];
  const idxDoc = docentesAtualizados.findIndex(d => chaveNormalizada(d.nome) === keyDoc);

  if (idxDoc >= 0) {
    const prev = docentesAtualizados[idxDoc];
    docentesAtualizados[idxDoc] = {
      ...prev,
      nivel: limparTexto(payload.identificacao.nivel, 60) || prev.nivel,
      cargo: cargoNorm || prev.cargo,
      temEmailCadastrado: true
    };
  } else {
    docentesAtualizados = [
      ...docentesAtualizados,
      {
        id: 'doc-' + keyDoc,
        nome: nomeDocente,
        apelido: getApelidoDocente(nomeDocente),
        nivel: limparTexto(payload.identificacao.nivel, 60) || 'Adjunto I',
        tipo: isSubstituto ? 'Substituto' : 'Docente',
        ativo: true,
        confirmado: false,
        cargo: cargoNorm,
        chMax: '',
        temEmailCadastrado: true
      }
    ];
  }

  const prevMapa: MapaSemestreData = state.mapaPorSemestre[sem] || {
    identificacao: [],
    disciplinas: [],
    optativas: [],
    orientacao: [],
    pesquisa: [],
    extensao: [],
    licencas: [],
    sugestoes: [],
    validacoes: []
  };

  const notThisDoc = <T extends { docente: string }>(arr: T[]) =>
    arr.filter(item => chaveNormalizada(item.docente) !== keyDoc);

  const licProxSem =
    payload.identificacao.licencaProxSem === 'Sim' || payload.identificacao.licencaProxSem === 'Não'
      ? payload.identificacao.licencaProxSem
      : undefined;

  const newIdent: IdentificacaoRegistro = {
    id: `id-${Date.now()}`,
    semestre: sem,
    timestamp: ts,
    docente: nomeDocente,
    nivel: limparTexto(payload.identificacao.nivel, 80) || 'Adjunto',
    cargo: cargoFinal,
    cargoOutro: formatarTextoPadraoPt(payload.identificacao.cargoOutro, 40) || undefined,
    cargoFuncao: limparTexto(payload.identificacao.cargoFuncao, 80) || undefined,
    licencaProxSem: licProxSem,
    dispensadoChefia: Boolean(payload.disciplinasDispensado)
  };

  const motivoDispensa: 'chefia' | 'licenca' | '' = payload.disciplinasDispensado
    ? payload.disciplinasDispensaMotivo ||
      (CARGOS_SEM_CHEFIA.includes(cargoFinal) && licProxSem === 'Sim' ? 'licenca' : 'chefia')
    : '';

  const newDisciplinas: DisciplinaEscolhaRegistro[] = payload.disciplinasDispensado
    ? [
        {
          id: `disc-${Date.now()}-disp`,
          semestre: sem,
          timestamp: ts,
          docente: nomeDocente,
          codDisciplina: 'DISPENSADO',
          disciplina:
            motivoDispensa === 'licenca'
              ? 'Dispensado por licença (próximo semestre)'
              : `Dispensado por cargo de chefia (${formatCargoCompleto(
                  cargoFinal,
                  payload.identificacao.cargoFuncao,
                  formatarTextoPadraoPt(payload.identificacao.cargoOutro, 40)
                )})`,
          turno: '—',
          dispensaMotivo: motivoDispensa
        }
      ]
    : (payload.disciplinasGraduacao || [])
        .filter(d => !isDisciplinaOcultaTcc(d.codigo))
        .map((d, idx) => ({
          id: `disc-${Date.now()}-${idx}`,
          semestre: sem,
          timestamp: ts,
          docente: nomeDocente,
          codDisciplina: toCodCompleto(d.codigo),
          disciplina: limparTexto(d.nome, 160),
          turno: d.turno,
          diasPreferenciais: Array.isArray(d.diasPreferenciais) ? d.diasPreferenciais.slice(0, 5) : undefined,
          criterioComissao: Boolean(d.criterioComissao)
        }));

  const hasOpt =
    payload.optativas &&
    (payload.optativas.nucleo || payload.optativas.disciplina || payload.optativas.confirmado);

  const newOptativas = hasOpt
    ? [
        ...notThisDoc(prevMapa.optativas),
        {
          id: `op-${Date.now()}`,
          semestre: sem,
          timestamp: ts,
          docente: nomeDocente,
          nucleo: limparTexto(payload.optativas.nucleo, 120) || 'Não tenho interesse.',
          outro: formatarTextoPadraoPt(payload.optativas.outro, 80) || undefined,
          disciplinaProposta: formatarNomeProprioPt(payload.optativas.disciplina, 180),
          turno: limparTexto(payload.optativas.turno, 80),
          turnoHoraPref: limparTexto(payload.optativas.turnoHoraPref, 80) || undefined,
          diasSemana: Array.isArray(payload.optativas.diasSemana) ? payload.optativas.diasSemana.slice(0, 6) : undefined,
          confirmado: payload.optativas.confirmado ? ('Sim' as const) : ('Não' as const)
        }
      ]
    : notThisDoc(prevMapa.optativas);

  const optSolicitada = Boolean(
    hasOpt &&
      payload.optativas?.confirmado &&
      payload.optativas?.nucleo &&
      !/não tenho interesse|nao tenho interesse/i.test(payload.optativas.nucleo)
  );
  const discMapaOpt = formatarNomeProprioPt(
    payload.optativas?.disciplina || payload.optativas?.outro || payload.optativas?.nucleo || '',
    160
  );
  const turnoMapaOpt =
    limparTexto(payload.optativas?.turno || payload.optativas?.turnoHoraPref || '', 80) || 'A definir';

  const newOrientacao: OrientacaoRegistro = {
    id: `or-${Date.now()}`,
    semestre: sem,
    timestamp: ts,
    docente: nomeDocente,
    vagasProximoPeriodo: limparTexto(payload.orientacao?.possibilidades, 40) || '0',
    justificativa: formatarTextoPadraoPt(payload.orientacao?.justificativa, 400),
    orientandosAtuais: limparTexto(payload.orientacao?.orientandosAtual, 40) || '0',
    temas: (payload.orientacao?.temasInteresse || []).map(t => formatarTextoPadraoPt(t, 60)).filter(Boolean).join(' | '),
    orientandosPosGraduacao: limparTexto(payload.orientacao?.orientandosPosAtual, 40) || '0'
  };

  const newPesquisas: PesquisaRegistro[] = (payload.pesquisa || [])
    .filter(p => limparTexto(p.nucleo, 160))
    .map((p, idx) => ({
      id: `pq-${Date.now()}-${idx}`,
      semestre: sem,
      timestamp: ts,
      docente: nomeDocente,
      tipoPesquisa: p.tipoPesquisa === 'Projeto Isolado' ? 'Projeto Isolado' : 'Grupo',
      nucleoGrupo: formatarNomeProprioPt(p.nucleo, 180),
      pesquisadores: limparTexto(p.pesquisadores, 250),
      docentesExternos: formatarNomeProprioPt(p.docentesExternos, 200),
      linhasPesquisa: formatarTextoPadraoPt(p.linhas, 300),
      possuiBolsistas: limparTexto(p.possuiBolsistas, 20) || 'Não',
      tipoBolsa: formatarTextoPadraoPt(p.tipoBolsa, 50),
      qtdBolsistas: limparTexto(p.qtdBolsistas, 20),
      nomesBolsistas: formatarNomeProprioPt(p.nomesBolsistas, 100),
      possuiNaoBolsistas: limparTexto(p.possuiNaoBolsistas, 20) || '',
      qtdNaoBolsistas: limparTexto(p.qtdNaoBolsistas, 20)
    }));

  const newExtensoes: ExtensaoRegistro[] = (payload.extensao || [])
    .filter(e => limparTexto(e.titulo, 180))
    .map((e, idx) => ({
      id: `ex-${Date.now()}-${idx}`,
      semestre: sem,
      timestamp: ts,
      docente: nomeDocente,
      tipo:
        e.tipo === 'Curso' || e.tipo === 'Programa' || e.tipo === 'Projeto'
          ? e.tipo
          : 'Projeto',
      tituloAcao: formatarNomeProprioPt(e.titulo, 200),
      coordenacao: (e.coordenacao || []).map(c => limparTexto(c, 120)).join('; '),
      periodoAcao: limparTexto(e.periodo, 60) || sem,
      docentesExternos: formatarNomeProprioPt(e.docentesExternos, 200),
      possuiBolsistas: limparTexto(e.possuiBolsistas, 20) || 'Não',
      tipoBolsa: formatarTextoPadraoPt(e.tipoBolsa, 50)
    }));

  const isSemestre2 = sem.endsWith('.2');
  const rawLicResp = limparTexto(payload.licenca?.resposta, 160);
  const newLicencas: LicencaRegistro[] =
    rawLicResp && !(isSemestre2 && !rawLicResp)
      ? [
          ...notThisDoc(prevMapa.licencas),
          {
            id: `lc-${Date.now()}`,
            semestre: sem,
            timestamp: ts,
            docente: nomeDocente,
            modalidade: rawLicResp,
            ano: String(payload.licenca.ano || new Date().getFullYear() + 1),
            especificacaoOutro: formatarTextoPadraoPt(payload.licenca.outro, 20)
          }
        ]
      : notThisDoc(prevMapa.licencas);

  const sugTxt = formatarTextoPadraoPt(payload.sugestoes, 600);
  const newSugestoes: SugestaoRegistro[] = sugTxt
    ? [
        ...notThisDoc(prevMapa.sugestoes),
        {
          id: `sg-${Date.now()}`,
          semestre: sem,
          timestamp: ts,
          docente: nomeDocente,
          sugestao: sugTxt
        }
      ]
    : notThisDoc(prevMapa.sugestoes);

  const nextMapa: MapaSemestreData = {
    identificacao: [...notThisDoc(prevMapa.identificacao), newIdent],
    disciplinas: [...notThisDoc(prevMapa.disciplinas), ...newDisciplinas],
    optativas: newOptativas,
    orientacao: [...notThisDoc(prevMapa.orientacao), newOrientacao],
    pesquisa: [...notThisDoc(prevMapa.pesquisa), ...newPesquisas],
    extensao: [...notThisDoc(prevMapa.extensao), ...newExtensoes],
    licencas: newLicencas,
    sugestoes: newSugestoes,
    validacoes: prevMapa.validacoes
  };

  // Real-time synchronization: Formulário Externo -> Fila de Optativas
  let nextFila = state.filaOptativas;
  let filaStatusMsg = '';
  if (optSolicitada) {
    const semYear = sem.split('.')[0];
    const hasLeaveFromForm = newLicencas.some(
      l =>
        chaveNormalizada(l.docente) === keyDoc &&
        !/^não tenho|^nao tenho/i.test(l.modalidade) &&
        String(l.ano).trim() === semYear
    );
    const hasActiveAfast =
      hasLeaveFromForm ||
      state.afastamentos.some(af => {
        const can = encontrarDocenteCanonico(af.professor, docentesAtualizados);
        const same = (can && chaveNormalizada(can.nome) === keyDoc) || chaveNormalizada(af.professor) === keyDoc;
        return same && isAfastamentoAtivoNoSemestre(af, sem);
      });

    const idxFila = nextFila.findIndex(f => {
      const can = encontrarDocenteCanonico(f.docente, docentesAtualizados);
      return (
        chaveNormalizada(f.docente) === keyDoc ||
        (can && chaveNormalizada(can.nome) === keyDoc)
      );
    });

    if (idxFila >= 0) {
      nextFila = nextFila.map((item, idx) =>
        idx === idxFila
          ? {
              ...item,
              solicitadoNoMapa: true,
              disciplinaMapa: discMapaOpt,
              turnoMapa: turnoMapaOpt,
              observacoes: item.observacoes || `Confirmado via Formulário ${sem}`,
              statusFila: hasActiveAfast ? 'afastamento' : item.statusFila
            }
          : item
      );
      filaStatusMsg = ' · Fila de Optativas confirmada';
    } else {
      const appended: FilaOptativaItem = {
        id: `fila-${keyDoc}-${Date.now()}`,
        posicao: nextFila.length + 1,
        docente: nomeDocente,
        prioridade: `Solicitação via Formulário (${sem})`,
        observacoes: discMapaOpt ? `Proposta: ${discMapaOpt}` : 'Solicitado via Formulário Externo',
        statusFila: hasActiveAfast ? 'afastamento' : 'apto',
        solicitadoNoMapa: true,
        disciplinaMapa: discMapaOpt,
        turnoMapa: turnoMapaOpt
      };
      nextFila = [...nextFila, appended].map((it, idx) => ({ ...it, posicao: idx + 1 }));
      filaStatusMsg = ` · Alocado na Fila de Optativas (#${nextFila.length})`;
    }
  }

  const auditEntry: AuditEntry = {
    id: `aud-${Date.now()}`,
    timestamp: ts,
    usuario: 'alimentador-externo@id.uff.br',
    aba: `Mapa ${sem}`,
    campo: `Envio ${nomeDocente}`,
    antigo: prevMapa.identificacao.some(i => chaveNormalizada(i.docente) === keyDoc)
      ? 'Envio anterior substituído'
      : 'Sem envio anterior',
    novo: `${newDisciplinas.length} escolha(s) · PII descartada na entrada${filaStatusMsg}`,
    operacao: 'replace'
  };

  const semList = state.semestresDisponiveis.includes(sem)
    ? state.semestresDisponiveis
    : [sem, ...state.semestresDisponiveis];

  return {
    validation,
    state: {
      ...state,
      semestresDisponiveis: semList,
      docentes: docentesAtualizados,
      filaOptativas: nextFila,
      mapaPorSemestre: {
        ...state.mapaPorSemestre,
        [sem]: nextMapa
      },
      auditoria: [auditEntry, ...state.auditoria].slice(0, 100)
    }
  };
}

export interface DemandaDisciplinaItem {
  codCurto: string;
  codCompleto: string;
  nomeDisciplina: string;
  interessados: Array<{
    docente: string;
    apelido: string;
    turno: string;
  }>;
}

export interface DemandaMapaSummary {
  porCodigo: Record<string, DemandaDisciplinaItem>;
  dispensados: Array<{ docente: string; apelido: string; cargo: string }>;
  concorrencias: DemandaDisciplinaItem[];
}

export function computeDemandaMapa(
  mapa: MapaSemestreData | undefined,
  docentes: DocenteUnificado[]
): DemandaMapaSummary {
  const porCodigo: Record<string, DemandaDisciplinaItem> = {};
  const dispensados: Array<{ docente: string; apelido: string; cargo: string }> = [];

  if (!mapa) {
    return { porCodigo, dispensados, concorrencias: [] };
  }

  for (const reg of mapa.disciplinas) {
    const codCompleto = toCodCompleto(reg.codDisciplina);
    const codCurto = toCodCurto(codCompleto);
    const matchDoc = encontrarDocenteCanonico(reg.docente, docentes);
    const apelido = matchDoc ? matchDoc.apelido : getApelidoDocente(reg.docente);

    if (codCompleto === 'DISPENSADO') {
      const ident = mapa.identificacao.find(
        i => chaveNormalizada(i.docente) === chaveNormalizada(reg.docente)
      );
      dispensados.push({
        docente: reg.docente,
        apelido,
        cargo: ident?.cargo || matchDoc?.cargo || 'Chefia'
      });
      continue;
    }

    if (!porCodigo[codCurto]) {
      porCodigo[codCurto] = {
        codCurto,
        codCompleto,
        nomeDisciplina: reg.disciplina,
        interessados: []
      };
    }

    porCodigo[codCurto].interessados.push({
      docente: reg.docente,
      apelido,
      turno: reg.turno || '—'
    });
  }

  const concorrencias = Object.values(porCodigo).filter(item => item.interessados.length >= 2);
  return { porCodigo, dispensados, concorrencias };
}

function parseRangeMinutes(hor: string): [number, number] | null {
  const m = String(hor || '').match(/^(\d{1,2})\s*-\s*(\d{1,2})$/);
  if (!m) return null;
  return [Number(m[1]) * 60, Number(m[2]) * 60];
}

function hoursOverlap(h1: string, h2: string): boolean {
  if (!h1 || !h2) return false;
  if (h1 === h2) return true;
  const r1 = parseRangeMinutes(h1);
  const r2 = parseRangeMinutes(h2);
  if (!r1 || !r2) return false;
  return r1[0] < r2[1] && r2[0] < r1[1];
}

export function duracaoHoras(hor: string): number {
  const r = parseRangeMinutes(hor);
  if (!r) return 4;
  return Math.max(0, (r[1] - r[0]) / 60);
}

export interface GradeConflictDetail {
  id: number;
  motivo: string;
}

export function computeGradeConflicts(
  grade: AlocacaoGrade[],
  docentes: DocenteUnificado[]
): Map<number, GradeConflictDetail[]> {
  const map = new Map<number, GradeConflictDetail[]>();

  const pushConflict = (id: number, motivo: string) => {
    const prev = map.get(id) || [];
    if (!prev.some(p => p.motivo === motivo)) {
      map.set(id, [...prev, { id, motivo }]);
    }
  };

  for (let i = 0; i < grade.length; i++) {
    for (let j = i + 1; j < grade.length; j++) {
      const a = grade[i];
      const b = grade[j];
      if (a.dia !== b.dia || !hoursOverlap(a.hor, b.hor)) continue;

      if (a.sala && b.sala && chaveNormalizada(a.sala) === chaveNormalizada(b.sala)) {
        pushConflict(a.id, `Choque de sala (${a.sala}) com ${b.cod} ${b.turma}`);
        pushConflict(b.id, `Choque de sala (${b.sala}) com ${a.cod} ${a.turma}`);
      }

      if (a.prof && b.prof) {
        const profsA = a.prof.split('/').map(p => p.trim()).filter(Boolean);
        const profsB = b.prof.split('/').map(p => p.trim()).filter(Boolean);

        for (const pa of profsA) {
          const canA = encontrarDocenteCanonico(pa, docentes)?.id || chaveNormalizada(pa);
          for (const pb of profsB) {
            const canB = encontrarDocenteCanonico(pb, docentes)?.id || chaveNormalizada(pb);
            if (canA && canA === canB) {
              pushConflict(a.id, `Docente em dois locais (${pa}) com ${b.cod} ${b.turma}`);
              pushConflict(b.id, `Docente em dois locais (${pb}) com ${a.cod} ${a.turma}`);
            }
          }
        }
      }

      // Sugestão 3: choque entre disciplinas obrigatórias distintas do mesmo período curricular e turno
      const perA = String(a.per || '').trim().toUpperCase();
      const perB = String(b.per || '').trim().toUpperCase();
      const codA = toCodCurto(a.cod);
      const codB = toCodCurto(b.cod);
      if (
        /^\d{1,2}[VN]$/.test(perA) &&
        perA === perB &&
        codA &&
        codB &&
        codA !== 'EV' &&
        codB !== 'EV' &&
        codA !== codB
      ) {
        pushConflict(a.id, `Choque no mesmo período (${perA}) com ${toCodCompleto(b.cod)} ${b.turma}`);
        pushConflict(b.id, `Choque no mesmo período (${perB}) com ${toCodCompleto(a.cod)} ${a.turma}`);
      }
    }
  }

  return map;
}

export interface DocenteCargaSummary {
  docente: DocenteUnificado;
  horas: number;
  limiteCH: number;
  turmas: AlocacaoGrade[];
  overLimit: boolean;
}

export function resolveMaxCH(
  docente: DocenteUnificado,
  regrasCH: RegraCH[],
  padraoCH: string
): number {
  if (docente.chMax && !Number.isNaN(Number(docente.chMax))) {
    return Number(docente.chMax);
  }
  if (docente.cargo) {
    const regra = regrasCH.find(
      r => chaveNormalizada(r.cargo) === chaveNormalizada(docente.cargo)
    );
    if (regra && !Number.isNaN(Number(regra.chMax))) {
      return Number(regra.chMax);
    }
  }
  return Number(padraoCH) || 12;
}

export function computeHorasDocente(
  grade: AlocacaoGrade[],
  docentes: DocenteUnificado[],
  regrasCH: RegraCH[],
  padraoCH: string,
  ocultos: string[] = []
): DocenteCargaSummary[] {
  const ocultosSet = new Set(ocultos.map(o => chaveNormalizada(o)));
  const turmasPorId = new Map<string, AlocacaoGrade[]>();

  for (const row of grade) {
    if (!row.prof) continue;
    const partes = row.prof.split('/').map(s => s.trim()).filter(Boolean);
    for (const p of partes) {
      const match = encontrarDocenteCanonico(p, docentes);
      const key = match ? match.id : 'unmatched-' + chaveNormalizada(p);
      const list = turmasPorId.get(key) || [];
      list.push(row);
      turmasPorId.set(key, list);
    }
  }

  const list = docentes
    .filter(d => d.ativo && !ocultosSet.has(chaveNormalizada(d.nome)))
    .map(docente => {
      const turmas = turmasPorId.get(docente.id) || [];
      const horas = turmas.reduce((acc, t) => acc + duracaoHoras(t.hor), 0);
      const limiteCH = resolveMaxCH(docente, regrasCH, padraoCH);
      return {
        docente,
        horas,
        limiteCH,
        turmas,
        overLimit: horas > limiteCH
      };
    });

  return sortRecords(list, item => item.docente.apelido, 'asc');
}

export function computeActiveAfastamentos(
  afastamentos: AfastamentoRow[],
  mapa: MapaSemestreData | undefined,
  semestre: string,
  docentes: DocenteUnificado[]
): AfastamentoRow[] {
  const anoSem = semestre.split('.')[0];
  const baseRows = afastamentos.map(a => ({
    ...a,
    origem: a.origem || ('Planilha Afastamentos' as const)
  }));

  if (!mapa) return baseRows;

  const existingKeys = new Set(
    baseRows
      .filter(a => String(a.ano) === anoSem)
      .map(a => {
        const canon = encontrarDocenteCanonico(a.professor, docentes);
        return canon ? canon.id : chaveNormalizada(a.professor);
      })
  );

  const previstos: AfastamentoRow[] = [];
  for (const lic of mapa.licencas) {
    const mod = lic.modalidade || '';
    if (/^não tenho|^nao tenho/i.test(mod)) continue;
    const canon = encontrarDocenteCanonico(lic.docente, docentes);
    const idKey = canon ? canon.id : chaveNormalizada(lic.docente);
    const alreadyExists = existingKeys.has(idKey) && String(lic.ano) === anoSem;
    if (!alreadyExists) {
      previstos.push({
        id: `prev-${lic.id}`,
        ano: lic.ano || anoSem,
        professor: canon ? canon.apelido : getApelidoDocente(lic.docente),
        inicio: 'Previsto',
        fim: 'Previsto',
        plenaria: 'Via Mapa de Produção',
        modalidade: lic.especificacaoOutro ? `${mod} (${lic.especificacaoOutro})` : mod,
        origem: 'Previsto no Mapa'
      });
    }
  }

  return [...previstos, ...baseRows].sort((a, b) => {
    const ya = Number(String(a.ano || '').replace(/\D/g, '')) || 0;
    const yb = Number(String(b.ano || '').replace(/\D/g, '')) || 0;
    if (yb !== ya) return yb - ya;
    return String(a.professor || '').localeCompare(String(b.professor || ''), 'pt-BR');
  });
}

/**
 * Checks whether an Afastamento/Licença row is active during a given academic semester (e.g. '2026.2', '2027.1').
 * Sem 1 covers Jan 1 – Jul 31; Sem 2 covers Aug 1 – Dec 31.
 * If start/end dates are missing ("Previsto" / blank), falls back to matching `af.ano === sem.split('.')[0]`.
 */
export function isAfastamentoAtivoNoSemestre(af: AfastamentoRow, semestre: string): boolean {
  const m = String(semestre || '').match(/^(\d{4})\.([12])$/);
  if (!m) return false;
  const year = Number(m[1]);
  const term = Number(m[2]);
  const semStart = term === 1 ? new Date(year, 0, 1) : new Date(year, 7, 1);
  const semEnd = term === 1 ? new Date(year, 6, 31, 23, 59, 59) : new Date(year, 11, 31, 23, 59, 59);

  const dIni = parsePtBrDate(af.inicio);
  const dFim = parsePtBrDate(af.fim);

  if (dIni && dFim) {
    return dIni.getTime() <= semEnd.getTime() && dFim.getTime() >= semStart.getTime();
  }
  if (dIni) {
    return dIni.getTime() <= semEnd.getTime() && String(af.ano) === String(year);
  }
  return String(af.ano).trim() === String(year);
}

/**
 * Computes which Fila de Optativas items fall within the silent semester offer quota (e.g. 5..12),
 * skipping suspended/pending items without exposing threshold cutoffs in UI copy.
 */
export function computeOptativasSimulacaoOculta(
  fila: FilaOptativaItem[],
  limite: number
): Set<string> {
  const safeLimit = Math.max(0, Math.floor(limite));
  const selected = new Set<string>();
  let count = 0;
  for (const item of fila) {
    if (count >= safeLimit) break;
    if (
      item.statusFila === 'afastamento' ||
      item.statusFila === 'verificar' ||
      item.statusFila === 'fora_fila'
    ) {
      continue;
    }
    selected.add(item.id);
    count++;
  }
  return selected;
}

/**
 * Pure helper to move a faculty member up/down or remove them in Fila de Optativas,
 * renumbering `posicao` cleanly from 1..N.
 */
export function reorderFilaOptativas(
  fila: FilaOptativaItem[],
  id: string,
  action: 'up' | 'down' | 'remove'
): FilaOptativaItem[] {
  const list = fila.map(item => ({ ...item }));
  const idx = list.findIndex(item => item.id === id);
  if (idx < 0) return list;

  if (action === 'remove') {
    list.splice(idx, 1);
  } else if (action === 'up' && idx > 0) {
    const tmp = list[idx - 1];
    list[idx - 1] = list[idx];
    list[idx] = tmp;
  } else if (action === 'down' && idx < list.length - 1) {
    const tmp = list[idx + 1];
    list[idx + 1] = list[idx];
    list[idx] = tmp;
  }

  return list.map((item, i) => ({
    ...item,
    posicao: i + 1
  }));
}

export function computeFilaCrossCheck(
  fila: FilaOptativaItem[],
  grade: AlocacaoGrade[],
  mapa: MapaSemestreData | undefined,
  docentes: DocenteUnificado[]
): FilaOptativaItem[] {
  const opProfs = new Set<string>();
  for (const g of grade) {
    if (g.per === 'OP' && g.prof) {
      g.prof
        .split('/')
        .map(s => s.trim())
        .filter(Boolean)
        .forEach(p => {
          const canon = encontrarDocenteCanonico(p, docentes);
          opProfs.add(canon ? canon.id : chaveNormalizada(p));
        });
    }
  }

  const mapaOptByDocId = new Map<
    string,
    { disciplina: string; turno: string }
  >();
  if (mapa) {
    for (const op of mapa.optativas) {
      if (
        op.confirmado === 'Sim' &&
        !/não tenho interesse|nao tenho interesse/i.test(op.nucleo)
      ) {
        const canon = encontrarDocenteCanonico(op.docente, docentes);
        const key = canon ? canon.id : chaveNormalizada(op.docente);
        mapaOptByDocId.set(key, {
          disciplina: op.disciplinaProposta || op.nucleo,
          turno: op.turno || 'A critério'
        });
      }
    }
  }

  return fila.map(item => {
    const canon = encontrarDocenteCanonico(item.docente, docentes);
    const key = canon ? canon.id : chaveNormalizada(item.docente);
    const mapaReq = mapaOptByDocId.get(key);
    const naGrade = opProfs.has(key);

    let obs = item.observacoes;
    if (naGrade && !obs) obs = 'Alocada como OP na Grade ativa';

    return {
      ...item,
      observacoes: obs,
      solicitadoNoMapa: Boolean(mapaReq),
      disciplinaMapa: mapaReq?.disciplina,
      turnoMapa: mapaReq?.turno
    };
  });
}

export function computeCrossProjectAlerts(
  state: UnifiedPlatformState,
  semestre: string
): AlertaMapa[] {
  const mapa = state.mapaPorSemestre[semestre];
  const grade = state.gradesPorSemestre[semestre] || [];
  const alertas: AlertaMapa[] = [];
  const catalogCodes = new Set(state.catalogoDisciplinas.map(c => toCodCompleto(c.codigo)));

  if (mapa) {
    // 1. Invalid discipline code
    for (const d of mapa.disciplinas) {
      const normCod = toCodCompleto(d.codDisciplina);
      if (normCod && !catalogCodes.has(normCod)) {
        alertas.push({
          chave: `cod-${d.id}`,
          tipo: 'codigo_invalido',
          severidade: 'erro',
          aba: 'Disciplinas',
          docente: d.docente,
          detalhe: `Código "${d.codDisciplina}" não consta no catálogo oficial de disciplinas.`
        });
      }
    }

    // 2. Unconfirmed / substitute faculty in Mapa
    for (const idReg of mapa.identificacao) {
      const match = encontrarDocenteCanonico(idReg.docente, state.docentes);
      if (!match) {
        alertas.push({
          chave: `unmatched-${idReg.id}`,
          tipo: 'nome_nao_casado',
          severidade: 'aviso',
          aba: 'Identificação',
          docente: idReg.docente,
          detalhe: 'Nome informado não possui correspondência no cadastro unificado de Docentes.'
        });
      } else if (!match.confirmado) {
        alertas.push({
          chave: `unconf-${match.id}`,
          tipo: match.tipo === 'Substituto' ? 'substituto' : 'novo_docente_confirmacao',
          severidade: 'aviso',
          aba: 'Cadastros',
          docente: idReg.docente,
          detalhe: `${match.tipo} aguardando confirmação da coordenação.`
        });
      }

      // Cargo divergente between Mapa submission and Planejamento Docente record
      if (
        match &&
        idReg.cargo &&
        !CARGOS_SEM_CHEFIA.includes(idReg.cargo) &&
        chaveNormalizada(match.cargo) !== chaveNormalizada(idReg.cargo)
      ) {
        alertas.push({
          chave: `cargo-${idReg.id}`,
          tipo: 'cargo_divergente',
          severidade: 'aviso',
          aba: 'Integração CH',
          docente: idReg.docente,
          detalhe: `Cargo no Mapa (${idReg.cargo}) diverge do cadastro de CH (${match.cargo || 'nenhum'}).`,
          origemIntegracao: true
        });
      }
    }

    // 3. Similar research nuclei detection
    for (let i = 0; i < mapa.pesquisa.length; i++) {
      for (let j = i + 1; j < mapa.pesquisa.length; j++) {
        const a = mapa.pesquisa[i];
        const b = mapa.pesquisa[j];
        if (chaveNormalizada(a.nucleoGrupo) === chaveNormalizada(b.nucleoGrupo)) {
          alertas.push({
            chave: `nucdup-${a.id}-${b.id}`,
            tipo: 'nucleo_duplicado_compartilhado',
            severidade: 'info',
            aba: 'Pesquisa',
            docente: `${a.docente} / ${b.docente}`,
            detalhe: `Mesmo núcleo declarado por múltiplos docentes: "${a.nucleoGrupo}".`
          });
        } else if (similaridadeNomes(a.nucleoGrupo, b.nucleoGrupo) >= 0.4) {
          alertas.push({
            chave: `nucsim-${a.id}-${b.id}`,
            tipo: 'nucleo_parecido',
            severidade: 'info',
            aba: 'Pesquisa',
            docente: `${a.docente} / ${b.docente}`,
            detalhe: `Nomes parecidos detectados: "${a.nucleoGrupo}" e "${b.nucleoGrupo}".`
          });
        }
      }
    }

    // 4. Cross-project check: Optative confirmed in Mapa but not scheduled as OP in Grade
    const filaChecked = computeFilaCrossCheck(state.filaOptativas, grade, mapa, state.docentes);
    for (const op of mapa.optativas) {
      if (
        op.confirmado === 'Sim' &&
        !/não tenho interesse|nao tenho interesse/i.test(op.nucleo)
      ) {
        const canon = encontrarDocenteCanonico(op.docente, state.docentes);
        const key = canon ? canon.id : chaveNormalizada(op.docente);
        const temOpNaGrade = grade.some(
          g =>
            g.per === 'OP' &&
            g.prof
              .split('/')
              .some(p => (encontrarDocenteCanonico(p, state.docentes)?.id || chaveNormalizada(p)) === key)
        );
        const naFila = filaChecked.some(
          f => (encontrarDocenteCanonico(f.docente, state.docentes)?.id || chaveNormalizada(f.docente)) === key
        );
        if (!temOpNaGrade && !naFila) {
          alertas.push({
            chave: `opt-fila-${op.id}`,
            tipo: 'optativa_fora_fila',
            severidade: 'info',
            aba: 'Fila Optativas',
            docente: op.docente,
            detalhe: `Solicitou optativa (${op.disciplinaProposta || op.nucleo}), mas ainda não consta na Fila de Prioridade.`,
            origemIntegracao: true
          });
        }
      }
    }
  }

  // 5. Cross-project check: License / Afastamento colliding with Grade allocation
  const afastAtivos = computeActiveAfastamentos(
    state.afastamentos,
    mapa,
    semestre,
    state.docentes
  ).filter(a => isAfastamentoAtivoNoSemestre(a, semestre) && !/^aposentadoria/i.test(a.modalidade));

  for (const af of afastAtivos) {
    const canonAf = encontrarDocenteCanonico(af.professor, state.docentes);
    const afKey = canonAf ? canonAf.id : chaveNormalizada(af.professor);
    const alocs = grade.filter(g =>
      g.prof
        .split('/')
        .some(p => (encontrarDocenteCanonico(p, state.docentes)?.id || chaveNormalizada(p)) === afKey)
    );
    if (alocs.length > 0) {
      alertas.push({
        chave: `lic-grade-${af.id}`,
        tipo: 'licenca_conflito_grade',
        severidade: 'erro',
        aba: 'Afastamentos × Grade',
        docente: canonAf ? canonAf.nome : af.professor,
        detalhe: `${af.modalidade} (${af.origem}) sobrepõe ${alocs.length} turma(s) na Grade ${semestre}: ${alocs
          .map(x => `${x.cod} ${x.turma}`)
          .join(', ')}.`,
        origemIntegracao: true
      });
    }
  }

  return alertas
    .filter(a => state.alertasResolvidos[a.chave] !== 'excluido')
    .map(a => ({
      ...a,
      validado: state.alertasResolvidos[a.chave] === 'validado'
    }));
}

export interface WorkflowStageSummary {
  etapa: number;
  titulo: string;
  subtitulo: string;
  concluidoPct: number;
  indicador: string;
  status: 'ok' | 'atencao' | 'pendente';
}

export function computeWorkflowProgress(
  state: UnifiedPlatformState,
  semestre: string
): WorkflowStageSummary[] {
  const mapa = state.mapaPorSemestre[semestre];
  const grade = state.gradesPorSemestre[semestre] || [];
  const totalAtivos = state.docentes.filter(d => d.ativo).length || 1;
  const enviaram = new Set(
    (mapa?.identificacao || []).map(i => chaveNormalizada(i.docente))
  ).size;
  const pctColeta = Math.min(100, Math.round((enviaram / totalAtivos) * 100));

  const alertas = computeCrossProjectAlerts(state, semestre);
  const pendentesAlertas = alertas.filter(a => !a.validado && a.severidade !== 'info').length;
  const conflitos = computeGradeConflicts(grade, state.docentes);
  const statusGrade = state.statusGrades[semestre] || 'rascunho';

  const obrigatoriasCatalogo = state.catalogoDisciplinas.filter(
    d => d.tipo === 'Obrigatoria' && d.codCurto !== 'DISPENSADO'
  );
  const alocadasSet = new Set(grade.map(g => toCodCurto(g.cod)));
  const alocadasObrig = obrigatoriasCatalogo.filter(d => alocadasSet.has(d.codCurto)).length;
  const pctGrade = Math.min(
    100,
    Math.round((alocadasObrig / Math.max(1, obrigatoriasCatalogo.length)) * 100)
  );

  return [
    {
      etapa: 1,
      titulo: '1. Alimentação Externa',
      subtitulo: 'Formulário Docente SSN',
      concluidoPct: pctColeta,
      indicador: `${enviaram}/${totalAtivos} docentes responderam`,
      status: pctColeta >= 60 ? 'ok' : enviaram > 0 ? 'atencao' : 'pendente'
    },
    {
      etapa: 2,
      titulo: '2. Conferência & Consistência',
      subtitulo: 'Validação sem PII + Alertas',
      concluidoPct: pendentesAlertas === 0 ? 100 : Math.max(25, 100 - pendentesAlertas * 15),
      indicador:
        pendentesAlertas === 0
          ? 'Sem pendências críticas'
          : `${pendentesAlertas} alerta(s) pendente(s)`,
      status: pendentesAlertas === 0 ? 'ok' : 'atencao'
    },
    {
      etapa: 3,
      titulo: '3. Grade & Ensalamento',
      subtitulo: 'Quadro Vespertino/Noturno',
      concluidoPct: pctGrade,
      indicador:
        conflitos.size > 0
          ? `${conflitos.size} choque(s) detectado(s)`
          : `${grade.length} alocações · sem choques`,
      status: conflitos.size > 0 ? 'atencao' : pctGrade >= 75 ? 'ok' : 'pendente'
    },
    {
      etapa: 4,
      titulo: '4. Publicação & Relatórios',
      subtitulo: 'Comunidade & Setores UFF',
      concluidoPct: statusGrade === 'confirmado' && conflitos.size === 0 ? 100 : 60,
      indicador:
        statusGrade === 'confirmado' ? 'Quadro Confirmado para divulgação' : 'Em rascunho interno',
      status: statusGrade === 'confirmado' && conflitos.size === 0 ? 'ok' : 'atencao'
    }
  ];
}

export function buildSafeCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const safeData = redactSensitiveFields(rows);
  const lines = [
    headers.map(h => sanitizeCsvCell(h)).join(';'),
    ...safeData.map(row => row.map(cell => sanitizeCsvCell(cell)).join(';'))
  ];
  return '\uFEFF' + lines.join('\r\n');
}

export function buildSafeExportPayload<T>(payload: T): T {
  return redactSensitiveFields(payload);
}

/* ============================================================================
 * PERENNIAL BASE CLONING (2026.2 -> 2027.1 -> ...) & ANALYTICAL REPORTS
 * ============================================================================ */

export function clonarBaseSemestre(
  state: UnifiedPlatformState,
  origemSem: string,
  destinoSem: string
): UnifiedPlatformState {
  const origNorm = normSemestre(origemSem);
  const destNorm = normSemestre(destinoSem);
  if (!origNorm || !destNorm || origNorm === destNorm) return state;

  const baseGrade = state.gradesPorSemestre[origNorm] || [];
  const nextBaseId = Math.max(2000, ...Object.values(state.gradesPorSemestre).flat().map(g => g.id)) + 1;
  const clonedGrade: AlocacaoGrade[] = baseGrade.map((g, i) => ({
    ...g,
    id: nextBaseId + i
  }));

  const sems = state.semestresDisponiveis.includes(destNorm)
    ? state.semestresDisponiveis
    : [destNorm, ...state.semestresDisponiveis].sort().reverse();

  const auditEntry: AuditEntry = {
    id: `aud-clone-${Date.now()}`,
    timestamp: nowFormatted(),
    usuario: 'coordenacao.ssn@id.uff.br',
    aba: `Base ${destNorm}`,
    campo: `Clonagem ${origNorm} → ${destNorm}`,
    antigo: `${(state.gradesPorSemestre[destNorm] || []).length} alocações anteriores`,
    novo: `${clonedGrade.length} alocações herdadas da base ${origNorm} (rascunho)`,
    operacao: 'replace'
  };

  return {
    ...state,
    semestreAtivo: destNorm,
    semestreComparacao: origNorm,
    semestresDisponiveis: sems,
    gradesPorSemestre: {
      ...state.gradesPorSemestre,
      [destNorm]: clonedGrade
    },
    statusGrades: {
      ...state.statusGrades,
      [destNorm]: 'rascunho'
    },
    origemGrades: {
      ...state.origemGrades,
      [destNorm]: `Base ${origNorm}`
    },
    auditoria: [auditEntry, ...state.auditoria].slice(0, 100)
  };
}

export function getNomeDisciplinaGrade(
  row: Pick<AlocacaoGrade, 'cod' | 'x'>,
  catalogo: DisciplinaCatalogo[]
): string {
  const codC = toCodCurto(row.cod);
  if (codC === 'EV') return row.x || 'Evento Institucional';
  const cat = catalogo.find(c => c.codCurto === codC || toCodCompleto(c.codigo) === toCodCompleto(row.cod));
  return cat ? cat.nome : row.x || '';
}

function dayCodeFromLabel(lbl: string): (1 | 2 | 3 | 4 | 5) | null {
  const raw = chaveNormalizada(lbl);
  if (raw.startsWith('SEG') || raw.includes('2AFEIRA') || /^2/.test(raw)) return 1;
  if (raw.startsWith('TER') || raw.includes('3AFEIRA') || /^3/.test(raw)) return 2;
  if (raw.startsWith('QUA') || raw.includes('4AFEIRA') || /^4/.test(raw)) return 3;
  if (raw.startsWith('QUI') || raw.includes('5AFEIRA') || /^5/.test(raw)) return 4;
  if (raw.startsWith('SEX') || raw.includes('6AFEIRA') || /^6/.test(raw)) return 5;
  const m = String(lbl || '').match(/([2-6])/);
  if (!m) return null;
  return (Number(m[1]) - 1) as 1 | 2 | 3 | 4 | 5;
}

/**
 * Generates a non-destructive weekly Grade projection strictly from External Form answers
 * (using weekday preferences when declared, otherwise reference semester slot hints).
 */
export function simularGradePeloFormulario(
  state: UnifiedPlatformState,
  semestre: string
): AlocacaoGrade[] {
  const sem = normSemestre(semestre) || semestre;
  const mapa = state.mapaPorSemestre[sem];
  if (!mapa) return [];

  const refSem = state.semestreComparacao || '2026.2';
  const refGrade = state.gradesPorSemestre[refSem] || [];
  const sim: AlocacaoGrade[] = [];
  let nextId = 8000;
  const seen = new Set<string>();

  for (const reg of mapa.disciplinas) {
    const codFull = toCodCompleto(reg.codDisciplina);
    if (isDisciplinaOcultaTcc(codFull)) continue;
    const codC = toCodCurto(codFull);
    if (!codC || codC === 'DISPENSADO') continue;

    const matchDoc = encontrarDocenteCanonico(reg.docente, state.docentes);
    const apelido = matchDoc ? matchDoc.apelido : getApelidoDocente(reg.docente);

    const wantNot = reg.turno === 'Noturno';
    const wantVesp = reg.turno === 'Vespertino';
    const tpl =
      refGrade.find(g => {
        if (toCodCurto(g.cod) !== codC) return false;
        const isV = /^1[46]/.test(g.hor);
        if (wantVesp) return isV;
        if (wantNot) return !isV;
        return true;
      }) || refGrade.find(g => toCodCurto(g.cod) === codC);

    const hor = wantNot ? '18-22' : wantVesp ? '14-18' : tpl?.hor || '14-18';
    const prefDia = (reg.diasPreferenciais || []).map(dayCodeFromLabel).find(Boolean);
    const dia = prefDia || tpl?.dia || (((sim.length % 5) + 1) as 1 | 2 | 3 | 4 | 5);
    const basePer = tpl?.per ? tpl.per.replace(/[VN]$/, '') : '3';
    const per =
      tpl?.per && (tpl.per === 'OP' || tpl.per === 'EX')
        ? tpl.per
        : `${basePer}${/^1[46]/.test(hor) ? 'V' : 'N'}`;

    const key = `${codFull}|${chaveNormalizada(apelido)}|${hor}`;
    if (seen.has(key)) continue;
    seen.add(key);

    sim.push({
      id: nextId++,
      cod: codFull,
      turma: tpl?.turma || `${(apelido[0] || 'F').toUpperCase()}1`,
      sala: tpl?.sala || '207',
      dia,
      hor,
      prof: apelido,
      per,
      x: reg.criterioComissao
        ? 'A critério da Comissão'
        : reg.diasPreferenciais?.length
        ? `Pref: ${reg.diasPreferenciais.join(', ')}`
        : tpl?.x || '',
      origem: 'formulario'
    });
  }

  for (const op of mapa.optativas) {
    if (op.confirmado !== 'Sim' || /não tenho interesse|nao tenho interesse/i.test(op.nucleo)) {
      continue;
    }
    const matchDoc = encontrarDocenteCanonico(op.docente, state.docentes);
    const apelido = matchDoc ? matchDoc.apelido : getApelidoDocente(op.docente);
    const codOpt = /políticas sociais/i.test(op.nucleo)
      ? 'SSN00282'
      : /vida social/i.test(op.nucleo)
      ? 'SSN00280'
      : 'SSN00281';
    const isNot = /noturno/i.test(op.turnoHoraPref || op.turno);
    const prefDia = (op.diasSemana || []).map(dayCodeFromLabel).find(Boolean);
    const turmaCod = gerarCodigoTurmaOptativa(op.docente, state.docentes, sim, codOpt);
    sim.push({
      id: nextId++,
      cod: codOpt,
      turma: turmaCod,
      sala: isNot ? '216' : '218',
      dia: prefDia || (((sim.length % 4) + 2) as 1 | 2 | 3 | 4 | 5),
      hor: isNot ? '18-22' : '14-18',
      prof: apelido,
      per: 'OP',
      x: op.disciplinaProposta || op.nucleo,
      origem: 'formulario'
    });
  }

  return sim;
}

export interface DisciplinaGrupoItem {
  chave: string;
  titulo: string;
  subtitulo: string;
  registros: DisciplinaEscolhaRegistro[];
}

export function groupDisciplinasMapa(
  rows: DisciplinaEscolhaRegistro[],
  mode: 'nenhum' | 'docente' | 'codigo' | 'disciplina'
): DisciplinaGrupoItem[] {
  if (mode === 'nenhum') {
    return [
      {
        chave: 'todos',
        titulo: 'Registros Individuais',
        subtitulo: `${rows.length} linha(s)`,
        registros: rows
      }
    ];
  }
  const groups = new Map<string, DisciplinaGrupoItem>();
  for (const r of rows) {
    const key =
      mode === 'docente'
        ? chaveNormalizada(r.docente)
        : mode === 'codigo'
        ? toCodCompleto(r.codDisciplina)
        : chaveNormalizada(r.disciplina);
    const titulo =
      mode === 'docente'
        ? r.docente
        : mode === 'codigo'
        ? `${toCodCompleto(r.codDisciplina)} — ${r.disciplina}`
        : `${r.disciplina} (${toCodCompleto(r.codDisciplina)})`;
    const cur = groups.get(key) || {
      chave: key,
      titulo,
      subtitulo: '',
      registros: []
    };
    cur.registros.push(r);
    cur.subtitulo = `${cur.registros.length} escolha(s)`;
    groups.set(key, cur);
  }
  return Array.from(groups.values()).sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));
}

/**
 * Form-First Construction: builds/updates active semester Grade directly from External Form answers
 * (Disciplinas + Optativas confirmadas), only consulting the reference semester for room/slot hints
 * when a teacher+discipline pair is not yet scheduled.
 */
export function construirGradeDoFormulario(
  state: UnifiedPlatformState,
  semestre: string
): UnifiedPlatformState {
  const sem = normSemestre(semestre) || semestre;
  const mapa = state.mapaPorSemestre[sem];
  if (!mapa) return state;

  const existing = [...(state.gradesPorSemestre[sem] || [])];
  const refSem = state.semestreComparacao || '2026.2';
  const refGrade = state.gradesPorSemestre[refSem] || [];
  let nextId =
    Math.max(3000, ...Object.values(state.gradesPorSemestre).flat().map(g => g.id)) + 1;

  const hasEntry = (codCurto: string, profApelido: string) =>
    existing.some(
      g =>
        toCodCurto(g.cod) === codCurto &&
        chaveNormalizada(g.prof).includes(chaveNormalizada(profApelido))
    );

  let adicionadas = 0;

  for (const reg of mapa.disciplinas) {
    const codFull = toCodCompleto(reg.codDisciplina);
    if (isDisciplinaOcultaTcc(codFull)) continue;
    const codC = toCodCurto(codFull);
    if (!codC || codC === 'DISPENSADO') continue;
    const matchDoc = encontrarDocenteCanonico(reg.docente, state.docentes);
    const apelido = matchDoc ? matchDoc.apelido : getApelidoDocente(reg.docente);
    if (hasEntry(codC, apelido)) continue;

    const wantNot = reg.turno === 'Noturno';
    const wantVesp = reg.turno === 'Vespertino';
    const tpl =
      refGrade.find(g => {
        if (toCodCurto(g.cod) !== codC) return false;
        const isV = /^1[46]/.test(g.hor);
        if (wantVesp) return isV;
        if (wantNot) return !isV;
        return true;
      }) || refGrade.find(g => toCodCurto(g.cod) === codC);

    const hor = wantNot ? '18-22' : wantVesp ? '14-18' : tpl?.hor || '14-18';
    const prefDia = (reg.diasPreferenciais || []).map(dayCodeFromLabel).find(Boolean);
    const basePer = tpl?.per ? tpl.per.replace(/[VN]$/, '') : '3';
    const per =
      tpl?.per && (tpl.per === 'OP' || tpl.per === 'EX')
        ? tpl.per
        : `${basePer}${/^1[46]/.test(hor) ? 'V' : 'N'}`;

    existing.push({
      id: nextId++,
      cod: codFull,
      turma: tpl?.turma || `${(apelido[0] || 'F').toUpperCase()}1`,
      sala: tpl?.sala || '207',
      dia: prefDia || tpl?.dia || (((existing.length % 5) + 1) as 1 | 2 | 3 | 4 | 5),
      hor,
      prof: apelido,
      per,
      x: tpl?.x || '',
      origem: 'formulario'
    });
    adicionadas++;
  }

  for (const op of mapa.optativas) {
    if (op.confirmado !== 'Sim' || /não tenho interesse|nao tenho interesse/i.test(op.nucleo)) {
      continue;
    }
    const matchDoc = encontrarDocenteCanonico(op.docente, state.docentes);
    const apelido = matchDoc ? matchDoc.apelido : getApelidoDocente(op.docente);
    const codOpt = /políticas sociais/i.test(op.nucleo)
      ? 'SSN00282'
      : /vida social/i.test(op.nucleo)
      ? 'SSN00280'
      : 'SSN00281';
    if (hasEntry(toCodCurto(codOpt), apelido)) continue;
    const isNot = /noturno/i.test(op.turnoHoraPref || op.turno);
    const prefDia = (op.diasSemana || []).map(dayCodeFromLabel).find(Boolean);
    const turmaCod = gerarCodigoTurmaOptativa(op.docente, state.docentes, existing, codOpt);
    existing.push({
      id: nextId++,
      cod: codOpt,
      turma: turmaCod,
      sala: isNot ? '216' : '218',
      dia: prefDia || (((existing.length % 4) + 2) as 1 | 2 | 3 | 4 | 5),
      hor: isNot ? '18-22' : '14-18',
      prof: apelido,
      per: 'OP',
      x: op.disciplinaProposta || op.nucleo,
      origem: 'formulario'
    });
    adicionadas++;
  }

  const auditEntry: AuditEntry = {
    id: `aud-form-${Date.now()}`,
    timestamp: nowFormatted(),
    usuario: 'coordenacao.ssn@id.uff.br',
    aba: `Grade ${sem}`,
    campo: `Construção via Formulário ${sem}`,
    antigo: `${(state.gradesPorSemestre[sem] || []).length} alocações`,
    novo: `+${adicionadas} alocação(ões) gerada(s) diretamente das respostas do Formulário`,
    operacao: 'sync_bridge'
  };

  return {
    ...state,
    gradesPorSemestre: {
      ...state.gradesPorSemestre,
      [sem]: existing
    },
    origemGrades: {
      ...state.origemGrades,
      [sem]: `Formulário ${sem} (agregação seletiva ${refSem})`
    },
    auditoria: [auditEntry, ...state.auditoria].slice(0, 100)
  };
}

/**
 * Selective Gap Aggregation: pulls ONLY specific uncovered items or EV reservations from the
 * previous semester without overwriting any Form-built entries.
 */
export function agregarLacunasSemestreAnterior(
  state: UnifiedPlatformState,
  origemSem: string,
  destinoSem: string,
  options: {
    modo: 'obrigatorias_sem_cobertura' | 'codigos_especificos' | 'eventos_ev';
    codigosSelecionados?: string[];
  }
): UnifiedPlatformState {
  const origNorm = normSemestre(origemSem);
  const destNorm = normSemestre(destinoSem);
  if (!origNorm || !destNorm || origNorm === destNorm) return state;

  const baseGrade = state.gradesPorSemestre[origNorm] || [];
  const curGrade = [...(state.gradesPorSemestre[destNorm] || [])];
  const curCodes = new Set(curGrade.map(g => toCodCurto(g.cod)));
  const curKeys = new Set(
    curGrade.map(g => `${toCodCurto(g.cod)}-${chaveNormalizada(g.turma)}-${g.dia}-${g.hor}`)
  );

  let nextId =
    Math.max(3500, ...Object.values(state.gradesPorSemestre).flat().map(g => g.id)) + 1;
  const selecionadosSet = new Set(
    (options.codigosSelecionados || []).map(c => toCodCurto(c)).filter(Boolean)
  );

  let agregadas = 0;
  for (const row of baseGrade) {
    const codC = toCodCurto(row.cod);
    const key = `${codC}-${chaveNormalizada(row.turma)}-${row.dia}-${row.hor}`;
    if (curKeys.has(key)) continue;

    if (options.modo === 'eventos_ev') {
      if (row.per !== 'EV' && codC !== 'EV') continue;
    } else if (options.modo === 'codigos_especificos') {
      if (selecionadosSet.size > 0 && !selecionadosSet.has(codC)) continue;
    } else {
      // obrigatorias_sem_cobertura: only pull disciplines whose code is NOT yet covered in destinoSem
      if (row.per === 'EV' || codC === 'EV') continue;
      if (curCodes.has(codC)) continue;
      if (selecionadosSet.size > 0 && !selecionadosSet.has(codC)) continue;
    }

    curGrade.push({
      ...row,
      id: nextId++,
      origem: 'lacuna_anterior'
    });
    curKeys.add(key);
    curCodes.add(codC);
    agregadas++;
  }

  if (agregadas === 0) return state;

  const auditEntry: AuditEntry = {
    id: `aud-gap-${Date.now()}`,
    timestamp: nowFormatted(),
    usuario: 'coordenacao.ssn@id.uff.br',
    aba: `Grade ${destNorm}`,
    campo: `Agregação seletiva ${origNorm} → ${destNorm}`,
    antigo: `${(state.gradesPorSemestre[destNorm] || []).length} alocações`,
    novo: `+${agregadas} item(ns) específico(s) importado(s) para suprir lacunas (${options.modo})`,
    operacao: 'insert'
  };

  return {
    ...state,
    gradesPorSemestre: {
      ...state.gradesPorSemestre,
      [destNorm]: curGrade
    },
    origemGrades: {
      ...state.origemGrades,
      [destNorm]: `Formulário ${destNorm} (+${agregadas} lacunas de ${origNorm})`
    },
    auditoria: [auditEntry, ...state.auditoria].slice(0, 100)
  };
}

/**
 * Starts a brand-new planning cycle prioritized by Form responses (no wholesale copy of old grade)
 */
export function criarSemestrePeloFormulario(
  state: UnifiedPlatformState,
  destinoSem: string
): UnifiedPlatformState {
  const destNorm = normSemestre(destinoSem);
  if (!destNorm || !/^\d{4}\.[12]$/.test(destNorm)) return state;
  const sems = state.semestresDisponiveis.includes(destNorm)
    ? state.semestresDisponiveis
    : [destNorm, ...state.semestresDisponiveis].sort().reverse();

  const existingMapa = state.mapaPorSemestre[destNorm];
  const baseWithSem: UnifiedPlatformState = {
    ...state,
    semestreAtivo: destNorm,
    semestreComparacao: state.semestreAtivo,
    semestresDisponiveis: sems,
    gradesPorSemestre: {
      ...state.gradesPorSemestre,
      [destNorm]: state.gradesPorSemestre[destNorm] || []
    },
    statusGrades: {
      ...state.statusGrades,
      [destNorm]: state.statusGrades[destNorm] || 'rascunho'
    },
    origemGrades: {
      ...state.origemGrades,
      [destNorm]: `Formulário ${destNorm} (construção progressiva)`
    }
  };

  return existingMapa ? construirGradeDoFormulario(baseWithSem, destNorm) : baseWithSem;
}

export interface CoberturaItem {
  codigo: string;
  nome: string;
  qtdMapa: number;
  docentesMapa: string[];
  turnosMapa: string[];
  turmasGrade: string[];
  statusKey: 'sem' | 'simples' | 'multiplo';
  statusLbl: string;
}

export interface CoberturaSummary {
  totalObr: number;
  cobertas: number;
  semInd: number;
  simples: number;
  multiplas: number;
  pctCob: number;
  itens: CoberturaItem[];
}

export function computeCoberturaObrigatorias(
  state: UnifiedPlatformState,
  semestre: string
): CoberturaSummary {
  const mapa = state.mapaPorSemestre[semestre];
  const grade = state.gradesPorSemestre[semestre] || [];
  const obrigatorias = state.catalogoDisciplinas.filter(
    c => c.tipo === 'Obrigatoria' && c.codCurto !== 'DISPENSADO' && !isDisciplinaOcultaTcc(c.codigo)
  );

  const porCodMapa = new Map<string, { docentes: string[]; turnos: string[] }>();
  if (mapa) {
    for (const r of mapa.disciplinas) {
      if (isDisciplinaOcultaTcc(r.codDisciplina)) continue;
      const codC = toCodCurto(r.codDisciplina);
      if (!codC || codC === 'DISPENSADO') continue;
      const g = porCodMapa.get(codC) || { docentes: [], turnos: [] };
      const apelido = encontrarDocenteCanonico(r.docente, state.docentes)?.apelido || getApelidoDocente(r.docente);
      if (!g.docentes.includes(apelido)) g.docentes.push(apelido);
      if (r.turno && r.turno !== '—' && !g.turnos.includes(r.turno)) g.turnos.push(r.turno);
      porCodMapa.set(codC, g);
    }
  }

  const porCodGrade = new Map<string, string[]>();
  for (const al of grade) {
    const codC = toCodCurto(al.cod);
    if (!codC || codC === 'EV') continue;
    const arr = porCodGrade.get(codC) || [];
    arr.push(`${al.turma || al.per} (${al.prof || 'A definir'})`);
    porCodGrade.set(codC, arr);
  }

  const itens: CoberturaItem[] = obrigatorias.map(cat => {
    const info = porCodMapa.get(cat.codCurto) || { docentes: [], turnos: [] };
    const turmasGrade = porCodGrade.get(cat.codCurto) || [];
    const qtd = info.docentes.length;
    const statusKey: CoberturaItem['statusKey'] =
      qtd === 0 ? 'sem' : qtd === 1 ? 'simples' : 'multiplo';
    const statusLbl =
      qtd === 0
        ? 'Sem indicação no Mapa'
        : qtd === 1
        ? '1 docente interessado'
        : `${qtd} docentes (concorrência)`;
    return {
      codigo: cat.codigo,
      nome: cat.nome,
      qtdMapa: qtd,
      docentesMapa: info.docentes.sort((a, b) => a.localeCompare(b, 'pt-BR')),
      turnosMapa: info.turnos,
      turmasGrade,
      statusKey,
      statusLbl
    };
  });

  const ord: Record<CoberturaItem['statusKey'], number> = { sem: 0, multiplo: 1, simples: 2 };
  itens.sort((a, b) => ord[a.statusKey] - ord[b.statusKey] || a.nome.localeCompare(b.nome, 'pt-BR'));

  const cobertas = itens.filter(i => i.qtdMapa > 0).length;
  const semInd = itens.filter(i => i.qtdMapa === 0).length;
  const simples = itens.filter(i => i.qtdMapa === 1).length;
  const multiplas = itens.filter(i => i.qtdMapa > 1).length;
  const pctCob = itens.length ? Math.round((cobertas / itens.length) * 100) : 0;

  return { totalObr: itens.length, cobertas, semInd, simples, multiplas, pctCob, itens };
}

export interface ComparacaoMetricRow {
  indicador: string;
  anterior: number;
  atual: number;
  delta: number;
  deltaTxt: string;
}

export interface ComparacaoSemestresResult {
  semBase: string;
  semAtual: string;
  linhas: ComparacaoMetricRow[];
  mudancas: Array<{ docente: string; campo: string; base: string; atual: string }>;
}

function metricasSemestreResumo(state: UnifiedPlatformState, sem: string) {
  const m = state.mapaPorSemestre[sem];
  const grade = state.gradesPorSemestre[sem] || [];
  if (!m) {
    return {
      resp: 0, disc: 0, codCob: 0, disp: 0, optInt: 0,
      oriComVaga: 0, vagasSum: 0, pesqUn: 0, extUn: 0, lic: 0, cargos: 0, sug: 0, gradeCount: grade.length
    };
  }
  const resp = new Set(m.identificacao.map(i => chaveNormalizada(i.docente))).size;
  const disp = m.disciplinas.filter(d => toCodCompleto(d.codDisciplina) === 'DISPENSADO').length;
  const codCob = new Set(
    m.disciplinas.map(d => toCodCurto(d.codDisciplina)).filter(c => c && c !== 'DISPENSADO')
  ).size;
  const optInt = m.optativas.filter(
    o => o.confirmado === 'Sim' && !/não tenho interesse|nao tenho interesse/i.test(o.nucleo)
  ).length;
  const oriVagasRows = m.orientacao.filter(o => /^\d+$/.test(o.vagasProximoPeriodo.trim()) && Number(o.vagasProximoPeriodo) > 0);
  const vagasSum = oriVagasRows.reduce((acc, r) => acc + Number(r.vagasProximoPeriodo), 0);
  const pesqUn = new Set(m.pesquisa.map(p => chaveNormalizada(p.nucleoGrupo)).filter(Boolean)).size;
  const extUn = new Set(m.extensao.map(e => chaveNormalizada(e.tituloAcao)).filter(Boolean)).size;
  const lic = m.licencas.filter(l => !/^não tenho|^nao tenho/i.test(l.modalidade)).length;
  const cargos = m.identificacao.filter(i => i.cargo && !CARGOS_SEM_CHEFIA.includes(i.cargo)).length;
  return {
    resp,
    disc: m.disciplinas.length,
    codCob,
    disp,
    optInt,
    oriComVaga: oriVagasRows.length,
    vagasSum,
    pesqUn,
    extUn,
    lic,
    cargos,
    sug: m.sugestoes.length,
    gradeCount: grade.length
  };
}

export function computeComparacaoSemestres(
  state: UnifiedPlatformState,
  semAtual: string,
  semBase: string
): ComparacaoSemestresResult {
  const a0 = metricasSemestreResumo(state, semBase);
  const a1 = metricasSemestreResumo(state, semAtual);

  const pairs: Array<[string, number, number]> = [
    ['Docentes respondentes (Identificação)', a0.resp, a1.resp],
    ['Escolhas de disciplinas registradas', a0.disc, a1.disc],
    ['Códigos distintos escolhidos', a0.codCob, a1.codCob],
    ['Dispensas por cargo de chefia', a0.disp, a1.disp],
    ['Interessados em ofertar optativa', a0.optInt, a1.optInt],
    ['Docentes com vagas de orientação', a0.oriComVaga, a1.oriComVaga],
    ['Total de vagas de orientação ofertadas', a0.vagasSum, a1.vagasSum],
    ['Núcleos/grupos de pesquisa consolidados', a0.pesqUn, a1.pesqUn],
    ['Ações de extensão consolidadas', a0.extUn, a1.extUn],
    ['Licenças / afastamentos programados', a0.lic, a1.lic],
    ['Docentes em cargos de gestão', a0.cargos, a1.cargos],
    ['Sugestões registradas', a0.sug, a1.sug],
    ['Alocações na Grade & Ensalamento', a0.gradeCount, a1.gradeCount]
  ];

  const linhas: ComparacaoMetricRow[] = pairs.map(([indicador, anterior, atual]) => {
    const delta = atual - anterior;
    return {
      indicador,
      anterior,
      atual,
      delta,
      deltaTxt: delta > 0 ? `+${delta}` : String(delta)
    };
  });

  const mudancas: ComparacaoSemestresResult['mudancas'] = [];
  const mBase = state.mapaPorSemestre[semBase];
  const mAt = state.mapaPorSemestre[semAtual];
  if (mBase && mAt) {
    const oriB = new Map(mBase.orientacao.map(r => [chaveNormalizada(r.docente), r.vagasProximoPeriodo]));
    for (const r of mAt.orientacao) {
      const k = chaveNormalizada(r.docente);
      const prev = oriB.get(k);
      if (prev !== undefined && prev !== r.vagasProximoPeriodo) {
        mudancas.push({
          docente: r.docente,
          campo: 'Orientação (vagas)',
          base: prev,
          atual: r.vagasProximoPeriodo
        });
      }
    }
    const licB = new Set(
      mBase.licencas
        .filter(l => !/^não tenho|^nao tenho/i.test(l.modalidade))
        .map(l => chaveNormalizada(l.docente))
    );
    for (const l of mAt.licencas) {
      if (!/^não tenho|^nao tenho/i.test(l.modalidade)) {
        const k = chaveNormalizada(l.docente);
        if (!licB.has(k)) {
          mudancas.push({
            docente: l.docente,
            campo: 'Licença programada',
            base: `Sem previsão em ${semBase}`,
            atual: `${l.modalidade} (${l.ano})`
          });
        }
      }
    }
    const cargoB = new Map(mBase.identificacao.map(r => [chaveNormalizada(r.docente), r.cargo]));
    for (const i of mAt.identificacao) {
      const k = chaveNormalizada(i.docente);
      const prev = cargoB.get(k);
      if (prev && chaveNormalizada(prev) !== chaveNormalizada(i.cargo)) {
        mudancas.push({
          docente: i.docente,
          campo: 'Cargo Administrativo',
          base: prev,
          atual: i.cargo
        });
      }
    }
  }

  return { semBase, semAtual, linhas, mudancas };
}

export interface DossiePesquisaConsolidado {
  nucleoGrupo: string;
  pesquisadoresUnificados: string;
  docentesExternos: string;
  linhasUnificadas: string;
  bolsas: string;
  registrosOrigem: number;
}

export interface DossieExtensaoConsolidado {
  tipo: 'Curso' | 'Programa' | 'Projeto';
  tituloAcao: string;
  coordenacaoUnificada: string;
  docentesExternos: string;
  periodos: string;
  bolsas: string;
  registrosOrigem: number;
}

export function computeDossiePesquisaExtensao(
  state: UnifiedPlatformState,
  semestre: string,
  extOrder: 'tipo_projeto' | 'curso_primeiro' | 'titulo' | 'coordenacao' = 'tipo_projeto'
): {
  pesquisa: DossiePesquisaConsolidado[];
  extensao: DossieExtensaoConsolidado[];
} {
  const mapa = state.mapaPorSemestre[semestre];
  if (!mapa) return { pesquisa: [], extensao: [] };

  // Consolidação de Pesquisa por núcleo (unifica siglas e nomes completos se parecidos)
  const pesqGroups: Array<{
    key: string;
    titulos: string[];
    pesqSet: Set<string>;
    extSet: Set<string>;
    linhasSet: Set<string>;
    bolsasSet: Set<string>;
    count: number;
  }> = [];

  for (const p of mapa.pesquisa) {
    const rawNuc = p.nucleoGrupo.trim();
    if (!rawNuc) continue;
    const normRaw = chaveNormalizada(rawNuc);
    const visualGroup = (state.gruposVisuaisPesquisa || []).find(gp =>
      gp.titulos.some(t => chaveNormalizada(t) === normRaw)
    );
    let group = pesqGroups.find(
      g =>
        (visualGroup &&
          g.titulos.some(t =>
            visualGroup.titulos.some(vt => chaveNormalizada(vt) === chaveNormalizada(t))
          )) ||
        chaveNormalizada(g.key) === normRaw ||
        g.titulos.some(
          t =>
            similaridadeNomes(t, rawNuc) >= 0.45 ||
            (t.includes('NETESS') && rawNuc.includes('NETESS'))
        )
    );
    if (!group) {
      group = {
        key: visualGroup ? visualGroup.titulo : rawNuc,
        titulos: [],
        pesqSet: new Set(),
        extSet: new Set(),
        linhasSet: new Set(),
        bolsasSet: new Set(),
        count: 0
      };
      pesqGroups.push(group);
    }
    if (!group.titulos.includes(rawNuc)) group.titulos.push(rawNuc);
    // Pick visual group label when defined, otherwise longest descriptive title
    group.key = visualGroup
      ? visualGroup.titulo
      : group.titulos.slice().sort((a, b) => b.length - a.length)[0];
    group.count += 1;

    group.pesqSet.add(p.docente);
    p.pesquisadores
      .split(/[;,\n]+/)
      .map(s => s.trim())
      .filter(Boolean)
      .forEach(s => group!.pesqSet.add(s));
    p.docentesExternos
      .split(/[;,\n]+/)
      .map(s => s.trim())
      .filter(Boolean)
      .forEach(s => group!.extSet.add(s));
    p.linhasPesquisa
      .split(/[;\n]+/)
      .map(s => s.trim())
      .filter(Boolean)
      .forEach(s => group!.linhasSet.add(s));
    if (p.possuiBolsistas === 'Sim') {
      group.bolsasSet.add(p.tipoBolsa ? `Sim — ${p.tipoBolsa}` : 'Sim');
    }
  }

  const pesquisa: DossiePesquisaConsolidado[] = pesqGroups
    .map(g => ({
      nucleoGrupo: g.key,
      pesquisadoresUnificados: Array.from(g.pesqSet).sort().join('; '),
      docentesExternos: Array.from(g.extSet).join('; ') || '—',
      linhasUnificadas: Array.from(g.linhasSet).join(' | '),
      bolsas: Array.from(g.bolsasSet).join('; ') || 'Não',
      registrosOrigem: g.count
    }))
    .sort((a, b) => a.nucleoGrupo.localeCompare(b.nucleoGrupo, 'pt-BR'));

  // Consolidação de Extensão por título de ação
  const extMap = new Map<
    string,
    {
      tipo: 'Curso' | 'Programa' | 'Projeto';
      titulo: string;
      coordSet: Set<string>;
      extSet: Set<string>;
      perSet: Set<string>;
      bolsaSet: Set<string>;
      count: number;
    }
  >();

  for (const ex of mapa.extensao) {
    const k = chaveNormalizada(ex.tituloAcao);
    if (!k) continue;
    const item = extMap.get(k) || {
      tipo: ex.tipo,
      titulo: ex.tituloAcao,
      coordSet: new Set(),
      extSet: new Set(),
      perSet: new Set(),
      bolsaSet: new Set(),
      count: 0
    };
    item.count += 1;
    item.coordSet.add(ex.docente);
    ex.coordenacao
      .split(/[;,\n]+/)
      .map(s => s.trim())
      .filter(Boolean)
      .forEach(s => item.coordSet.add(s));
    ex.docentesExternos
      .split(/[;,\n]+/)
      .map(s => s.trim())
      .filter(Boolean)
      .forEach(s => item.extSet.add(s));
    if (ex.periodoAcao) item.perSet.add(ex.periodoAcao);
    if (ex.possuiBolsistas === 'Sim') {
      item.bolsaSet.add(ex.tipoBolsa ? `Sim — ${ex.tipoBolsa}` : 'Sim');
    }
    extMap.set(k, item);
  }

  const extensao: DossieExtensaoConsolidado[] = Array.from(extMap.values()).map(it => ({
    tipo: it.tipo,
    tituloAcao: it.titulo,
    coordenacaoUnificada: Array.from(it.coordSet).sort().join('; '),
    docentesExternos: Array.from(it.extSet).join('; ') || '—',
    periodos: Array.from(it.perSet).join(', '),
    bolsas: Array.from(it.bolsaSet).join('; ') || 'Não',
    registrosOrigem: it.count
  }));

  const rankTipo1: Record<string, number> = { Projeto: 1, Programa: 2, Curso: 3 };
  const rankTipo2: Record<string, number> = { Curso: 1, Programa: 2, Projeto: 3 };
  extensao.sort((a, b) => {
    if (extOrder === 'curso_primeiro') {
      return (rankTipo2[a.tipo] || 9) - (rankTipo2[b.tipo] || 9) || a.tituloAcao.localeCompare(b.tituloAcao, 'pt-BR');
    }
    if (extOrder === 'titulo') {
      return a.tituloAcao.localeCompare(b.tituloAcao, 'pt-BR');
    }
    if (extOrder === 'coordenacao') {
      return a.coordenacaoUnificada.localeCompare(b.coordenacaoUnificada, 'pt-BR');
    }
    return (rankTipo1[a.tipo] || 9) - (rankTipo1[b.tipo] || 9) || a.tituloAcao.localeCompare(b.tituloAcao, 'pt-BR');
  });

  return { pesquisa, extensao };
}

export interface ResumoDocenteDossie {
  docente: DocenteUnificado;
  situacaoMapa: string;
  nivel: string;
  cargo: string;
  licencaProxSem: string;
  ultimoEnvio: string;
  chAlocada: number;
  chLimite: number;
  turmasGrade: AlocacaoGrade[];
  disciplinasMapa: DisciplinaEscolhaRegistro[];
  optativasMapa: OptativaInteresseRegistro[];
  orientacaoMapa: OrientacaoRegistro[];
  pesquisaMapa: PesquisaRegistro[];
  extensaoMapa: ExtensaoRegistro[];
  licencasMapa: LicencaRegistro[];
  afastamentosOficiais: AfastamentoRow[];
  sugestoesMapa: SugestaoRegistro[];
}

export function computeResumoDocente(
  state: UnifiedPlatformState,
  semestre: string,
  docenteNomeOuApelido: string
): ResumoDocenteDossie | null {
  const canon = encontrarDocenteCanonico(docenteNomeOuApelido, state.docentes);
  if (!canon) return null;

  const key = chaveNormalizada(canon.nome);
  const mapa = state.mapaPorSemestre[semestre];
  const grade = state.gradesPorSemestre[semestre] || [];

  const matchNome = (s: string) => {
    const k = chaveNormalizada(s);
    const m = encontrarDocenteCanonico(s, state.docentes);
    return k === key || (m && m.id === canon.id);
  };

  const ident = mapa?.identificacao.find(i => matchNome(i.docente));
  const valManual = mapa?.validacoes.find(v => matchNome(v.nome));

  const turmasGrade = grade.filter(g =>
    g.prof
      .split('/')
      .map(p => p.trim())
      .filter(Boolean)
      .some(p => matchNome(p))
  );
  const chAlocada = turmasGrade.reduce((acc, t) => acc + duracaoHoras(t.hor), 0);
  const chLimite = resolveMaxCH(canon, state.regrasCH, state.padraoCH);

  const afastOficiais = computeActiveAfastamentos(
    state.afastamentos,
    mapa,
    semestre,
    state.docentes
  ).filter(a => matchNome(a.professor));

  const cargoFormatado = ident
    ? formatCargoCompleto(ident.cargo, ident.cargoFuncao, ident.cargoOutro)
    : valManual
    ? formatCargoCompleto(valManual.cargo, valManual.cargoFuncao, valManual.cargoOutro)
    : canon.cargo || 'Não exercendo cargo';

  return {
    docente: canon,
    situacaoMapa: ident ? 'Formulário enviado' : valManual ? 'Validado manualmente' : 'Pendente no Mapa',
    nivel: ident?.nivel || canon.nivel || '—',
    cargo: cargoFormatado,
    licencaProxSem: ident?.licencaProxSem || '—',
    ultimoEnvio: ident?.timestamp || valManual?.dataValidacao || '—',
    chAlocada,
    chLimite,
    turmasGrade,
    disciplinasMapa: (mapa?.disciplinas || []).filter(r => matchNome(r.docente)),
    optativasMapa: (mapa?.optativas || []).filter(r => matchNome(r.docente)),
    orientacaoMapa: (mapa?.orientacao || []).filter(r => matchNome(r.docente)),
    pesquisaMapa: (mapa?.pesquisa || []).filter(
      r => matchNome(r.docente) || r.pesquisadores.toUpperCase().includes(canon.nome)
    ),
    extensaoMapa: (mapa?.extensao || []).filter(
      r => matchNome(r.docente) || r.coordenacao.toUpperCase().includes(canon.nome)
    ),
    licencasMapa: (mapa?.licencas || []).filter(r => matchNome(r.docente)),
    afastamentosOficiais: afastOficiais,
    sugestoesMapa: (mapa?.sugestoes || []).filter(r => matchNome(r.docente))
  };
}

export const TOLERANCIA_CADEIRAS_LUGARES = 8;

export interface CapacidadeAvaliacao {
  sala?: SalaCadastro;
  capacidadeSala?: number;
  moduloCapacidade?: number;
  moduloLabel?: string;
  vagasAlocacao?: number;
  saldoVagas?: number;
  excesso?: number;
  emTolerancia?: boolean;
  excedeLimiteForte?: boolean;
  semAr?: boolean;
  semDatashow?: boolean;
  semHdmi?: boolean;
  semCaixaSom?: boolean;
  contingencialPos?: boolean;
  temAtencao?: boolean;
  notasInfra: string[];
  status: 'adequada' | 'tolerancia' | 'alerta_capacidade' | 'alerta_infra' | 'critica' | 'sem_dados';
  mensagem: string;
}

export function getSalaInfo(
  salaNome: string,
  salas: SalaCadastro[]
): SalaCadastro | undefined {
  const key = chaveNormalizada(salaNome);
  if (!key) return undefined;
  return salas.find(s => chaveNormalizada(s.nome) === key);
}

export function getCapacidadeModuloSala(
  sala: SalaCadastro | undefined,
  moduloSala?: AlocacaoGrade['moduloSala']
): { cap?: number; moduloLabel?: string } {
  if (!sala) return {};
  const isEspAv = chaveNormalizada(sala.nome).includes('espacoavancado');
  if (isEspAv) {
    if (moduloSala === 'cadeiras_brancas') {
      return { cap: 20, moduloLabel: '20 lugares (cadeiras brancas c/ mesa)' };
    }
    if (moduloSala === 'cadeiras_pretas') {
      return { cap: 60, moduloLabel: '60 lugares (cadeiras pretas)' };
    }
    return { cap: sala.capacidade ?? 80, moduloLabel: 'Completo (80 lug.: 20 brancas + 60 pretas)' };
  }
  return { cap: sala.capacidade };
}

/**
 * Evaluates classroom capacity (+8 chairs tolerance band) and 2025/2 ESS infrastructure notes.
 * Purely informational: never blocks commission scheduling decisions.
 */
export function avaliarCapacidadeAlocacao(
  aloc: Pick<AlocacaoGrade, 'sala' | 'vagasEstimadas' | 'cod' | 'per' | 'moduloSala'>,
  salas: SalaCadastro[]
): CapacidadeAvaliacao {
  const sala = getSalaInfo(aloc.sala, salas);
  if (!sala) {
    return {
      notasInfra: [],
      status: 'sem_dados',
      mensagem: aloc.sala ? 'Sala sem capacidade cadastrada.' : 'Sala não definida.'
    };
  }

  const { cap, moduloLabel } = getCapacidadeModuloSala(sala, aloc.moduloSala);
  const vagas =
    typeof aloc.vagasEstimadas === 'number' && aloc.vagasEstimadas > 0
      ? aloc.vagasEstimadas
      : undefined;

  const semAr = Boolean(sala.semArCondicionado || sala.arCondicionado === false);
  const ds = String(sala.datashow || '').toUpperCase();
  const semDatashow = ds === 'N' || ds === 'NAO' || ds === 'NÃO';
  const semHdmi = ds.includes('S/HDMI');
  const semCaixaSom = sala.caixaSom === false;
  const contingencialPos = Boolean(sala.contingencialPos);

  const notasInfra: string[] = [];
  if (semAr) notasInfra.push('Sem ar-condicionado (apenas ventiladores)');
  if (semDatashow) notasInfra.push('Sem datashow instalado');
  else if (semHdmi) notasInfra.push('Datashow sem entrada HDMI (adaptador VGA)');
  if (semCaixaSom) notasInfra.push('Sem caixa de som fixa');
  if (contingencialPos) notasInfra.push('Sala da Pós-Graduação (uso contingencial)');
  if (moduloLabel) notasInfra.push(`Modulação: ${moduloLabel}`);

  if (cap === undefined) {
    return {
      sala,
      moduloLabel,
      semAr,
      semDatashow,
      semHdmi,
      semCaixaSom,
      contingencialPos,
      temAtencao: notasInfra.length > 0,
      notasInfra,
      status: semAr || semDatashow || contingencialPos ? 'alerta_infra' : 'sem_dados',
      mensagem: notasInfra[0] || 'Capacidade não informada.'
    };
  }

  const saldo = vagas !== undefined ? cap - vagas : undefined;
  const excesso = vagas !== undefined && vagas > cap ? vagas - cap : 0;
  const emTolerancia = excesso > 0 && excesso <= TOLERANCIA_CADEIRAS_LUGARES;
  const excedeLimiteForte = excesso > TOLERANCIA_CADEIRAS_LUGARES;
  const temAtencao = notasInfra.length > 0 || excesso > 0 || (saldo !== undefined && saldo <= 3);

  if (excedeLimiteForte) {
    return {
      sala,
      capacidadeSala: cap,
      moduloCapacidade: cap,
      moduloLabel,
      vagasAlocacao: vagas,
      saldoVagas: saldo,
      excesso,
      emTolerancia: false,
      excedeLimiteForte: true,
      semAr,
      semDatashow,
      semHdmi,
      semCaixaSom,
      contingencialPos,
      temAtencao: true,
      notasInfra,
      status: 'critica',
      mensagem: `${vagas} vagas estimadas excedem ${cap} lugares em +${excesso} (acima da tolerância de +${TOLERANCIA_CADEIRAS_LUGARES}). Sugere-se troca de sala, permuta de turma ou desdobramento.`
    };
  }

  if (emTolerancia) {
    return {
      sala,
      capacidadeSala: cap,
      moduloCapacidade: cap,
      moduloLabel,
      vagasAlocacao: vagas,
      saldoVagas: saldo,
      excesso,
      emTolerancia: true,
      excedeLimiteForte: false,
      semAr,
      semDatashow,
      semHdmi,
      semCaixaSom,
      contingencialPos,
      temAtencao: true,
      notasInfra,
      status: 'tolerancia',
      mensagem: `+${excesso} lugar(es) sobre ${cap} cadeiras (tolerância até +${TOLERANCIA_CADEIRAS_LUGARES} · contornável com empréstimo pontual de cadeiras).`
    };
  }

  if (semAr || semDatashow || contingencialPos || semCaixaSom || semHdmi) {
    return {
      sala,
      capacidadeSala: cap,
      moduloCapacidade: cap,
      moduloLabel,
      vagasAlocacao: vagas,
      saldoVagas: saldo,
      excesso: 0,
      emTolerancia: false,
      excedeLimiteForte: false,
      semAr,
      semDatashow,
      semHdmi,
      semCaixaSom,
      contingencialPos,
      temAtencao: true,
      notasInfra,
      status: 'alerta_infra',
      mensagem: `${cap} lugares · ${notasInfra.join(' · ')}.`
    };
  }

  if (vagas !== undefined && saldo !== undefined && saldo <= 3) {
    return {
      sala,
      capacidadeSala: cap,
      moduloCapacidade: cap,
      moduloLabel,
      vagasAlocacao: vagas,
      saldoVagas: saldo,
      excesso: 0,
      emTolerancia: false,
      excedeLimiteForte: false,
      semAr,
      semDatashow,
      semHdmi,
      semCaixaSom,
      contingencialPos,
      temAtencao: true,
      notasInfra,
      status: 'alerta_capacidade',
      mensagem: `Lotação próxima do limite (${vagas}/${cap} · folga de ${saldo}).`
    };
  }

  return {
    sala,
    capacidadeSala: cap,
    moduloCapacidade: cap,
    moduloLabel,
    vagasAlocacao: vagas,
    saldoVagas: saldo,
    excesso: 0,
    emTolerancia: false,
    excedeLimiteForte: false,
    semAr,
    semDatashow,
    semHdmi,
    semCaixaSom,
    contingencialPos,
    temAtencao: false,
    notasInfra,
    status: 'adequada',
    mensagem:
      vagas !== undefined
        ? `Adequada (${vagas}/${cap} lugares · folga ${saldo}).`
        : `${cap} lugares${moduloLabel ? ` · ${moduloLabel}` : sala.detalheMobiliario ? ` · ${sala.detalheMobiliario}` : ''}.`
  };
}

export function sugerirSalasPorCapacidade(
  vagasNecessarias: number,
  salas: SalaCadastro[],
  somenteClimatizadas = false
): SalaCadastro[] {
  return [...salas]
    .filter(s => {
      if (somenteClimatizadas && (s.semArCondicionado || s.arCondicionado === false)) return false;
      if (typeof s.capacidade !== 'number') return true;
      return s.capacidade >= Math.max(0, vagasNecessarias);
    })
    .sort((a, b) => (a.capacidade ?? 999) - (b.capacidade ?? 999));
}

export interface SugestaoAcaoSala {
  tipo: 'trocar_sala' | 'permutar_turma' | 'abrir_turma';
  titulo: string;
  detalhe: string;
  salaDestino?: string;
  alocacaoParceiraId?: number;
}

/**
 * Generates non-blocking action suggestions for a class allocation:
 * - Free larger/climatized room in the exact same day & overlapping time slot
 * - Mutually beneficial room swap with a smaller class occupying a larger room in the same slot
 */
export function sugerirAcoesSalaAlocacao(
  aloc: AlocacaoGrade,
  grade: AlocacaoGrade[],
  salas: SalaCadastro[]
): SugestaoAcaoSala[] {
  const vagas = aloc.vagasEstimadas || 0;
  const evalAtual = avaliarCapacidadeAlocacao(aloc, salas);
  const ocupadasNoSlot = grade.filter(
    g => g.id !== aloc.id && g.dia === aloc.dia && hoursOverlap(g.hor, aloc.hor)
  );
  const salasOcupadasSet = new Set(ocupadasNoSlot.map(g => chaveNormalizada(g.sala)));
  const capAtual = evalAtual.capacidadeSala ?? 0;

  const sugestoes: SugestaoAcaoSala[] = [];

  // 1. Free better rooms on the exact same slot
  const livres = salas
    .filter(s => {
      if (salasOcupadasSet.has(chaveNormalizada(s.nome))) return false;
      const cap = s.capacidade ?? 0;
      const precisaMaisLugar = vagas > capAtual && cap >= Math.max(vagas - TOLERANCIA_CADEIRAS_LUGARES, capAtual + 1);
      const melhoraClima = evalAtual.semAr && !s.semArCondicionado && cap >= Math.max(vagas - TOLERANCIA_CADEIRAS_LUGARES, capAtual);
      const melhoraInfra = evalAtual.contingencialPos && !s.contingencialPos && cap >= Math.max(vagas - TOLERANCIA_CADEIRAS_LUGARES, 15);
      return precisaMaisLugar || melhoraClima || melhoraInfra;
    })
    .sort((a, b) => (a.capacidade ?? 999) - (b.capacidade ?? 999))
    .slice(0, 3);

  for (const s of livres) {
    sugestoes.push({
      tipo: 'trocar_sala',
      titulo: `Mover para Sala ${s.nome} (${s.capacidade || '?'} lug.)`,
      detalhe: `Livre no mesmo dia e horário (${aloc.hor})${s.arCondicionado ? ' · c/ AC' : ''}${s.datashow && s.datashow !== 'N' ? ` · ${s.datashow}` : ''}.`,
      salaDestino: s.nome
    });
  }

  // 2. Room swap with another class on the same slot
  if (vagas > 0 || evalAtual.semAr) {
    for (const outra of ocupadasNoSlot) {
      if (!outra.sala || chaveNormalizada(outra.sala) === chaveNormalizada(aloc.sala)) continue;
      const sOutra = getSalaInfo(outra.sala, salas);
      if (!sOutra || typeof sOutra.capacidade !== 'number') continue;
      const vagasOutra = outra.vagasEstimadas || 0;
      const outraCabeNaAtual = capAtual > 0 && (vagasOutra === 0 || vagasOutra <= capAtual);
      const atualMelhora =
        (vagas > capAtual && sOutra.capacidade > capAtual && sOutra.capacidade >= vagas - TOLERANCIA_CADEIRAS_LUGARES) ||
        (evalAtual.semAr && !sOutra.semArCondicionado && sOutra.capacidade >= capAtual);
      if (outraCabeNaAtual && atualMelhora) {
        sugestoes.push({
          tipo: 'permutar_turma',
          titulo: `Permutar sala com ${toCodCompleto(outra.cod)} ${outra.turma} (Sala ${outra.sala})`,
          detalhe: `Sala ${outra.sala} (${sOutra.capacidade} lug.) acomoda melhor esta turma enquanto ${toCodCompleto(outra.cod)} ocupa a Sala ${aloc.sala} (${capAtual} lug.).`,
          salaDestino: outra.sala,
          alocacaoParceiraId: outra.id
        });
        if (sugestoes.length >= 5) break;
      }
    }
  }

  if (vagas > 60) {
    sugestoes.push({
      tipo: 'abrir_turma',
      titulo: 'Sugerir 2ª turma (acima de 60 alunos)',
      detalhe: `Demanda estimada (${vagas}) supera o limite padrão de 60 alunos/turma; avaliar abertura de segunda turma com o mesmo ou outro docente.`
    });
  }

  return sugestoes;
}

export interface ProjecaoAnaliseItem {
  projecao: ProjecaoDisciplinaCurso;
  turmasAlocadasVesp: AlocacaoGrade[];
  turmasAlocadasNot: AlocacaoGrade[];
  turmasAlocadasTotal: number;
  alunosPorTurmaMax: number;
  statusLimite: 'ok' | 'alerta_60' | 'abrir_segunda_turma' | 'sem_alocacao' | 'campo_estagio';
  recomendacao: string;
}

/**
 * Cross-checks Course Coordination student projection (e.g. 2027.1 PDF) against active Grade allocations.
 * Cap rule: <=60 normal; >60..65 alert; >65 strongly suggests opening a 2nd section (except field Estágio).
 */
export function computeProjecaoVsGrade(
  projecoes: ProjecaoDisciplinaCurso[],
  grade: AlocacaoGrade[],
  _catalogo?: DisciplinaCatalogo[]
): ProjecaoAnaliseItem[] {
  return projecoes
    .filter(pr => !isDisciplinaOcultaTcc(pr.codigo))
    .map(pr => {
    const codTarget = toCodCurto(pr.codigo);
    const codAlt = pr.codigoAlternativoPdf ? toCodCurto(pr.codigoAlternativoPdf) : '';
    const isEstagioCampo = codTarget === '287' || codTarget === '288';

    const matched = grade.filter(g => {
      const gc = toCodCurto(g.cod);
      return gc === codTarget || (codAlt && gc === codAlt && !isEstagioCampo);
    });

    const turmasAlocadasVesp = matched.filter(g => /^1[46]/.test(g.hor));
    const turmasAlocadasNot = matched.filter(g => !/^1[46]/.test(g.hor));
    const turmasAlocadasTotal = matched.length;

    if (isEstagioCampo) {
      return {
        projecao: pr,
        turmasAlocadasVesp,
        turmasAlocadasNot,
        turmasAlocadasTotal,
        alunosPorTurmaMax: pr.previsaoTotal,
        statusLimite: 'campo_estagio',
        recomendacao: `Estágio em campo (${pr.previsaoTotal} alunos previstos), distribuído entre supervisores/oficinas SAE.`
      };
    }

    const totalPrevisto = pr.previsaoTotal || 0;
    const turmasPrevTotal = Math.max(1, (pr.turmasVespPrevistas || 0) + (pr.turmasNotPrevistas || 0));
    const divisor = turmasAlocadasTotal > 0 ? turmasAlocadasTotal : turmasPrevTotal;
    const mediaAlunos = Math.ceil(totalPrevisto / Math.max(1, divisor));

    let statusLimite: ProjecaoAnaliseItem['statusLimite'] = 'ok';
    let recomendacao = `Dentro do teto padrão (~${mediaAlunos} alunos/turma).`;

    if (turmasAlocadasTotal === 0 && !pr.codigo.startsWith('G')) {
      statusLimite = mediaAlunos > 65 ? 'abrir_segunda_turma' : 'sem_alocacao';
      recomendacao =
        mediaAlunos > 65
          ? `Projeção de ${mediaAlunos} alunos/turma (>65): ao alocar, prever abertura de 2ª turma.`
          : `Sem turma SSN alocada na Grade ativa (previsão de ${totalPrevisto} alunos).`;
    } else if (mediaAlunos > 65) {
      statusLimite = 'abrir_segunda_turma';
      recomendacao = `Média estimada de ${mediaAlunos} alunos/turma (>65): recomendável abrir segunda turma (mesmo ou outro docente).`;
    } else if (mediaAlunos > 60 || pr.excedentesNoturno) {
      statusLimite = 'alerta_60';
      recomendacao = pr.excedentesNoturno
        ? `Excedentes sinalizados no Noturno (${mediaAlunos} alunos/turma · teto máximo 65): monitorar abertura de 2ª turma.`
        : `Média de ${mediaAlunos} alunos/turma (entre 61 e 65): próximo ao teto; avaliar 2ª turma.`;
    }

    return {
      projecao: pr,
      turmasAlocadasVesp,
      turmasAlocadasNot,
      turmasAlocadasTotal,
      alunosPorTurmaMax: mediaAlunos,
      statusLimite,
      recomendacao
    };
  });
}

export interface PrevisaoFormularioItem {
  docente: string;
  apelido: string;
  probabilidadeLicenca: 'Alta' | 'Media' | 'Baixa';
  motivoLicenca: string;
  aptidaoOptativa: string;
  diasMaisFrequentes: string[];
  disciplinasRecorrentes: string[];
}

export interface PrevisaoFormularioResumo {
  semestreAlvo: string;
  totalAnalisados: number;
  possiveisLicencas: PrevisaoFormularioItem[];
  rankingDiasPreferenciais: Array<{ dia: string; contagem: number }>;
  disciplinasMaisRecorrentes: Array<{ codigo: string; nome: string; ocorrencias: number }>;
  itensDocentes: PrevisaoFormularioItem[];
}

export function computePrevisaoFormulario(
  state: UnifiedPlatformState,
  semestreAlvo: string
): PrevisaoFormularioResumo {
  const anoAlvo = String(semestreAlvo || '2027.1').split('.')[0];
  const dayCounts = new Map<string, number>();
  const discCounts = new Map<string, { codigo: string; nome: string; ocorrencias: number }>();

  for (const m of Object.values(state.mapaPorSemestre)) {
    for (const d of m.disciplinas) {
      const cod = toCodCompleto(d.codDisciplina);
      if (cod && cod !== 'DISPENSADO' && !isDisciplinaOcultaTcc(cod)) {
        const cur = discCounts.get(cod) || { codigo: cod, nome: d.disciplina, ocorrencias: 0 };
        cur.ocorrencias++;
        discCounts.set(cod, cur);
      }
      for (const dia of d.diasPreferenciais || []) {
        dayCounts.set(dia, (dayCounts.get(dia) || 0) + 1);
      }
      if (d.criterioComissao) {
        dayCounts.set('Comissão', (dayCounts.get('Comissão') || 0) + 1);
      }
    }
    for (const op of m.optativas) {
      for (const dia of op.diasSemana || []) {
        dayCounts.set(dia, (dayCounts.get(dia) || 0) + 1);
      }
    }
  }

  for (const h of state.historicoSemestres || []) {
    for (const [k, v] of Object.entries(h.preferenciasDias || {})) {
      if (v > 0 && !dayCounts.has(k)) dayCounts.set(k, v);
    }
  }

  const itensDocentes: PrevisaoFormularioItem[] = state.docentes
    .filter(d => d.ativo)
    .map(doc => {
      const kDoc = chaveNormalizada(doc.nome);
      const temAfastAno = state.afastamentos.some(af => {
        const m = encontrarDocenteCanonico(af.professor, state.docentes);
        return (m?.id === doc.id || chaveNormalizada(af.professor) === kDoc) && String(af.ano) === anoAlvo;
      });
      const licDecl = Object.values(state.mapaPorSemestre)
        .flatMap(m => m.licencas)
        .find(l => chaveNormalizada(l.docente) === kDoc && !/^não tenho|^nao tenho/i.test(l.modalidade));

      const diasDoc = new Map<string, number>();
      const discDoc = new Map<string, number>();
      for (const m of Object.values(state.mapaPorSemestre)) {
        for (const r of m.disciplinas) {
          if (chaveNormalizada(r.docente) !== kDoc) continue;
          const cod = toCodCompleto(r.codDisciplina);
          if (cod && cod !== 'DISPENSADO' && !isDisciplinaOcultaTcc(cod)) discDoc.set(cod, (discDoc.get(cod) || 0) + 1);
          for (const d of r.diasPreferenciais || []) {
            diasDoc.set(d, (diasDoc.get(d) || 0) + 1);
          }
        }
      }

      const filaItem = state.filaOptativas.find(f => {
        const m = encontrarDocenteCanonico(f.docente, state.docentes);
        return m?.id === doc.id || chaveNormalizada(f.docente) === kDoc;
      });

      const probabilidadeLicenca: PrevisaoFormularioItem['probabilidadeLicenca'] = temAfastAno
        ? 'Alta'
        : licDecl
        ? 'Media'
        : 'Baixa';

      return {
        docente: doc.nome,
        apelido: doc.apelido,
        probabilidadeLicenca,
        motivoLicenca: temAfastAno
          ? `Afastamento registrado para ${anoAlvo}`
          : licDecl
          ? `Sinalizou interesse prévio (${licDecl.modalidade})`
          : 'Sem indício de licença no histórico recente',
        aptidaoOptativa: filaItem ? `#${filaItem.posicao || '?'} (${filaItem.statusFila || 'fila'})` : 'Sem fila ativa',
        diasMaisFrequentes: Array.from(diasDoc.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([dia]) => dia),
        disciplinasRecorrentes: Array.from(discDoc.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([cod]) => cod)
      };
    });

  return {
    semestreAlvo,
    totalAnalisados: itensDocentes.length,
    possiveisLicencas: itensDocentes.filter(i => i.probabilidadeLicenca !== 'Baixa'),
    rankingDiasPreferenciais: Array.from(dayCounts.entries())
      .map(([dia, contagem]) => ({ dia, contagem }))
      .sort((a, b) => b.contagem - a.contagem),
    disciplinasMaisRecorrentes: Array.from(discCounts.values())
      .sort((a, b) => b.ocorrencias - a.ocorrencias)
      .slice(0, 12),
    itensDocentes
  };
}

export function captureHistoricoSnapshot(
  state: UnifiedPlatformState,
  semestre: string
): HistoricoSemestreSnapshot {
  const mapa = state.mapaPorSemestre[semestre];
  const grade = state.gradesPorSemestre[semestre] || [];
  const prefDias: HistoricoSemestreSnapshot['preferenciasDias'] = {
    Seg: 0,
    Ter: 0,
    Qua: 0,
    Qui: 0,
    Sex: 0,
    Comissão: 0
  };
  let vesp = 0;
  let not = 0;
  let ambas = 0;

  if (mapa) {
    for (const d of mapa.disciplinas) {
      if (d.turno === 'Vespertino') vesp++;
      else if (d.turno === 'Noturno') not++;
      else if (d.turno === 'Ambas') ambas++;
      if (d.criterioComissao) prefDias['Comissão']++;
      for (const dia of d.diasPreferenciais || []) {
        if (dia === 'Seg' || dia === 'Ter' || dia === 'Qua' || dia === 'Qui' || dia === 'Sex') {
          prefDias[dia]++;
        }
      }
    }
    for (const op of mapa.optativas) {
      for (const dia of op.diasSemana || []) {
        if (dia === 'Seg' || dia === 'Ter' || dia === 'Qua' || dia === 'Qui' || dia === 'Sex') {
          prefDias[dia]++;
        }
      }
    }
  }

  return {
    semestre,
    capturadoEm: nowFormatted(),
    totalRespondentes: new Set((mapa?.identificacao || []).map(i => chaveNormalizada(i.docente))).size,
    totalAlocacoes: grade.length,
    preferenciasDias: prefDias,
    turnoPreferidoCounts: { vespertino: vesp, noturno: not, ambas },
    optativasConfirmadas: (mapa?.optativas || []).filter(
      o => o.confirmado === 'Sim' && !/não tenho/i.test(o.nucleo)
    ).length,
    licencasPrevistas: (mapa?.licencas || []).filter(l => !/^não tenho|^nao tenho/i.test(l.modalidade)).length,
    observacoes: state.origemGrades[semestre] || `Snapshot capturado da grade ${semestre}`
  };
}

export function buildDossiesAnuaisAno(
  state: UnifiedPlatformState,
  ano: string
): DossieAnualRegistro[] {
  const semsAno = [`${ano}.1`, `${ano}.2`].filter(
    s => (state.mapaPorSemestre[s] && state.mapaPorSemestre[s].identificacao.length > 0) || (state.gradesPorSemestre[s] && state.gradesPorSemestre[s].length > 0)
  );
  const semsUsados = semsAno.length ? semsAno : [state.semestreAtivo];

  return sortRecords(
    state.docentes.filter(d => d.ativo),
    d => d.nome,
    'asc'
  ).map(doc => {
    const kDoc = chaveNormalizada(doc.nome);
    const turmasMinistradas: string[] = [];
    let chTotal = 0;
    const pesquisasSet = new Set<string>();
    const extensoesSet = new Set<string>();
    const bolsistasSet = new Set<string>();
    const licencasSet = new Set<string>();
    let orientacaoLast = 'Sem registro de orientação no ano.';

    for (const sem of semsUsados) {
      const grade = state.gradesPorSemestre[sem] || [];
      for (const g of grade) {
        const matchProf = g.prof
          .split('/')
          .map(p => p.trim())
          .some(p => {
            const c = encontrarDocenteCanonico(p, state.docentes);
            return c?.id === doc.id || chaveNormalizada(p) === kDoc;
          });
        if (matchProf) {
          turmasMinistradas.push(`${toCodCompleto(g.cod)} ${g.turma} (${g.per} · ${sem})`);
          chTotal += duracaoHoras(g.hor);
        }
      }

      const mapa = state.mapaPorSemestre[sem];
      if (!mapa) continue;

      const ori = mapa.orientacao.find(o => chaveNormalizada(o.docente) === kDoc);
      if (ori) {
        orientacaoLast = `${sem}: ${ori.orientandosAtuais} grad. · ${ori.orientandosPosGraduacao} pós · +${ori.vagasProximoPeriodo} vagas`;
      }
      for (const p of mapa.pesquisa) {
        if (chaveNormalizada(p.docente) === kDoc || chaveNormalizada(p.pesquisadores).includes(kDoc)) {
          const prefixo = p.tipoPesquisa === 'Projeto Isolado' ? 'Projeto Isolado' : 'Grupo';
          pesquisasSet.add(`${prefixo}: ${p.nucleoGrupo}${p.qtdBolsistas ? ` (${p.qtdBolsistas} bols.)` : ''}`);
          if (p.nomesBolsistas) {
            bolsistasSet.add(`${p.nomesBolsistas} (${sem})`);
          }
        }
      }
      for (const ex of mapa.extensao) {
        if (chaveNormalizada(ex.docente) === kDoc || chaveNormalizada(ex.coordenacao).includes(kDoc)) {
          extensoesSet.add(`${ex.tipo}: ${ex.tituloAcao}`);
        }
      }
      for (const lic of mapa.licencas) {
        if (chaveNormalizada(lic.docente) === kDoc && !/^não tenho|^nao tenho/i.test(lic.modalidade)) {
          licencasSet.add(`${lic.modalidade} (${lic.ano})`);
        }
      }
    }

    return {
      id: `dos-${ano}-${doc.id}`,
      ano,
      docente: doc.nome,
      apelido: doc.apelido,
      nivel: doc.nivel || '—',
      cargo: doc.cargo || 'Não exercendo cargo',
      semestresPresentes: semsUsados,
      chAnualEstimada: chTotal,
      turmasMinistradas,
      orientacoesResumo: orientacaoLast,
      pesquisasResumo: Array.from(pesquisasSet),
      extensoesResumo: Array.from(extensoesSet),
      bolsistasCreditados: Array.from(bolsistasSet),
      licencasAno: Array.from(licencasSet)
    };
  });
}


