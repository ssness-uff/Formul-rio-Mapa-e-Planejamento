import test from 'node:test';
import assert from 'node:assert/strict';
import {
  agregarLacunasSemestreAnterior,
  applyFeederSubmission,
  avaliarCapacidadeAlocacao,
  buildDossiesAnuaisAno,
  buildSafeCsv,
  buildSafeExportPayload,
  captureHistoricoSnapshot,
  clonarBaseSemestre,
  computeActiveAfastamentos,
  computeCoberturaObrigatorias,
  computeComparacaoSemestres,
  computeCrossProjectAlerts,
  computeDemandaMapa,
  computeDossiePesquisaExtensao,
  computeFilaCrossCheck,
  computeGradeConflicts,
  computeHorasDocente,
  computeOptativasSimulacaoOculta,
  computePrevisaoFormulario,
  computeProjecaoVsGrade,
  computeResumoDocente,
  construirGradeDoFormulario,
  criarSemestrePeloFormulario,
  duracaoHoras,
  getCapacidadeModuloSala,
  getNomeDisciplinaGrade,
  groupDisciplinasMapa,
  isAfastamentoAtivoNoSemestre,
  reorderFilaOptativas,
  simularGradePeloFormulario,
  sugerirAcoesSalaAlocacao,
  sugerirSalasPorCapacidade,
  TOLERANCIA_CADEIRAS_LUGARES,
  validateFormSubmission
} from './integration';
import { buildPrintableHtmlDocument } from '../utils/printSheet';
import { buildCommandItems, searchCommandItems } from './commandSearch';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PROJETO_2_CODE_GS, PROJETO_2_INDEX_HTML } from './appsScriptTemplates';
import { patchExternalFormHtml } from './formHtmlPatcher';
import { buildDynamicManuals, buildStandaloneManualHtml } from './manualBuilder';
import {
  DEFAULT_SHEET_IDS,
  describePendingWriteTargets,
  extractSpreadsheetId,
  mapRowsWithHeadersZeroPii
} from '../services/googleSheetsSync';
import {
  emailInstitucionalValido,
  encontrarDocenteCanonico,
  escapeHtml,
  formatarNomeProprioPt,
  formatarTextoPadraoPt,
  formatCargoCompleto,
  gerarCodigoTurmaOptativa,
  isDisciplinaOcultaTcc,
  normSemestre,
  redactSensitiveFields,
  sanitizeCsvCell,
  sliceProgressive,
  sortRecords,
  toCodCompleto,
  toCodCurto
} from './normalization';
import {
  createInitialPlatformState,
  INITIAL_CRITERIOS_FILA,
  INITIAL_DRIVE_LINKS,
  INITIAL_SALAS
} from './seedData';
import type { FormFeederPayload } from './types';

function makeValidPayload(overrides: Partial<FormFeederPayload> = {}): FormFeederPayload {
  return {
    semestre: '2026.2',
    identificacao: {
      email: 'docente.teste@id.uff.br',
      nome: 'ADRIANA RAMOS',
      nivel: 'Associado II',
      cargo: 'Não exercendo cargo',
      cress: 'CRESS-RJ 99999',
      substSiape: '1234567'
    },
    disciplinasDispensado: false,
    disciplinasGraduacao: [
      { codigo: 'SSN00291', nome: 'FUNDAMENTOS I', turno: 'Vespertino' },
      { codigo: 'SSN00292', nome: 'FUNDAMENTOS II', turno: 'Noturno' },
      { codigo: 'SSN00295', nome: 'ÉTICA PROFISSIONAL', turno: 'Ambas' },
      { codigo: 'SSN00309', nome: 'POLÍTICA SOCIAL I - A', turno: 'Vespertino' }
    ],
    optativas: {
      nucleo: 'Fundamentos do Serviço Social.',
      disciplina: 'Serviço Social e Lutas Sociais',
      turno: 'Noturno',
      confirmado: true
    },
    orientacao: {
      possibilidades: '2',
      orientandosAtual: '3',
      temasInteresse: ['Política Social', 'Trabalho'],
      orientandosPosAtual: '1'
    },
    pesquisa: [
      {
        nucleo: 'NETESS',
        pesquisadores: 'ADRIANA RAMOS',
        docentesExternos: '',
        linhas: 'Trabalho e Educação',
        possuiBolsistas: 'Sim',
        tipoBolsa: 'PIBIC'
      }
    ],
    extensao: [],
    licenca: {
      resposta: 'Pós-Doutorado',
      ano: '2026'
    },
    sugestoes: 'Priorizar sala acessível no Bloco E.',
    ...overrides
  };
}

test('zero PII leaks into client state, seed data, or safe exports', () => {
  const state = createInitialPlatformState();
  const serialized = JSON.stringify(state);
  assert.equal(/"(siape|substSiape|substitutoSiape|cress)"\s*:/i.test(serialized), false, 'State JSON must not expose SIAPE or CRESS property keys');
  assert.equal(/\bCRESS-RJ\b/.test(serialized), false, 'State JSON must not expose CRESS numbers');
  assert.equal(/"email"\s*:\s*"[^"]+@/i.test(serialized), false, 'State JSON must not expose personal docente emails');

  const safeObj = buildSafeExportPayload({
    docente: 'ADRIANA RAMOS',
    siape: '1234567',
    email: 'adriana@id.uff.br',
    cress: '12345',
    substitutoSiape: '7654321',
    cargo: 'Não exercendo cargo'
  });
  assert.equal('siape' in safeObj, false);
  assert.equal('email' in safeObj, false);
  assert.equal('cress' in safeObj, false);
  assert.equal('substitutoSiape' in safeObj, false);
  assert.equal(safeObj.docente, 'ADRIANA RAMOS');

  const redactedNested = redactSensitiveFields([{ nome: 'Teste', SIAPE: '999999', 'E-mail': 'a@uff.br' }]);
  assert.deepEqual(redactedNested, [{ nome: 'Teste' }]);
});

test('CSV formula injection and HTML XSS payloads are neutralized', () => {
  assert.equal(sanitizeCsvCell('=CMD|"/C calc"!A0'), `"'=CMD|""/C calc""!A0"`);
  assert.equal(sanitizeCsvCell('+2+5'), `"'+2+5"`);
  assert.equal(sanitizeCsvCell('-10'), `"'-10"`);
  assert.equal(sanitizeCsvCell('@SUM(A1:A2)'), `"'@SUM(A1:A2)"`);

  const csv = buildSafeCsv(['Docente', 'Observacao'], [['MARCO', '=HYPERLINK("http://evil")']]);
  assert.ok(csv.includes(`"'=HYPERLINK(""http://evil"")"`));

  const escaped = escapeHtml(`<script>alert("xss")</script> & 'test'`);
  assert.equal(escaped.includes('<script>'), false);
  assert.ok(escaped.includes('&lt;script&gt;'));
});

test('institutional email domain, deadline, and length validation rules enforce boundaries', () => {
  const state = createInitialPlatformState();

  assert.equal(emailInstitucionalValido('prof@id.uff.br'), true);
  assert.equal(emailInstitucionalValido('prof@uff.br'), true);
  assert.equal(emailInstitucionalValido('prof@gmail.com'), false);
  assert.equal(emailInstitucionalValido('prof@uff.br.evil.com'), false);

  const badEmail = validateFormSubmission(
    makeValidPayload({
      identificacao: {
        email: 'invasor@gmail.com',
        nome: 'ADRIANA RAMOS',
        nivel: 'Adjunto',
        cargo: 'Não exercendo cargo'
      }
    }),
    state.docentes
  );
  assert.equal(badEmail.ok, false);
  assert.ok(badEmail.errors.some(e => e.includes('@uff.br')));

  const closedWindow = validateFormSubmission(makeValidPayload(), state.docentes, {
    enforceDeadline: true
  });
  assert.equal(closedWindow.ok, false);

  const longCaps = validateFormSubmission(
    makeValidPayload({
      identificacao: {
        email: 'prof@id.uff.br',
        nome: 'ADRIANA RAMOS',
        nivel: 'Titular',
        cargo: 'Outro Cargo UFF limitante de hora em Sala de Aula',
        cargoOutro: 'X'.repeat(45)
      },
      licenca: {
        resposta: 'Outro',
        ano: '2026',
        outro: 'Y'.repeat(25)
      }
    }),
    state.docentes
  );
  assert.equal(longCaps.ok, false);
  assert.ok(longCaps.errors.some(e => e.includes('40')));
  assert.ok(longCaps.errors.some(e => e.includes('20')));
});

test('discipline code & canonical docente deduplication unify both projects', () => {
  assert.equal(toCodCurto('SSN00298'), '298');
  assert.equal(toCodCurto('ssn298'), '298');
  assert.equal(toCodCompleto('298'), 'SSN00298');
  assert.equal(toCodCompleto('DISPENSADO'), 'DISPENSADO');
  assert.equal(normSemestre('2026-2'), '2026.2');
  assert.equal(normSemestre('2/2026'), '2026.2');

  const state = createInitialPlatformState();
  const camilas = state.docentes.filter(d => d.nome.includes('CAMILA CARDUZ'));
  assert.equal(camilas.length, 1, 'Duplicate Camila Carduz entry must be deduplicated');

  const jacq = encontrarDocenteCanonico('JACQUELINE ALINE BOTELHO LIMA BARBOZA', state.docentes);
  assert.ok(jacq);
  assert.equal(jacq.apelido, 'Jacqueline Botelho');
});

test('feeder submission propagates into Mapa, Cargo sync, Afastamentos & Cross-Project Alerts without leaking PII', () => {
  const initial = createInitialPlatformState();
  // Assign Adriana Ramos a class in 2026.2 Grade (292 A1) and submit a Pós-Doutorado license for 2026 via feeder
  const { state: nextState, validation } = applyFeederSubmission(initial, makeValidPayload());
  assert.equal(validation.ok, true);

  const serializedNext = JSON.stringify(nextState);
  assert.equal(serializedNext.includes('docente.teste@id.uff.br'), false, 'Feeder email must never be persisted in client state');
  assert.equal(serializedNext.includes('CRESS-RJ 99999'), false, 'CRESS must never be persisted in client state');
  assert.equal(serializedNext.includes('1234567'), false, 'SIAPE must never be persisted in client state');

  const demanda = computeDemandaMapa(nextState.mapaPorSemestre['2026.2'], nextState.docentes);
  assert.ok(demanda.porCodigo['291']?.interessados.some(i => i.apelido === 'Adriana Ramos'));

  const afast = computeActiveAfastamentos(
    nextState.afastamentos,
    nextState.mapaPorSemestre['2026.2'],
    '2026.2',
    nextState.docentes
  );
  assert.ok(
    afast.some(a => a.professor === 'Adriana Ramos' && a.origem === 'Previsto no Mapa'),
    'Planned leave from Mapa should appear as Previsto no Mapa in Planejamento'
  );

  const alerts = computeCrossProjectAlerts(nextState, '2026.2');
  assert.ok(
    alerts.some(a => a.tipo === 'licenca_conflito_grade' && a.docente.includes('ADRIANA RAMOS')),
    'Leave from Mapa colliding with Adriana Ramos allocation in Grade 2026.2 must emit cross-project alert'
  );

  const fila = computeFilaCrossCheck(
    nextState.filaOptativas,
    nextState.gradesPorSemestre['2026.2'],
    nextState.mapaPorSemestre['2026.2'],
    nextState.docentes
  );
  assert.ok(fila.length >= 26);
});

test('schedule conflict detection catches simultaneous room and faculty overlaps', () => {
  const state = createInitialPlatformState();
  const sampleGrade = [
    ...state.gradesPorSemestre['2026.2'],
    {
      id: 9991,
      cod: '299',
      turma: 'X1',
      sala: '414', // Same room & time (5, 14-18) as 321 K2!
      dia: 5 as const,
      hor: '14-18',
      prof: 'Kátia Lima', // Also same docente as 321 K2!
      per: '1V',
      x: ''
    }
  ];

  const conflicts = computeGradeConflicts(sampleGrade, state.docentes);
  assert.ok(conflicts.has(9991));
  const reasons = conflicts.get(9991)!.map(c => c.motivo).join(' ');
  assert.ok(reasons.includes('Choque de sala'));
  assert.ok(reasons.includes('Docente em dois locais'));
});

test('docente CH rules respect administrative cargo caps and progressive slice limits', () => {
  const state = createInitialPlatformState();
  const cargas = computeHorasDocente(
    state.gradesPorSemestre['2026.2'],
    state.docentes,
    state.regrasCH,
    state.padraoCH
  );
  const marco = cargas.find(c => c.docente.apelido === 'Marco Pestana');
  assert.ok(marco);
  assert.equal(marco.limiteCH, 4, 'Chefia de Departamento SSN must enforce 4h CH limit');

  const chunk = sliceProgressive(state.gradesPorSemestre['2026.2'], 20);
  assert.equal(chunk.visible.length, 20);
  assert.equal(chunk.hasMore, true);
  assert.equal(chunk.remaining, state.gradesPorSemestre['2026.2'].length - 20);
});

test('2027.1 is built Form-First with selective 2026.2 gap aggregation and supports perennial cycles', () => {
  const state = createInitialPlatformState();
  assert.equal(state.semestreAtivo, '2027.1');
  assert.equal(state.semestreComparacao, '2026.2');
  assert.equal(state.origemGrades['2027.1'], 'Formulário 2027.1 (agregação seletiva 2026.2)');
  assert.equal(state.statusGrades['2027.1'], 'rascunho');
  assert.equal(state.statusGrades['2026.2'], 'confirmado');
  assert.ok((state.mapaPorSemestre['2027.1']?.identificacao.length || 0) >= 10);

  // Create 2027.2 Form-First without wholesale cloning
  const formSem = criarSemestrePeloFormulario(state, '2027.2');
  assert.equal(formSem.semestreAtivo, '2027.2');
  assert.equal(formSem.semestreComparacao, '2027.1');
  assert.equal(formSem.origemGrades['2027.2'], 'Formulário 2027.2 (construção progressiva)');
  assert.equal(formSem.gradesPorSemestre['2027.2'].length, 0);

  // Build from form (when answers arrive) & selectively aggregate only specific codes from 2026.2
  const withGaps = agregarLacunasSemestreAnterior(formSem, '2026.2', '2027.2', {
    modo: 'codigos_especificos',
    codigosSelecionados: ['291']
  });
  assert.ok(withGaps.gradesPorSemestre['2027.2'].some(r => r.cod === 'SSN00291'));
  assert.equal(
    withGaps.gradesPorSemestre['2027.2'].every(r => r.cod === 'SSN00291' && r.origem === 'lacuna_anterior'),
    true
  );

  // construirGradeDoFormulario preserves existing selective gaps while prioritizing form answers
  const rebuilt = construirGradeDoFormulario(state, '2027.1');
  assert.ok(rebuilt.gradesPorSemestre['2027.1'].some(r => r.origem === 'formulario'));

  // Legacy full clone still functions when explicitly requested
  const cloned = clonarBaseSemestre(state, '2027.1', '2028.1');
  assert.equal(cloned.origemGrades['2028.1'], 'Base 2027.1');
  assert.equal(cloned.gradesPorSemestre['2028.1'].length, state.gradesPorSemestre['2027.1'].length);
});

test('alphabetical pt-BR sorting, Drive links, and PDF optative criteria integrity', () => {
  const state = createInitialPlatformState();
  const sorted = sortRecords(
    [{ nome: 'Zélia' }, { nome: 'Áurea' }, { nome: 'Bruno' }],
    x => x.nome,
    'asc'
  );
  assert.deepEqual(
    sorted.map(x => x.nome),
    ['Áurea', 'Bruno', 'Zélia']
  );
  const desc = sortRecords(sorted, x => x.nome, 'desc');
  assert.deepEqual(
    desc.map(x => x.nome),
    ['Zélia', 'Bruno', 'Áurea']
  );

  assert.equal(INITIAL_DRIVE_LINKS.length, 6);
  assert.equal(state.driveLinks.length, 6);
  assert.ok(state.driveLinks.every(d => d.url.startsWith('https://docs.google.com/')));

  assert.equal(INITIAL_CRITERIOS_FILA.length, 19);
  assert.ok(state.criteriosFila.some(c => c.codigo === 'VIG-01'));
  assert.ok(state.criteriosFila.some(c => c.codigo === 'DEP-01'));
  assert.ok(state.criteriosFila.some(c => c.codigo === 'ART-03'));

  // Audited 26-row queue statuses from PDF
  const bloco1 = state.filaOptativas.filter(f => f.statusFila === 'bloco1');
  const afast = state.filaOptativas.filter(f => f.statusFila === 'afastamento');
  const verificar = state.filaOptativas.filter(f => f.statusFila === 'verificar');
  assert.equal(state.filaOptativas.length, 26);
  assert.equal(bloco1.length, 7);
  assert.equal(afast.length, 4);
  assert.equal(verificar.length, 6);
});

test('analytical print reports (cobertura, comparacao, dossie, resumo docente) and living manuals compute accurately', () => {
  const state = createInitialPlatformState();

  const cob = computeCoberturaObrigatorias(state, '2027.1');
  assert.ok(cob.totalObr >= 32, 'Should evaluate mandatory disciplines catalog (excluding 3 hidden TCC supervisions)');
  assert.ok(cob.cobertas > 0 && cob.semInd > 0, 'Should classify covered vs uncovered disciplines');

  const comp = computeComparacaoSemestres(state, '2027.1', '2026.2');
  assert.equal(comp.semAtual, '2027.1');
  assert.equal(comp.semBase, '2026.2');
  assert.ok(comp.linhas.length >= 12);

  const dossie = computeDossiePesquisaExtensao(state, '2027.1', 'curso_primeiro');
  const netessRows = dossie.pesquisa.filter(p => p.nucleoGrupo.includes('NETESS'));
  assert.equal(netessRows.length, 1, 'Pesquisa consolidation must merge matching NETESS nucleus entries');
  assert.equal(dossie.extensao[0].tipo, 'Curso');
  assert.equal(
    dossie.extensao.filter(e => e.tituloAcao.includes('Observatório')).length,
    1,
    'Extensão consolidation must merge shared actions'
  );

  const resumo = computeResumoDocente(state, '2027.1', 'KATIA REGINA DE SOUZA LIMA');
  assert.ok(resumo);
  assert.equal(resumo.situacaoMapa, 'Formulário enviado');
  assert.ok(resumo.turmasGrade.length >= 1);
  assert.ok(resumo.disciplinasMapa.length >= 2);

  const manuals = buildDynamicManuals(state);
  assert.equal(manuals.versaoSistema, state.versaoSistema);
  assert.equal(manuals.semestreAtivo, '2027.1');
  assert.ok(manuals.operacional[0].titulo.includes('2027.1'));
  assert.ok(manuals.portalEArquitetura[0].blocos[0].itens.some(t => t.includes('?page=dashboard')));
});

test('v2.6.0: active license date windows, fila reorder, form simulation, grouping, custom codes, and 100-item audit cap', () => {
  const state = createInitialPlatformState();

  // 1. Custom discipline codes preserved by toCodCompleto while standard numeric codes normalize to SSN00...
  assert.equal(toCodCompleto('EXT042'), 'EXT042');
  assert.equal(toCodCompleto('298'), 'SSN00298');

  // 2. Semester date-window evaluation for Afastamentos
  const fabio = state.afastamentos.find(a => a.professor.includes('Fábio Simas'));
  assert.ok(fabio, 'Seed should include Fábio Simas leave record');
  assert.equal(isAfastamentoAtivoNoSemestre(fabio, '2026.2'), true);
  assert.equal(isAfastamentoAtivoNoSemestre(fabio, '2027.1'), false);

  // 3. Reorder Fila de Optativas (up, down, remove) & renumber sequentially
  const firstId = state.filaOptativas[0].id;
  const secondId = state.filaOptativas[1].id;
  const movedDown = reorderFilaOptativas(state.filaOptativas, firstId, 'down');
  assert.equal(movedDown[0].id, secondId);
  assert.equal(movedDown[0].posicao, 1);
  assert.equal(movedDown[1].id, firstId);
  assert.equal(movedDown[1].posicao, 2);

  const movedUp = reorderFilaOptativas(movedDown, firstId, 'up');
  assert.equal(movedUp[0].id, firstId);
  assert.equal(movedUp[0].posicao, 1);

  const removed = reorderFilaOptativas(state.filaOptativas, firstId, 'remove');
  assert.equal(removed.length, state.filaOptativas.length - 1);
  assert.equal(removed[0].id, secondId);
  assert.equal(removed[0].posicao, 1);

  // 4. Non-destructive simulation of Grade from External Form answers
  const beforeLen = (state.gradesPorSemestre['2027.1'] || []).length;
  const sim = simularGradePeloFormulario(state, '2027.1');
  assert.ok(sim.length > 0);
  assert.ok(sim.every(item => item.cod.startsWith('SSN00') || item.cod.length >= 3));
  assert.equal((state.gradesPorSemestre['2027.1'] || []).length, beforeLen);

  // 5. Grouping helper for Planilhas & Edição
  const discs = state.mapaPorSemestre['2027.1']?.disciplinas || [];
  const byDoc = groupDisciplinasMapa(discs, 'docente');
  const byCod = groupDisciplinasMapa(discs, 'codigo');
  const byDisc = groupDisciplinasMapa(discs, 'disciplina');
  assert.ok(byDoc.length > 0 && byCod.length > 0 && byDisc.length > 0);

  // 6. External Form HTML patcher injects institutional email, lightweight weekday pills (#discDias / #optDias), and removes #optTurnoHora
  const mockRawForm = `
    <label class="req" for="email">E-mail institucional</label>
    <div class="dispensa-box" id="dispensaBox"></div>
    <div id="discList"></div>
    <div id="optTurnoWrap" class="reveal" style="display:none"><label>Turno</label><div class="pill-group" id="optTurno"></div></div>
    <script>
      const PERIODO = getPeriodo();
      function resetarFormulario(){
        ['optNucleo','optTurno','oriQtd','oriAtual','oriPosAtual','licencaPills'].forEach(id => { if ($(id)) setPillValue($(id), ''); });
      }
      buildPills($('optTurno'), OPT_TURNOS);
      function renderDocentesSelect(listaDocs){
        DOCENTES = (listaDocs || DOCENTES).slice().sort((a, b) => a.localeCompare(b, 'pt-BR'));
      }
    </script>
  `;
  const patched = patchExternalFormHtml(mockRawForm, {
    semestreAlvo: '2027.1',
    forceOpen: true,
    inactiveDocentes: ['DOCENTE INATIVO TESTE']
  });
  assert.ok(patched.includes('E-mail pessoal institucional (@id.uff.br)'));
  assert.ok(patched.includes('id="discDiasBox"'));
  assert.ok(patched.includes('id="discDias"'));
  assert.ok(patched.includes('id="optDias"'));
  assert.ok(patched.includes('A critério da Comissão de Planejamento'));
  assert.equal(patched.includes('optTurnoHora'), false, 'Turno e Hora preferencial select must be removed');
  assert.ok(patched.includes('DOCENTE INATIVO TESTE'), 'Inactive docente exclusion set must be injected');

  // 7. 100-item audit cap enforced even after >100 mutations
  let cur = state;
  for (let i = 0; i < 105; i++) {
    cur = clonarBaseSemestre(cur, '2026.2', i % 2 === 0 ? '2028.1' : '2028.2');
  }
  assert.equal(cur.auditoria.length, 100);
});

test('v2.6.1: 2h/4h schedule overlap, Sugestão 3 same-period conflict, real-time Form->Fila sync, Previsto no Mapa active, and perennial LIC_YEAR rollover', () => {
  const state = createInitialPlatformState();

  // 1. 2h vs 4h overlap checks (Vespertino 14-16/16-18 & Noturno 18-20/20-22)
  assert.equal(duracaoHoras('14-16'), 2);
  assert.equal(duracaoHoras('16-18'), 2);
  assert.equal(duracaoHoras('18-20'), 2);
  assert.equal(duracaoHoras('20-22'), 2);
  assert.equal(duracaoHoras('14-18'), 4);
  assert.equal(duracaoHoras('18-22'), 4);

  const slotsGrade = [
    { id: 1, cod: 'SSN00291', turma: 'A1', sala: '201', dia: 1 as const, hor: '18-20', prof: 'Docente A', per: '1N', x: '' },
    { id: 2, cod: 'SSN00292', turma: 'B1', sala: '201', dia: 1 as const, hor: '20-22', prof: 'Docente A', per: '2N', x: '' }, // Sequential 18-20 then 20-22 = NO conflict!
    { id: 3, cod: 'SSN00295', turma: 'C1', sala: '207', dia: 3 as const, hor: '18-22', prof: 'Docente B', per: '3N', x: '' },
    { id: 4, cod: 'SSN00296', turma: 'D1', sala: '207', dia: 3 as const, hor: '20-22', prof: 'Docente C', per: '4N', x: '' }  // Room 207 overlaps 18-22 vs 20-22!
  ];
  const confSlots = computeGradeConflicts(slotsGrade, state.docentes);
  assert.equal(confSlots.has(1), false, '18-20 and 20-22 on same day must not overlap');
  assert.equal(confSlots.has(2), false, '18-20 and 20-22 on same day must not overlap');
  assert.equal(confSlots.has(3), true, '18-22 must collide with 20-22 in same room');
  assert.equal(confSlots.has(4), true, '20-22 must collide with 18-22 in same room');

  // 2. Sugestão 3: Two distinct mandatory courses of same period (e.g., 3V) on overlapping day/time trigger conflict, while OP/EV/same-code sub-turmas do not
  const samePerGrade = [
    { id: 10, cod: 'SSN00284', turma: 'F3', sala: '218', dia: 2 as const, hor: '14-18', prof: 'Docente X', per: '3V', x: '' },
    { id: 11, cod: 'SSN00290', turma: 'L3', sala: '207', dia: 2 as const, hor: '14-16', prof: 'Docente Y', per: '3V', x: '' }, // Distinct cod, both 3V, overlapping 14-18 vs 14-16
    { id: 12, cod: 'SSN00317', turma: 'A1', sala: '317', dia: 4 as const, hor: '18-22', prof: 'Docente Z', per: '6N', x: '' },
    { id: 13, cod: 'SSN00317', turma: 'E3', sala: '201', dia: 4 as const, hor: '18-22', prof: 'Docente W', per: '6N', x: '' }, // Same cod sub-turmas allowed
    { id: 14, cod: 'SSN00280', turma: 'P1', sala: '216', dia: 5 as const, hor: '14-18', prof: 'Docente P', per: 'OP', x: '' },
    { id: 15, cod: 'SSN00281', turma: 'Q1', sala: '218', dia: 5 as const, hor: '14-18', prof: 'Docente Q', per: 'OP', x: '' }  // Electives (OP) ignored
  ];
  const confSamePer = computeGradeConflicts(samePerGrade, state.docentes);
  assert.ok(confSamePer.get(10)?.some(c => c.motivo.includes('mesmo período (3V)')));
  assert.ok(confSamePer.get(11)?.some(c => c.motivo.includes('mesmo período (3V)')));
  assert.equal(confSamePer.has(12), false, 'Split sub-turmas of same mandatory code must not trigger same-period conflict');
  assert.equal(confSamePer.has(14), false, 'Optativas (OP) must not trigger same-period conflict');

  // 3. Real-time Form -> Fila de Optativas sync (confirm existing + append new respondent)
  const existingQueueDoc = state.filaOptativas[0].docente;
  const { state: afterExisting } = applyFeederSubmission(
    state,
    makeValidPayload({
      semestre: '2027.1',
      identificacao: {
        email: 'fila.existente@id.uff.br',
        nome: existingQueueDoc,
        nivel: 'Adjunto IV',
        cargo: 'Não exercendo cargo'
      },
      disciplinasGraduacao: [
        { codigo: 'SSN00291', nome: 'FUNDAMENTOS I', turno: 'Vespertino', diasPreferenciais: ['Seg', 'Qua'] },
        { codigo: 'SSN00292', nome: 'FUNDAMENTOS II', turno: 'Noturno', diasPreferenciais: ['Ter'] },
        { codigo: 'SSN00295', nome: 'ÉTICA PROFISSIONAL', turno: 'Ambas', criterioComissao: true },
        { codigo: 'SSN00309', nome: 'POLÍTICA SOCIAL I - A', turno: 'Vespertino', diasPreferenciais: ['Qui'] }
      ],
      optativas: {
        nucleo: 'Políticas Sociais e Serviço Social.',
        disciplina: 'Estado e Políticas Sociais Contemporâneas',
        turno: 'Noturno',
        diasSemana: ['Qua'],
        confirmado: true
      }
    })
  );
  const confirmedEntry = afterExisting.filaOptativas.find(f => f.docente === existingQueueDoc);
  assert.ok(confirmedEntry);
  assert.equal(confirmedEntry.solicitadoNoMapa, true);
  assert.equal(confirmedEntry.disciplinaMapa, 'Estado e Políticas Sociais Contemporâneas');

  // Now submit an applicant NOT yet in the 26-row queue
  const notInQueueDoc = 'MARCO MARQUES PESTANA DE AGUIAR GUEDES';
  assert.equal(afterExisting.filaOptativas.some(f => f.docente === notInQueueDoc), false);
  const { state: afterNew } = applyFeederSubmission(
    afterExisting,
    makeValidPayload({
      semestre: '2027.1',
      identificacao: {
        email: 'marco@id.uff.br',
        nome: notInQueueDoc,
        nivel: 'Adjunto III',
        cargo: 'Chefia de Departamento SSN'
      },
      disciplinasDispensado: true,
      disciplinasGraduacao: [],
      optativas: {
        nucleo: 'Vida Social e Formação Social Brasileira.',
        disciplina: 'Tópicos Especiais em Formação Social',
        turno: 'Vespertino',
        diasSemana: ['Sex', 'A critério da Comissão de Planejamento'],
        confirmado: true
      }
    })
  );
  const appendedEntry = afterNew.filaOptativas.find(f => f.docente === notInQueueDoc);
  assert.ok(appendedEntry, 'New optative applicant via Form must be appended to Fila de Optativas in real time');
  assert.equal(appendedEntry.solicitadoNoMapa, true);
  assert.equal(appendedEntry.posicao, afterExisting.filaOptativas.length + 1);

  // 4. Previsto no Mapa stays active without Plenária dates
  assert.equal(
    isAfastamentoAtivoNoSemestre(
      {
        id: 'prev-test',
        ano: '2028',
        professor: 'Teste',
        inicio: 'Previsto',
        fim: 'Previsto',
        plenaria: 'Mapa SSN',
        modalidade: 'Capacitação',
        origem: 'Previsto no Mapa'
      },
      '2028.1'
    ),
    true
  );

  // 5. Real External Form HTML patching + perennial LIC_YEAR rollover check
  const realFormPath = resolve(process.cwd(), 'public/assets/aistudio/Paste_November_18__2026_-_4_37PM_7bfcb6f6');
  const realFormRaw = readFileSync(realFormPath, 'utf8');
  const patched2028 = patchExternalFormHtml(realFormRaw, {
    semestreAlvo: '2027.2',
    forceOpen: true,
    inactiveDocentes: ['ANA LIVIA ADRIANO']
  });
  assert.ok(patched2028.includes('id="discDiasBox"'));
  assert.ok(patched2028.includes('id="discDias"'));
  assert.ok(patched2028.includes('id="optDias"'));
  assert.equal(patched2028.includes('optTurnoHora'), false);
  assert.ok(patched2028.includes("const CRITERIO_COMISSAO_LBL = 'A critério da Comissão de Planejamento';"));
  assert.ok(patched2028.includes('INATIVOS_SET'));
  // Verify LIC_YEAR expression runs right after PERIODO override so 2027.2 -> 2029, 2027.1 -> 2028
  const idxPeriodo = patched2028.indexOf('const PERIODO = "2027.2";');
  const idxLicYear = patched2028.indexOf('const LIC_YEAR =');
  const idxLicOpt = patched2028.indexOf('Não tenho interesse ou possibilidade de licença para o ano de " + LIC_YEAR');
  assert.ok(idxPeriodo > 0 && idxLicYear > idxPeriodo && idxLicOpt > idxLicYear);

  // 6. getNomeDisciplinaGrade resolves SSN00... names
  assert.equal(
    getNomeDisciplinaGrade({ cod: 'SSN00298', x: '' }, state.catalogoDisciplinas),
    'INTRODUÇÃO AO SERVIÇO SOCIAL-A'
  );
  assert.equal(
    getNomeDisciplinaGrade({ cod: 'EV', x: 'UFFESPA' }, state.catalogoDisciplinas),
    'UFFESPA'
  );
});

test('security audit regressions: single-quote breakout fixed in Apps Script template & postMessage origin/source verified', () => {
  // 1. Single quotes escaped via &#39; in template esc() and no inline onclick JS string interpolation on docente names
  assert.ok(PROJETO_2_INDEX_HTML.includes("replace(/'/g,'&#39;')"), 'Template esc() must escape single quotes');
  assert.equal(
    PROJETO_2_INDEX_HTML.includes("document.getElementById('mProf').value='"),
    false,
    'Inline onclick attribute interpolation must not be used for docente pickers'
  );
  assert.ok(
    PROJETO_2_INDEX_HTML.includes('class="btn btn-sm dem-pick"') &&
      PROJETO_2_INDEX_HTML.includes("box.querySelectorAll('.dem-pick')"),
    'Docente demand pickers must bind via data-doc and DOM listeners'
  );

  // Simulate esc() transformation on a single-quote docente name ("O'Connor")
  const escaped = escapeHtml("Docente O'Connor <script>");
  assert.equal(escaped.includes("'"), false);
  assert.ok(escaped.includes('&#39;'));
  assert.ok(escaped.includes('&lt;script&gt;'));

  // 2. ExternalFormFeederView verifies iframe source window before trusting postMessage payload
  const feederCode = readFileSync(resolve(process.cwd(), 'src/components/ExternalFormFeederView.tsx'), 'utf8');
  assert.ok(
    feederCode.includes('ev.source !== iframeRef.current?.contentWindow'),
    'ExternalFormFeederView must validate ev.source === iframeRef.current?.contentWindow'
  );

  // 3. Centralized print-mode class management in App.tsx (no competing toggles in modals)
  const appCode = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const manualModalCode = readFileSync(resolve(process.cwd(), 'src/components/ManualModal.tsx'), 'utf8');
  const printModalCode = readFileSync(resolve(process.cwd(), 'src/components/PrintPreviewDialog.tsx'), 'utf8');
  assert.ok(appCode.includes("document.body.classList.toggle('printing-active'"));
  assert.equal(manualModalCode.includes('printing-active'), false);
  assert.equal(printModalCode.includes('printing-active'), false);
});

test('v2.7.0 Nov 24 updates: licencaProxSem dual dispensa, Cargo/Funcao, Novo docente, visual Pesquisa grouping, form patcher & valid PDF manuals', () => {
  const state = createInitialPlatformState();
  assert.equal(state.versaoSistema, '2.9.0');

  // 1. Pró-Reitoria requires cargoFuncao; formatCargoCompleto combines cargo + funcao/outro
  const invalidProReitoria = validateFormSubmission(
    {
      semestre: '2027.1',
      identificacao: {
        email: 'docente@id.uff.br',
        nome: 'ADRIANA RAMOS',
        nivel: 'Titular',
        cargo: 'Na Prograd (Graduação)',
        cargoFuncao: '',
        licencaProxSem: 'Não'
      },
      disciplinasDispensado: true,
      disciplinasDispensaMotivo: 'chefia',
      disciplinasGraduacao: [],
      optativas: { nucleo: 'Não tenho interesse.', confirmado: false },
      orientacao: { possibilidades: '1', orientandosAtual: '1', temasInteresse: [], orientandosPosAtual: '0' },
      pesquisa: [],
      extensao: [],
      licenca: { resposta: 'Não tenho interesse ou possibilidade de licença para o ano de 2028', ano: 2028 },
      sugestoes: ''
    },
    state.docentes
  );
  assert.equal(invalidProReitoria.ok, false);
  assert.ok(invalidProReitoria.errors.some(e => e.includes('Cargo/Função')));
  assert.equal(
    formatCargoCompleto('Na Prograd (Graduação)', 'Coordenador(a)', ''),
    'Na Prograd (Graduação) — Coordenador(a)'
  );

  // 2. Dual dispensa by licencaProxSem === 'Sim' + optional Temas + Novo docente
  const { state: afterLicDisp, validation } = applyFeederSubmission(state, {
    semestre: '2027.1',
    identificacao: {
      email: 'novo.prof@id.uff.br',
      nome: 'Novo docente',
      substNome: 'CLARA NUNES DOCENTE NOVA',
      substSiape: '9876543',
      nivel: 'Adjunto I',
      cargo: 'Não exercendo cargo',
      licencaProxSem: 'Sim'
    },
    disciplinasDispensado: true,
    disciplinasDispensaMotivo: 'licenca',
    disciplinasGraduacao: [],
    optativas: { nucleo: 'Não tenho interesse.', confirmado: false },
    orientacao: { possibilidades: 'Nenhum', justificativa: 'Em licença', orientandosAtual: '0', temasInteresse: [], orientandosPosAtual: '0' },
    pesquisa: [],
    extensao: [],
    licenca: { resposta: 'Pós-Doc', ano: 2028 },
    sugestoes: ''
  });
  assert.equal(validation.ok, true);
  const newDoc = afterLicDisp.docentes.find(d => d.nome === 'CLARA NUNES DOCENTE NOVA');
  assert.ok(newDoc, 'Novo docente should be added to unified catalog');
  assert.equal(newDoc.tipo, 'Docente');
  assert.equal(newDoc.confirmado, false);
  const dispDisc = afterLicDisp.mapaPorSemestre['2027.1'].disciplinas.find(
    d => d.docente === 'CLARA NUNES DOCENTE NOVA' && d.codDisciplina === 'DISPENSADO'
  );
  assert.ok(dispDisc?.disciplina.includes('Dispensado por licença'));

  // 3. Visual Pesquisa grouping merges two titles in computeDossiePesquisaExtensao without mutating raw records
  const withVisualGroup = {
    ...state,
    gruposVisuaisPesquisa: [
      {
        id: 'gv-1',
        titulo: 'Grupo Visual Unificado SSN',
        titulos: [
          state.mapaPorSemestre['2027.1'].pesquisa[0]?.nucleoGrupo || 'Núcleo A',
          state.mapaPorSemestre['2027.1'].pesquisa[1]?.nucleoGrupo || 'Núcleo B'
        ]
      }
    ]
  };
  if (state.mapaPorSemestre['2027.1'].pesquisa.length >= 2) {
    const dossie = computeDossiePesquisaExtensao(withVisualGroup, '2027.1');
    assert.ok(dossie.pesquisa.some(p => p.nucleoGrupo === 'Grupo Visual Unificado SSN'));
  }

  // 4. Nov 24 Index.html real file patching preserves estaDispensado() + discDiasBox + optDias
  const nov24FormPath = resolve(process.cwd(), 'public/assets/aistudio/Paste_November_24__2026_-_3_36PM_792c73b2');
  const nov24Raw = readFileSync(nov24FormPath, 'utf8');
  const nov24Patched = patchExternalFormHtml(nov24Raw, {
    semestreAlvo: '2027.1',
    forceOpen: true,
    inactiveDocentes: ['ANA LIVIA ADRIANO']
  });
  assert.ok(nov24Patched.includes('id="licencaProxSem"'));
  assert.ok(nov24Patched.includes('id="dispensaLicencaBox"'));
  assert.ok(nov24Patched.includes('id="discDiasBox"'));
  assert.ok(nov24Patched.includes('id="optDias"'));
  assert.ok(
    nov24Patched.includes("$('discDiasBox').classList.toggle('disc-list-disabled', estaDispensado())"),
    'Nov 24 form patcher must toggle discDiasBox via estaDispensado()'
  );
  assert.equal(nov24Patched.includes('optTurnoHora'), false);

  // 5. v2.9.0 Manuals (retaining v2.8.0 & v2.7.0) + Standalone HTML + Valid PDF binaries exist on disk
  const manuals = buildDynamicManuals(state);
  assert.equal(manuals.versaoSistema, '2.9.0');
  assert.equal(manuals.changelog[0].versao, '2.9.0');
  assert.ok(manuals.changelog.some(c => c.versao === '2.8.0'));
  assert.ok(manuals.changelog.some(c => c.versao === '2.7.0'));
  const htmlOp = buildStandaloneManualHtml(manuals, 'operacional');
  const htmlForm = buildStandaloneManualHtml(manuals, 'formulario');
  assert.ok(htmlOp.includes('Manual de Operações Unificadas'));
  assert.ok(htmlOp.includes('.2') && htmlOp.toLowerCase().includes('licen'));
  assert.equal(htmlForm.toLowerCase().includes('escondida nos semestres .2'), false, '.2 license-hiding rule must NEVER appear in Form Manual');
  assert.ok(htmlForm.includes('Licença Próx. Semestre'));
  assert.ok(htmlForm.includes('ativar a dispensa correspondente'));

  const pdfOp = readFileSync(resolve(process.cwd(), 'public/Manual_de_Operacoes_Mapa_SSN.pdf'));
  const pdfForm = readFileSync(resolve(process.cwd(), 'public/Manual_de_Instrucoes_Formulario_SSN.pdf'));
  assert.ok(pdfOp.length > 1000 && pdfOp.subarray(0, 5).toString('utf8') === '%PDF-');
  assert.ok(pdfForm.length > 1000 && pdfForm.subarray(0, 5).toString('utf8') === '%PDF-');
});

test('Google Sheets sync helpers: strict Spreadsheet ID parsing, Zero-PII header stripping & token memory isolation', () => {
  assert.equal(
    extractSpreadsheetId('https://docs.google.com/spreadsheets/d/1-ULd2TdpL9HvHGBjFxXqLpX24g937_KvAe_0D4q1KKE/edit#gid=0'),
    '1-ULd2TdpL9HvHGBjFxXqLpX24g937_KvAe_0D4q1KKE'
  );
  assert.equal(extractSpreadsheetId('1L_toe7u8uQ0WOJdlBlW0a7rjc1Z-WFXhlG0T5X3ABOo'), '1L_toe7u8uQ0WOJdlBlW0a7rjc1Z-WFXhlG0T5X3ABOo');
  assert.equal(extractSpreadsheetId('../evil/path?token=123'), '');

  const rows = mapRowsWithHeadersZeroPii([
    ['Timestamp', 'Semestre', 'Email', 'Docente', 'SIAPE', 'Substituto - SIAPE', 'CRESS-RJ', 'Cargo'],
    ['25/11/2026 10:00', '2027.1', 'docente@id.uff.br', 'MARIA TESTE', '1234567', '9999999', 'RJ-1234', 'Não exercendo cargo']
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].__temEmail, true);
  assert.equal(rows[0].docente, 'MARIA TESTE');
  assert.equal('siape' in rows[0], false);
  assert.equal('substitutosiape' in rows[0], false);
  assert.equal('email' in rows[0], false);
  assert.equal('cressrj' in rows[0], false);

  const state = createInitialPlatformState();
  const targets = describePendingWriteTargets(['grade_base', 'fila', 'mapa_validacoes'], state, DEFAULT_SHEET_IDS);
  assert.equal(targets.length, 3);
  assert.equal(targets[1].planilha, 'Planilha Fila de Optativas');
  assert.ok(targets[0].itensAfetados > 0);

  const authCode = readFileSync(resolve(process.cwd(), 'src/services/googleAuth.ts'), 'utf8');
  assert.equal(authCode.includes('localStorage'), false, 'Access tokens must never be stored in localStorage');
  assert.equal(authCode.includes('sessionStorage'), false, 'Access tokens must never be stored in sessionStorage');
});

test('v2.8.0: canonical classroom capacities, AC/furniture flags, capacity helpers, and Project 2 sidebar/modal/cache upgrades', () => {
  assert.equal(INITIAL_SALAS.length, 18, 'Canonical room catalog should deduplicate 317 to 18 unique rooms');
  const s317 = INITIAL_SALAS.filter(s => s.nome === '317');
  assert.equal(s317.length, 1);
  assert.equal(s317[0].capacidade, 15);

  const s303 = INITIAL_SALAS.find(s => s.nome === '303');
  assert.equal(s303?.capacidade, 55);

  const s310 = INITIAL_SALAS.find(s => s.nome === '310');
  assert.equal(s310?.capacidade, 30);
  assert.equal(s310?.semArCondicionado, true);

  const espAv = INITIAL_SALAS.find(s => s.nome === 'Espaço Avançado');
  assert.equal(espAv?.capacidade, 80);
  assert.ok(espAv?.infraestrutura?.includes('20 lugares cadeiras brancas (com mesas) e 60 cadeiras pretas'));

  const critEval = avaliarCapacidadeAlocacao(
    { cod: 'SSN00291', per: '1V', sala: '317', vagasEstimadas: 35 },
    INITIAL_SALAS
  );
  assert.equal(critEval.status, 'critica');
  assert.equal(critEval.saldoVagas, -20);

  const acEval = avaliarCapacidadeAlocacao(
    { cod: 'SSN00292', per: '2V', sala: '310', vagasEstimadas: 25 },
    INITIAL_SALAS
  );
  assert.equal(acEval.status, 'alerta_infra');
  assert.ok(acEval.sala?.semArCondicionado);

  const okEval = avaliarCapacidadeAlocacao(
    { cod: 'SSN00295', per: '5V', sala: '214', vagasEstimadas: 40 },
    INITIAL_SALAS
  );
  assert.equal(okEval.status, 'adequada');

  const hdmiWarn = avaliarCapacidadeAlocacao(
    { cod: 'SSN00295', per: '5V', sala: '207', vagasEstimadas: 50 },
    INITIAL_SALAS
  );
  assert.equal(hdmiWarn.status, 'alerta_infra');
  assert.equal(hdmiWarn.semHdmi, true);

  const compClimatizadas = sugerirSalasPorCapacidade(30, INITIAL_SALAS, true);
  assert.equal(compClimatizadas.some(s => s.nome === '310'), false);
  assert.ok(compClimatizadas.some(s => s.nome === '319'));

  // Apps Script Project 2 Code.gs & Index.html v2.8.0 assertions
  assert.ok(PROJETO_2_CODE_GS.includes('SALAS_PADRAO_INFRA'));
  assert.ok(PROJETO_2_CODE_GS.includes('CacheService.getScriptCache()'));
  assert.ok(PROJETO_2_INDEX_HTML.includes('.grid-scroll'));
  assert.ok(PROJETO_2_INDEX_HTML.includes('id="btnToolsMenu"'));
  assert.ok(PROJETO_2_INDEX_HTML.includes('id="sideNav"'));
  assert.ok(PROJETO_2_INDEX_HTML.includes('id="mVagas"'));
  assert.ok(PROJETO_2_INDEX_HTML.includes('class="row-clickable"'));
});

test('v2.9.0: 2025/2 room infra +8 tolerance, Espaço Avançado modulation, Coord Projection, PT-BR casing, Substituto filter, .2 license hiding, Pesquisa Grupo/Isolado & history', () => {
  const state = createInitialPlatformState();
  assert.equal(state.versaoSistema, '2.9.0');
  assert.equal(TOLERANCIA_CADEIRAS_LUGARES, 8);

  // Room 313 Sem AC + Pós contingencial + AV specs
  const s313 = INITIAL_SALAS.find(s => s.nome === '313');
  assert.equal(s313?.arCondicionado, false);
  assert.equal(s313?.semArCondicionado, true);
  assert.equal(s313?.contingencialPos, true);
  const s214 = INITIAL_SALAS.find(s => s.nome === '214');
  assert.equal(s214?.datashow, 'SIM, C/HDMI');

  // +8 tolerance vs critical overflow
  const tolEval = avaliarCapacidadeAlocacao(
    { cod: 'SSN00291', per: '1V', sala: '201', vagasEstimadas: 56 }, // 51 + 5 => tolerancia
    INITIAL_SALAS
  );
  assert.equal(tolEval.status, 'tolerancia');
  assert.equal(tolEval.excesso, 5);
  assert.equal(tolEval.temAtencao, true);

  const hardEval = avaliarCapacidadeAlocacao(
    { cod: 'SSN00291', per: '1V', sala: '201', vagasEstimadas: 62 }, // 51 + 11 => critica
    INITIAL_SALAS
  );
  assert.equal(hardEval.status, 'critica');

  // Espaço Avançado modulation
  const espAv = INITIAL_SALAS.find(s => s.nome === 'Espaço Avançado');
  assert.equal(getCapacidadeModuloSala(espAv, 'cadeiras_brancas').cap, 20);
  assert.equal(getCapacidadeModuloSala(espAv, 'cadeiras_pretas').cap, 60);
  assert.equal(getCapacidadeModuloSala(espAv, 'completo').cap, 80);

  // Swap/move suggestion helper
  const grade = state.gradesPorSemestre['2027.1'];
  const sampleAloc = { ...grade[0], sala: '317', vagasEstimadas: 50 };
  const acoes = sugerirAcoesSalaAlocacao(sampleAloc, grade, INITIAL_SALAS);
  assert.ok(acoes.length > 0, 'Should suggest at least one non-blocking room change or swap');

  // Coordination projection (<=60 ok, 61-65 alerta_60, >65 abrir_segunda_turma, Estágio exempt)
  const projAnalise = computeProjecaoVsGrade(
    state.projecaoCoordenacao['2027.1'] || [],
    grade,
    state.catalogoDisciplinas
  );
  assert.ok(projAnalise.length >= 25);
  const estagioItem = projAnalise.find(p => p.projecao.codigo === 'SSN00287');
  assert.equal(estagioItem?.statusLimite, 'campo_estagio');

  // PT-BR casing preserving acronyms while normalizing ALL-CAPS
  assert.equal(formatarNomeProprioPt('MARIA HELENA DE SOUZA E SILVA'), 'Maria Helena de Souza e Silva');
  assert.equal(formatarTextoPadraoPt('TRABALHO E POLÍTICA SOCIAL NO SSN/UFF'), 'Trabalho e Política Social no SSN/UFF');

  // Ethiene is Substituto -> excluded from form dropdown select
  const ethiene = state.docentes.find(d => d.nome.includes('ETHIENE'));
  assert.equal(ethiene?.tipo, 'Substituto');
  assert.equal(ethiene?.ativo, true);

  // .2 semester hides #licenca in patched HTML; .1 keeps it
  const nov24FormPath = resolve(process.cwd(), 'public/assets/aistudio/Paste_November_24__2026_-_3_36PM_792c73b2');
  const nov24Raw = readFileSync(nov24FormPath, 'utf8');
  const patched2027_2 = patchExternalFormHtml(nov24Raw, {
    semestreAlvo: '2027.2',
    forceOpen: true,
    inactiveDocentes: state.docentes.filter(d => !d.ativo || d.tipo === 'Substituto').map(d => d.nome)
  });
  assert.ok(patched2027_2.includes('IS_SEMESTRE_2'));
  assert.ok(patched2027_2.includes("$('licenca').style.display = 'none'"));

  // Pesquisa Grupo/Projeto Isolado + <=100 char bolsistas limit
  const over100 = validateFormSubmission(
    makeValidPayload({
      semestre: '2027.1',
      pesquisa: [
        {
          tipoPesquisa: 'Projeto Isolado',
          nucleo: 'ESTUDO',
          pesquisadores: 'ADRIANA RAMOS',
          docentesExternos: '',
          linhas: 'TRABALHO',
          possuiBolsistas: 'Sim',
          tipoBolsa: 'PIBIC',
          qtdBolsistas: '2',
          nomesBolsistas: 'A'.repeat(120)
        }
      ]
    }),
    state.docentes
  );
  assert.equal(over100.ok, false, 'Nomes dos bolsistas > 100 chars must fail validation');

  const { state: withPesq, validation: pesqVal } = applyFeederSubmission(
    state,
    makeValidPayload({
      semestre: '2027.1',
      pesquisa: [
        {
          tipoPesquisa: 'Projeto Isolado',
          nucleo: 'ESTUDO SOBRE TRABALHO E SERVIÇO SOCIAL',
          pesquisadores: 'ADRIANA RAMOS',
          docentesExternos: '',
          linhas: 'TRABALHO, POLÍTICA SOCIAL E UFF',
          possuiBolsistas: 'Sim',
          tipoBolsa: 'PIBIC',
          qtdBolsistas: '2',
          nomesBolsistas: 'MARIA CLARA PEREIRA E JOAO PEDRO SOUZA',
          possuiNaoBolsistas: 'Sim',
          qtdNaoBolsistas: '1'
        }
      ]
    })
  );
  assert.equal(pesqVal.ok, true);
  const storedPesq = withPesq.mapaPorSemestre['2027.1'].pesquisa.find(p => p.docente === 'ADRIANA RAMOS');
  assert.ok(storedPesq);
  assert.equal(storedPesq.tipoPesquisa, 'Projeto Isolado');
  assert.ok((storedPesq.nomesBolsistas || '').length <= 100);
  assert.equal(storedPesq.nucleoGrupo, 'Estudo sobre Trabalho e Serviço Social');

  // Institutional memory helpers
  const snap = captureHistoricoSnapshot(withPesq, '2027.1');
  assert.equal(snap.semestre, '2027.1');
  assert.ok(snap.totalAlocacoes > 0);
  const prev = computePrevisaoFormulario(withPesq, '2027.1');
  assert.ok(prev.totalAnalisados > 0);
  const dossies = buildDossiesAnuaisAno(withPesq, '2027');
  assert.ok(dossies.some(d => d.docente === 'ADRIANA RAMOS'));
});

test('v2.9.0: hidden TCC supervisions (SSN00303/304/305), descending afastamentos, UFF optative codes (never OP), and silent optativas simulation', () => {
  const state = createInitialPlatformState();

  // 1. TCC supervisions hidden everywhere while Room 303 stays intact
  assert.equal(isDisciplinaOcultaTcc('SSN00303'), true);
  assert.equal(isDisciplinaOcultaTcc('ssn00304'), true);
  assert.equal(isDisciplinaOcultaTcc('SSN00305'), true);
  assert.equal(isDisciplinaOcultaTcc('SSN00301'), false);
  assert.ok(state.salas.some(s => s.nome === '303'), 'Room 303 must stay untouched');
  assert.equal(state.catalogoDisciplinas.some(c => isDisciplinaOcultaTcc(c.codigo)), false);
  assert.equal((state.projecaoCoordenacao['2027.1'] || []).some(p => isDisciplinaOcultaTcc(p.codigo)), false);

  const cob = computeCoberturaObrigatorias(state, '2027.1');
  assert.equal(cob.itens.some(c => isDisciplinaOcultaTcc(c.codigo)), false);

  const proj = computeProjecaoVsGrade(
    state.projecaoCoordenacao['2027.1'] || [],
    state.gradesPorSemestre['2027.1'],
    state.catalogoDisciplinas
  );
  assert.equal(proj.some(p => isDisciplinaOcultaTcc(p.projecao.codigo)), false);

  // Submission containing SSN00303/304/305 strips them silently (keeps the 4 regular courses)
  const { state: afterTcc, validation: tccVal } = applyFeederSubmission(
    state,
    makeValidPayload({
      semestre: '2027.1',
      disciplinasGraduacao: [
        { codigo: 'SSN00303', nome: 'ORIENTAÇÃO DE PROJETO DE TRABALHO DE CONCLUSÃO DE CURSO', turno: 'Vespertino' },
        { codigo: 'SSN00304', nome: 'ORIENTAÇÃO DE TRABALHO DE CONCLUSÃO DE CURSO I - A', turno: 'Noturno' },
        { codigo: 'SSN00305', nome: 'ORIENTAÇÃO DE TRABALHO DE CONCLUSÃO DE CURSO II-A', turno: 'Vespertino' },
        { codigo: 'SSN00291', nome: 'FUNDAMENTOS HISTÓRICOS TEÓRICO-METODOLÓGICOS I', turno: 'Vespertino' },
        { codigo: 'SSN00292', nome: 'FUNDAMENTOS HISTÓRICOS TEÓRICO-METODOLÓGICOS II', turno: 'Noturno' },
        { codigo: 'SSN00295', nome: 'FUNDAMENTOS ONTOLÓGICOS DA ÉTICA', turno: 'Ambas' },
        { codigo: 'SSN00309', nome: 'POLÍTICA SOCIAL I - A', turno: 'Vespertino' }
      ]
    })
  );
  assert.equal(tccVal.ok, true, `Expected valid submission, got: ${tccVal.errors.join('; ')}`);
  assert.equal(
    afterTcc.mapaPorSemestre['2027.1'].disciplinas.some(d => isDisciplinaOcultaTcc(d.codDisciplina)),
    false,
    'Hidden TCC supervisions must not enter Mapa disciplinas'
  );
  assert.ok(
    afterTcc.mapaPorSemestre['2027.1'].disciplinas.some(d => d.codDisciplina === 'SSN00291'),
    'Regular discipline SSN00291 must still enter Mapa'
  );

  const nov24FormPath = resolve(process.cwd(), 'public/assets/aistudio/Paste_November_24__2026_-_3_36PM_792c73b2');
  const nov24Raw = readFileSync(nov24FormPath, 'utf8');
  const patchedForm = patchExternalFormHtml(nov24Raw, {
    semestreAlvo: '2027.1',
    forceOpen: true
  });
  assert.ok(patchedForm.includes("['SSN00303', 'SSN00304', 'SSN00305']"));

  // 2. Afastamentos sorted descending by numeric year
  const afSorted = computeActiveAfastamentos(
    [
      ...state.afastamentos,
      {
        id: 'af-future',
        ano: '2028',
        professor: 'Docente Futuro',
        inicio: '01/03/2028',
        fim: '31/12/2028',
        plenaria: 'Plenária 2027',
        modalidade: 'Pós-doutorado',
        origem: 'Planilha Afastamentos'
      }
    ],
    state.mapaPorSemestre['2027.1'],
    '2027.1',
    state.docentes
  );
  const anos = afSorted.map(a => Number(String(a.ano).replace(/\D/g, '')) || 0);
  for (let i = 1; i < anos.length; i++) {
    assert.ok(anos[i - 1] >= anos[i], `Expected descending years, got ${anos[i - 1]} before ${anos[i]}`);
  }

  // 3. Optativas never use OP/OP1; follow UFF rules (initial+digit, spill to unused letters, S* for Substituto, X* on excess)
  assert.equal(
    state.gradesPorSemestre['2027.1'].some(g => g.per === 'OP' && /^OP\d*$/i.test(g.turma)),
    false,
    'Seeded 2027.1 optatives must never use OP/OP1 turma codes'
  );
  const ethieneCode = gerarCodigoTurmaOptativa('ETHIENE DA PURIFICACAO DOS ANJOS SANTOS', state.docentes, [], 'SSN00280');
  assert.match(ethieneCode, /^S\d$/);

  const adrianaFull = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A0'].map(turma => ({
    cod: 'SSN00280',
    turma,
    per: 'OP'
  }));
  const spilled = gerarCodigoTurmaOptativa('ADRIANA RAMOS', state.docentes, adrianaFull, 'SSN00280');
  assert.match(spilled, /^[B-Z]\d$/);
  assert.notEqual(spilled[0], 'A');
  assert.notEqual(spilled[0], 'S');

  const substFull = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9', 'S0'].map(turma => ({
    cod: 'SSN00280',
    turma,
    per: 'OP'
  }));
  const excess = gerarCodigoTurmaOptativa('ETHIENE DA PURIFICACAO DOS ANJOS SANTOS', state.docentes, substFull, 'SSN00280');
  assert.match(excess, /^X\d+$/);

  // 4. Silent optativa simulation respects 5..12 slots skipping suspended/pending
  const sim5 = computeOptativasSimulacaoOculta(state.filaOptativas, 5);
  const sim12 = computeOptativasSimulacaoOculta(state.filaOptativas, 12);
  assert.equal(sim5.size, 5);
  assert.equal(sim12.size, 12);
  for (const id of sim12) {
    const item = state.filaOptativas.find(f => f.id === id);
    assert.ok(item);
    assert.notEqual(item.statusFila, 'afastamento');
    assert.notEqual(item.statusFila, 'verificar');
    assert.notEqual(item.statusFila, 'fora_fila');
  }
});

test('commandSearch: builds palette items, excludes hidden TCC courses, and ranks accent-insensitively', () => {
  const state = createInitialPlatformState();
  const items = buildCommandItems({
    docentes: state.docentes,
    catalogo: state.catalogoDisciplinas,
    semestre: '2027.1',
    canUndo: true,
    hasActiveFilters: true,
    theme: 'light'
  });

  // Hidden TCC supervisions SSN00303/304/305 must never appear in command search
  assert.equal(items.some(i => i.id.includes('SSN00303') || i.id.includes('SSN00304') || i.id.includes('SSN00305')), false);
  assert.ok(items.some(i => i.id === 'act-undo'));
  assert.ok(items.some(i => i.id === 'act-clear-filters'));

  // Accent-insensitive lookup finds Ensalamento / Política Social / Afastamentos
  const ensalamentoHits = searchCommandItems(items, 'ensalamento');
  assert.ok(ensalamentoHits.some(h => h.id === 'nav-plan-ensalamento'));

  const politicaHits = searchCommandItems(items, 'politica social');
  assert.ok(politicaHits.some(h => h.category === 'disciplina' && h.title.toLowerCase().includes('política social')));

  const tccSearch = searchCommandItems(items, 'SSN00304');
  assert.equal(tccSearch.length, 0, 'Hidden SSN00304 must never appear in search results');
});

test('print pipeline & security hygiene: standalone A4 HTML strips scripts, preserves page-break rules, separates manual sheet ID, and removes hardcoded personal email', () => {
  const html = buildPrintableHtmlDocument({
    title: 'Ensalamento 2027.1 <script>bad</script>',
    bodyHtml: '<div data-print-break="page">Lembrete</div><script>alert(1)</script><table><thead><tr><th>Sala</th></tr></thead><tbody><tr><td>201</td></tr></tbody></table>',
    orientation: 'landscape'
  });

  assert.equal(html.toLowerCase().includes('<script>'), false, 'Standalone print HTML must neutralize script tags');
  assert.ok(html.includes('size: A4 landscape;'), 'Print stylesheet must configure A4 landscape');
  assert.ok(html.includes('[data-print-break="page"]'), 'Ensalamento reminder break selector must be styled');
  assert.ok(html.includes('Plus Jakarta Sans'), 'Print document must use updated institutional typography');

  const manualCode = readFileSync(resolve(process.cwd(), 'src/components/ManualModal.tsx'), 'utf8');
  const printDlgCode = readFileSync(resolve(process.cwd(), 'src/components/PrintPreviewDialog.tsx'), 'utf8');
  const feederCode = readFileSync(resolve(process.cwd(), 'src/components/ExternalFormFeederView.tsx'), 'utf8');
  const printUtilCode = readFileSync(resolve(process.cwd(), 'src/utils/printSheet.ts'), 'utf8');

  assert.ok(manualCode.includes('id="ssn-manual-print-sheet"'), 'ManualModal must use unique #ssn-manual-print-sheet ID');
  assert.ok(printDlgCode.includes('id="ssn-print-sheet"'), 'PrintPreviewDialog must use #ssn-print-sheet ID');
  assert.ok(manualCode.includes('executeElementPrint('), 'ManualModal must invoke executeElementPrint');
  assert.ok(printDlgCode.includes('executeElementPrint('), 'PrintPreviewDialog must invoke executeElementPrint');
  assert.equal(printUtilCode.includes('printing-active'), false);
  assert.equal(feederCode.includes('adriana.ramos@'), false, 'Feeder test payload must not use a real docente email address');
});









