/**
 * Pure non-destructive patcher for the External Teacher Form HTML (Projeto 1 — Index.html)
 * Preserves the original SSN Form visual identity while injecting v2.6.1 -> v2.9.0 refinements:
 * 1) "E-mail pessoal institucional (@id.uff.br)" label
 * 2) Light "Dias da semana preferenciais (opcional)" pill bar in Disciplinas & Optativas
 * 3) Dynamic hiding of #licenca in .2 semesters (7/8 steps) WITHOUT mentioning the rule in Form UI/Manual
 * 4) Exclusion of Substitutes (including Ethiene) & inactive faculty from #nome select
 * 5) Optativas "Ver Fila & Critérios" modal + summary download (Departamento & Comissão >7 turmas)
 * 6) Pesquisa unified Grupo vs Projeto Isolado + bolsistas quantity/names (100 chars) + non-bolsistas
 * 7) PT-BR capitalization normalizer for ALL-CAPS free-text fields in collect()
 */

import type { CriterioFilaItem, FilaOptativaItem } from './types';

export interface PatchExternalFormOptions {
  forceOpen?: boolean;
  semestreAlvo?: string;
  inactiveDocentes?: string[];
  filaOptativas?: FilaOptativaItem[];
  criteriosFila?: CriterioFilaItem[];
}

const DEFAULT_SUBST_EXCLUIDOS = ['ETHIENE DA PURIFICACAO DOS ANJOS SANTOS'];

export function patchExternalFormHtml(
  rawHtml: string,
  options: PatchExternalFormOptions = {}
): string {
  let html = String(rawHtml || '').replace(/\r\n/g, '\n');

  // 1. Update email label
  html = html.replace(
    /<label class="req" for="email">E-mail institucional<\/label>/,
    '<label class="req" for="email">E-mail pessoal institucional (@id.uff.br)</label>'
  );

  // 2. Inject light, elegant "Dias da semana preferenciais (opcional)" below #dispensaBox in Disciplinas da Graduação
  html = html.replace(
    `<div id="discList"></div>`,
    `<div class="disc-dias-box" id="discDiasBox" style="margin:0 0 14px;padding:12px 15px;border:1px solid var(--line-1);border-radius:var(--r);background:var(--paper-0);transition:.2s var(--ease)">` +
      `<label style="margin-bottom:8px">Dias da semana preferenciais (opcional)</label>` +
      `<div class="pill-group" id="discDias"></div>` +
    `</div>\n          <div id="discList"></div>`
  );

  // 3. In Optativas (#optTurnoWrap): keep only Turno + Dias da semana preferenciais (opcional)
  html = html.replace(
    /<div id="optTurnoWrap" class="reveal" style="display:none"><label>Turno<\/label><div class="pill-group" id="optTurno"><\/div><\/div>/,
    `<div id="optTurnoWrap" class="reveal" style="display:none">` +
      `<div style="margin-bottom:12px"><label>Turno</label><div class="pill-group" id="optTurno"></div></div>` +
      `<div><label>Dias da semana preferenciais (opcional)</label><div class="pill-group" id="optDias"></div></div>` +
    `</div>`
  );

  // 3b. Optativas queue viewer & Departamento/Comissão governance buttons inside #optativas
  html = html.replace(
    `<button type="button" class="btn" id="optConfirmBtn"><i class="fa-solid fa-check"></i>Estou ciente e confirmo</button>\n          </div>`,
    `<button type="button" class="btn" id="optConfirmBtn"><i class="fa-solid fa-check"></i>Estou ciente e confirmo</button>\n          </div>\n          <div id="optQueueBar" style="margin-top:14px;padding:12px 14px;border:1px solid var(--line-1);border-radius:var(--r);background:var(--paper-0);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">\n            <div style="font-size:12.5px;color:var(--ink-2)"><strong>Fila de Optativas:</strong> O Departamento SSN e a Comissão de Planejamento definem o quantitativo semestral de disciplinas optativas ofertadas.</div>\n            <div style="display:flex;gap:8px;flex-wrap:wrap">\n              <button type="button" class="btn btn-sm" id="btnVerFilaOpt"><i class="fa-solid fa-list-ol"></i>Ver Fila &amp; Critérios</button>\n              <button type="button" class="btn btn-sm" id="btnBaixarFilaOpt"><i class="fa-solid fa-download"></i>Baixar Resumo da Fila</button>\n            </div>\n          </div>`
  );

  // 3c. Inject Optativas Queue Modal right before #printArea
  html = html.replace(
    `<div id="printArea" aria-hidden="true"></div>`,
    `<div class="modal-overlay" id="optFilaModal" role="dialog" aria-modal="true" aria-labelledby="optFilaTitle" aria-hidden="true">
  <div class="modal">
    <div class="modal-head">
      <div>
        <h3 id="optFilaTitle"><i class="fa-solid fa-list-ol" style="color:var(--brand);margin-right:6px"></i>Fila de Optativas &amp; Critérios SSN</h3>
        <p id="optFilaPosMsg">Consulta transparente ao posicionamento e critérios definidos pelo Departamento SSN e Comissão de Planejamento.</p>
      </div>
      <button type="button" class="modal-close" id="optFilaClose" aria-label="Fechar">×</button>
    </div>
    <div class="modal-body" id="optFilaBody"></div>
    <div class="modal-foot">
      <button type="button" class="btn" id="optFilaCloseBtn">Fechar</button>
      <button type="button" class="btn btn-primary" id="optFilaDownloadBtn"><i class="fa-solid fa-download"></i>Baixar Resumo (HTML/TXT)</button>
    </div>
  </div>
</div>

<div id="printArea" aria-hidden="true"></div>`
  );

  // 4. Add dynamic IDs for steps counter in subbar + hide #licenca in .2 semesters cleanly
  html = html.replace(
    `<span class="meta-item"><i class="fa-solid fa-layer-group"></i><strong>Etapas</strong><span class="val">8</span></span>`,
    `<span class="meta-item"><i class="fa-solid fa-layer-group"></i><strong>Etapas</strong><span class="val" id="subEtapasVal">8</span></span>`
  );

  html = html.replace(
    `$('licYearLbl').textContent = LIC_YEAR;\n$('licYearInstr').textContent = LIC_YEAR;`,
    `$('licYearLbl').textContent = LIC_YEAR;
$('licYearInstr').textContent = LIC_YEAR;
const IS_SEMESTRE_2 = PERIODO.split('.')[1] === '2';
const TOTAL_ETAPAS = IS_SEMESTRE_2 ? 7 : 8;
if ($('subEtapasVal')) $('subEtapasVal').textContent = String(TOTAL_ETAPAS);
if (IS_SEMESTRE_2) {
  if ($('licenca')) $('licenca').style.display = 'none';
  const sugStep = document.querySelector('#sugestoes .panel-step-num');
  if (sugStep) sugStep.textContent = '07';
  const manSub = document.querySelector('#manualModal .modal-head p');
  if (manSub) manSub.textContent = 'Guia rápido das 7 etapas para consulta ou impressão em PDF.';
}`
  );

  // 4b. Update ORDER & renderNav for 7/8 stages dynamically
  html = html.replace(
    `const ORDER = ['identificacao','disciplinas','optativas','orientacao','pesquisa','extensao','licenca','sugestoes'];`,
    `const ORDER = IS_SEMESTRE_2 ? ['identificacao','disciplinas','optativas','orientacao','pesquisa','extensao','sugestoes'] : ['identificacao','disciplinas','optativas','orientacao','pesquisa','extensao','licenca','sugestoes'];`
  );
  html = html.replace(
    `  $('sbTotal').textContent = done + '/8';\n  const pct = Math.round(done / 8 * 100);`,
    `  $('sbTotal').textContent = done + '/' + TOTAL_ETAPAS;\n  const pct = Math.round(done / TOTAL_ETAPAS * 100);`
  );

  // 5. Reset updates for #optDias and #discDias
  html = html.replace(
    `['optNucleo','optTurno','oriQtd','oriAtual','oriPosAtual','licencaPills'].forEach(id => { if ($(id)) setPillValue($(id), ''); });`,
    `['optNucleo','optTurno','oriQtd','oriAtual','oriPosAtual','licencaPills'].forEach(id => { if ($(id)) setPillValue($(id), ''); });
  if ($('optDias')) setPillValue($('optDias'), [], true);
  if ($('discDias')) setPillValue($('discDias'), [], true);`
  );

  // 6. Build Seg..Sex + "A critério da Comissão de Planejamento" weekday pills + PT-BR casing helper + Optativas Queue Modal data
  const filaResumo = (options.filaOptativas || []).slice(0, 60).map((f, idx) => ({
    pos: f.posicao || idx + 1,
    docente: f.docente,
    prioridade: f.prioridade || '',
    observacoes: f.observacoes || ''
  }));
  const critsResumo = (options.criteriosFila || []).filter(c => c.ativo).map(c => ({
    codigo: c.codigo,
    titulo: c.titulo,
    descricao: c.descricao
  }));

  html = html.replace(
    `buildPills($('optTurno'), OPT_TURNOS);`,
    `const DIAS_PREF_OPTS = ['Seg','Ter','Qua','Qui','Sex','A critério da Comissão de Planejamento'];
const CRITERIO_COMISSAO_LBL = 'A critério da Comissão de Planejamento';
function buildDayPrefPills(container){
  if (!container) return;
  container.innerHTML = DIAS_PREF_OPTS.map(o => '<button type="button" data-val="' + esc(o) + '">' + esc(o) + '</button>').join('');
  container.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.val;
      if (val === CRITERIO_COMISSAO_LBL) {
        const was = btn.classList.contains('active');
        container.querySelectorAll('button').forEach(b => b.classList.remove('active'));
        if (!was) btn.classList.add('active');
      } else {
        const critBtn = container.querySelector('button[data-val="' + CRITERIO_COMISSAO_LBL + '"]');
        if (critBtn) critBtn.classList.remove('active');
        btn.classList.toggle('active');
      }
      tocar();
    });
  });
}
buildPills($('optTurno'), OPT_TURNOS);
buildDayPrefPills($('optDias'));
buildDayPrefPills($('discDias'));

const PT_SIGLAS_SET = new Set(['UFF','SSN','ESS','PROGRAD','PROEX','PROAES','PROGEPE','PROPLAN','PROPPI','PROAD','PIBIC','PIBID','PIBITI','CAPES','CNPQ','FAPERJ','TCC','SAE','OTP','NETESS','UFFESPA','HDMI','AC','EV','OP','PDF','LGPD','CRESS','SIAPE','UERJ','UFRJ','FIOCRUZ','SUAS','SUS','INSS','ONU','CNJ']);
const PT_PREP_SET = new Set(['de','da','do','das','dos','e','em','na','no','nas','nos','a','o','as','os','com','por','para','ao','aos','à','às','ou','sob','entre','sem']);
function isUpperCaseDominant(s){
  const letters = String(s || '').replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '');
  if (letters.length < 3) return false;
  let up = 0;
  for (let i = 0; i < letters.length; i++) if (letters[i] === letters[i].toUpperCase() && letters[i] !== letters[i].toLowerCase()) up++;
  return (up / letters.length) >= 0.72;
}
function ptTitleCase(input){
  const s = String(input || '').trim().replace(/\\s+/g, ' ');
  if (!s || !isUpperCaseDominant(s)) return s;
  const words = s.split(' ');
  return words.map((w, idx) => {
    const clean = w.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ0-9-]/g, '');
    const upClean = clean.toUpperCase();
    if (PT_SIGLAS_SET.has(upClean)) return w.toUpperCase();
    const low = w.toLowerCase();
    if (idx > 0 && idx < words.length - 1 && PT_PREP_SET.has(low)) return low;
    return low.charAt(0).toUpperCase() + low.slice(1);
  }).join(' ');
}
function ptSentCase(input){
  const s = String(input || '').trim();
  if (!s || !isUpperCaseDominant(s)) return s;
  return s.toLowerCase().replace(/(^|[.!?\\n]\\s*)([a-zà-öø-ÿ])/g, (_, p, c) => p + c.toUpperCase())
    .replace(/\\b([a-z]{2,8})\\b/gi, m => PT_SIGLAS_SET.has(m.toUpperCase()) ? m.toUpperCase() : m);
}

const FILA_OPTATIVAS_DATA = ${JSON.stringify(filaResumo)};
const CRITERIOS_FILA_DATA = ${JSON.stringify(critsResumo)};
function renderOptFilaBody(){
  const body = $('optFilaBody'), msg = $('optFilaPosMsg');
  if (!body) return;
  const docSel = nomeSel ? nomeSel.value : '';
  const mine = docSel && docSel !== 'Substituto' && docSel !== 'Novo docente'
    ? FILA_OPTATIVAS_DATA.find(f => norm(f.docente) === norm(docSel))
    : null;
  if (msg) {
    msg.textContent = mine
      ? ('Sua posição registrada na Fila de Optativas: #' + mine.pos + ' (' + (mine.prioridade || 'em acompanhamento') + ').')
      : 'A definição do quantitativo semestral de optativas pertence ao Departamento SSN e à Comissão de Planejamento.';
  }
  const critHtml = CRITERIOS_FILA_DATA.length
    ? '<div class="review-section"><h4>Critérios Ativos (Departamento SSN &amp; Comissão de Planejamento)</h4>' +
      CRITERIOS_FILA_DATA.map(c => '<div class="review-row"><div class="k">' + esc(c.codigo) + '</div><div class="v"><strong>' + esc(c.titulo) + '</strong> — ' + esc(c.descricao) + '</div></div>').join('') +
      '</div>'
    : '<div class="review-section"><h4>Critérios Departamento SSN</h4><div class="v">O Departamento SSN e a Comissão de Planejamento definem o quantitativo semestral de turmas optativas, considerando vigência do pedido, interstício de 4 semestres e regularidade no formulário.</div></div>';
  const filaHtml = FILA_OPTATIVAS_DATA.length
    ? '<div class="review-section"><h4>Posicionamento Atual na Fila (' + FILA_OPTATIVAS_DATA.length + ' docentes)</h4>' +
      '<table class="review-table"><thead><tr><th style="width:48px">#</th><th>Docente</th><th>Histórico / Prioridade</th><th>Observação</th></tr></thead><tbody>' +
      FILA_OPTATIVAS_DATA.map(f => {
        const isMe = mine && mine.pos === f.pos;
        return '<tr' + (isMe ? ' style="background:var(--brand-soft);font-weight:600"' : '') + '><td>' + esc(f.pos) + '</td><td>' + esc(f.docente) + (isMe ? ' (Você)' : '') + '</td><td>' + esc(f.prioridade) + '</td><td>' + esc(f.observacoes || '—') + '</td></tr>';
      }).join('') + '</tbody></table></div>'
    : '<div class="review-empty">A fila completa pode ser consultada na Secretaria do Departamento SSN.</div>';
  body.innerHTML = critHtml + filaHtml;
}
function baixarResumoFilaTxt(){
  const linhas = [
    'DEPARTAMENTO DE SERVIÇO SOCIAL DE NITERÓI (SSN/ESS/UFF)',
    'FILA DE OPTATIVAS & CRITÉRIOS DO DEPARTAMENTO — ' + PERIODO,
    'Observação: O Departamento SSN e a Comissão de Planejamento definem o quantitativo semestral de disciplinas optativas ofertadas.',
    '',
    'CRITÉRIOS ATIVOS:',
    ...CRITERIOS_FILA_DATA.map(c => '- [' + c.codigo + '] ' + c.titulo + ': ' + c.descricao),
    '',
    'FILA ATUAL (' + FILA_OPTATIVAS_DATA.length + '):',
    ...FILA_OPTATIVAS_DATA.map(f => '#' + f.pos + ' | ' + f.docente + ' | ' + f.prioridade + (f.observacoes ? ' | ' + f.observacoes : ''))
  ];
  baixarBlobArquivo('Fila_Optativas_Criterios_SSN_' + PERIODO.replace('.', '_') + '.txt', new Blob([linhas.join('\\n')], { type: 'text/plain;charset=utf-8' }));
  toast('Resumo da Fila de Optativas baixado.', 'ok');
}
if ($('btnVerFilaOpt')) $('btnVerFilaOpt').addEventListener('click', () => { renderOptFilaBody(); abrirDialogoOverlay($('optFilaModal'), $('optFilaClose')); });
if ($('btnBaixarFilaOpt')) $('btnBaixarFilaOpt').addEventListener('click', baixarResumoFilaTxt);
if ($('optFilaDownloadBtn')) $('optFilaDownloadBtn').addEventListener('click', baixarResumoFilaTxt);
if ($('optFilaClose')) $('optFilaClose').addEventListener('click', () => fecharDialogoOverlay($('optFilaModal')));
if ($('optFilaCloseBtn')) $('optFilaCloseBtn').addEventListener('click', () => fecharDialogoOverlay($('optFilaModal')));
if ($('optFilaModal')) $('optFilaModal').addEventListener('click', e => { if (e.target === $('optFilaModal')) fecharDialogoOverlay($('optFilaModal')); });`
  );

  // 7. Disable #discDiasBox cleanly when Dispensado (Chefia ou Licença) is active
  if (html.includes("$('discList').classList.toggle('disc-list-disabled', estaDispensado());")) {
    html = html.replace(
      `$('discList').classList.toggle('disc-list-disabled', estaDispensado());`,
      `$('discList').classList.toggle('disc-list-disabled', estaDispensado());
  if ($('discDiasBox')) $('discDiasBox').classList.toggle('disc-list-disabled', estaDispensado());`
    );
  } else {
    html = html.replace(
      `$('discList').classList.toggle('disc-list-disabled', ativo);`,
      `$('discList').classList.toggle('disc-list-disabled', ativo);
  if ($('discDiasBox')) $('discDiasBox').classList.toggle('disc-list-disabled', ativo);`
    );
  }

  // 8. Upgrade #pesquisa section: Grupo vs Projeto Isolado + Bolsistas Qtd & Credit Name (100 chars) + Não-Bolsistas
  html = html.replace(
    `/* Pesquisa */\nconst novaPesq = () => ({ nucleo: '', pesq: [], externos: '', linhas: '', possuiBolsistas: '', tipoBolsa: '' });`,
    `/* Pesquisa (Grupo/Núcleo ou Projeto Isolado + Bolsistas creditados + Não-bolsistas) */
function pesqBolsHtml(i, r){
  const sim = r.possuiBolsistas === 'Sim', nao = r.possuiBolsistas === 'Não';
  const naoBolSim = r.possuiNaoBolsistas === 'Sim', naoBolNao = r.possuiNaoBolsistas === 'Não';
  let h = '<div class="field"><label>Possui bolsistas de graduação?</label><div class="pill-group">' +
    '<button type="button" class="' + (sim ? 'active' : '') + '" data-act="bols" data-col="pesquisa" data-i="' + i + '" data-v="Sim">Sim</button>' +
    '<button type="button" class="' + (nao ? 'active' : '') + '" data-act="bols" data-col="pesquisa" data-i="' + i + '" data-v="Não">Não</button></div></div>';
  if (sim) {
    h += '<div class="field"><label>Quantos bolsistas?</label><div class="pill-group">' +
      ['1','2','3 ou mais'].map(q => '<button type="button" class="' + (r.qtdBolsistas === q ? 'active' : '') + '" data-act="qtd-bols" data-i="' + i + '" data-v="' + q + '">' + q + '</button>').join('') +
      '</div></div>' +
      '<div class="field"><label>Qual tipo de bolsa? (máximo 50 caracteres)</label><input maxlength="50" value="' + esc(r.tipoBolsa || '') + '" placeholder="Ex.: PIBIC, PIBIT, PROEX..." data-col="pesquisa" data-i="' + i + '" data-field="tipoBolsa"></div>' +
      '<div class="field"><label>Se possível, nome completo do(s) bolsista(s) para que ele seja creditado (opcional, até 100 caracteres)</label><input maxlength="100" value="' + esc(r.nomesBolsistas || '') + '" placeholder="Ex.: Maria Silva; João Pereira" data-col="pesquisa" data-i="' + i + '" data-field="nomesBolsistas"></div>';
  }
  h += '<div class="field" style="margin-bottom:' + (naoBolSim ? '10px' : '0') + '"><label>Existem alunos de graduação não-bolsistas?</label><div class="pill-group">' +
    '<button type="button" class="' + (naoBolSim ? 'active' : '') + '" data-act="nao-bols" data-i="' + i + '" data-v="Sim">Sim</button>' +
    '<button type="button" class="' + (naoBolNao ? 'active' : '') + '" data-act="nao-bols" data-i="' + i + '" data-v="Não">Não</button></div></div>';
  if (naoBolSim) {
    h += '<div class="field" style="margin-bottom:0"><label>Quantidade de alunos não-bolsistas</label><div class="pill-group">' +
      ['1','2','3 ou mais'].map(q => '<button type="button" class="' + (r.qtdNaoBolsistas === q ? 'active' : '') + '" data-act="qtd-nao-bols" data-i="' + i + '" data-v="' + q + '">' + q + '</button>').join('') +
      '</div></div>';
  }
  return h;
}
const novaPesq = () => ({ tipoPesquisa: 'Grupo', nucleo: '', pesq: [], externos: '', linhas: '', possuiBolsistas: '', tipoBolsa: '', qtdBolsistas: '', nomesBolsistas: '', possuiNaoBolsistas: '', qtdNaoBolsistas: '' });`
  );

  html = html.replace(
    `function drawPesquisa(){
  const opts = '<option value="">+ Adicionar docente do SSN…</option>' + DOCENTES.map(d => '<option>' + esc(d) + '</option>').join('');
  $('list-pesquisa').innerHTML = state.pesquisa.map((r, i) =>
    '<div class="entry"><div class="entry-head"><span>Projeto ' + (i + 1) + '</span><button type="button" class="rm" data-act="rm-pesquisa" data-i="' + i + '">Remover</button></div>' +
    '<div class="field"><label>Núcleo / Grupo</label><input value="' + esc(r.nucleo) + '" data-col="pesquisa" data-i="' + i + '" data-field="nucleo"></div>' +
    '<div class="field"><label>Pesquisadoras/es do SSN</label>' +
      '<div class="chips-box" style="margin-bottom:6px">' + r.pesq.map((n, j) => '<span class="chip">' + esc(n) + '<button type="button" aria-label="Remover ' + esc(n) + '" data-act="rm-pesq-doc" data-i="' + i + '" data-j="' + j + '">×</button></span>').join('') + '</div>' +
      '<select data-act="add-pesq-doc" data-i="' + i + '">' + opts + '</select>' +
      '<p class="hint">Você é incluído(a) automaticamente — não precisa se adicionar.</p></div>' +
    '<div class="field"><label>Pesquisadoras/es externos ao SSN (separe com ponto e vírgula)</label><input value="' + esc(r.externos) + '" placeholder="Ex.: Prof. Dr. Silva (USP); Dra. Joana (UFRJ)" data-col="pesquisa" data-i="' + i + '" data-field="externos"></div>' +
    '<div class="field"><label>Linhas de Pesquisa</label><textarea data-col="pesquisa" data-i="' + i + '" data-field="linhas">' + esc(r.linhas) + '</textarea></div>' +
    bolsHtml('pesquisa', i, r) + '</div>').join('') || '<p class="hint">Nenhum registro ainda.</p>';
  $('btnAddPesquisa').innerHTML = '<i class="fa-solid fa-plus"></i>' + (state.pesquisa.length ? 'Adicionar' : 'Informar') + ' Projeto/Núcleo';
  renderNav();
}`,
    `function drawPesquisa(){
  const opts = '<option value="">+ Adicionar docente do SSN…</option>' + DOCENTES.map(d => '<option>' + esc(d) + '</option>').join('');
  $('list-pesquisa').innerHTML = state.pesquisa.map((r, i) => {
    const isIso = r.tipoPesquisa === 'Projeto Isolado';
    return '<div class="entry"><div class="entry-head"><span>Registro ' + (i + 1) + '</span><button type="button" class="rm" data-act="rm-pesquisa" data-i="' + i + '">Remover</button></div>' +
    '<div class="field"><label>Modalidade da Pesquisa</label><div class="pill-group">' +
      '<button type="button" class="' + (!isIso ? 'active' : '') + '" data-act="tipo-pesq" data-i="' + i + '" data-v="Grupo">Grupo / Núcleo de Pesquisa</button>' +
      '<button type="button" class="' + (isIso ? 'active' : '') + '" data-act="tipo-pesq" data-i="' + i + '" data-v="Projeto Isolado">Projeto Isolado (individual ou inicial)</button>' +
    '</div></div>' +
    '<div class="field"><label>' + (isIso ? 'Título do Projeto Isolado' : 'Núcleo / Grupo de Pesquisa') + '</label><input value="' + esc(r.nucleo) + '" placeholder="' + (isIso ? 'Título do projeto individual ou inicial' : 'Nome ou sigla do núcleo/grupo') + '" data-col="pesquisa" data-i="' + i + '" data-field="nucleo"></div>' +
    '<div class="field"><label>Pesquisadoras/es do SSN</label>' +
      '<div class="chips-box" style="margin-bottom:6px">' + r.pesq.map((n, j) => '<span class="chip">' + esc(n) + '<button type="button" aria-label="Remover ' + esc(n) + '" data-act="rm-pesq-doc" data-i="' + i + '" data-j="' + j + '">×</button></span>').join('') + '</div>' +
      '<select data-act="add-pesq-doc" data-i="' + i + '">' + opts + '</select>' +
      '<p class="hint">Você é incluído(a) automaticamente — não precisa se adicionar.</p></div>' +
    '<div class="field"><label>Pesquisadoras/es externos ao SSN (separe com ponto e vírgula)</label><input value="' + esc(r.externos) + '" placeholder="Ex.: Prof. Dr. Silva (USP); Dra. Joana (UFRJ)" data-col="pesquisa" data-i="' + i + '" data-field="externos"></div>' +
    '<div class="field"><label>Linhas de Pesquisa</label><textarea data-col="pesquisa" data-i="' + i + '" data-field="linhas">' + esc(r.linhas) + '</textarea></div>' +
    pesqBolsHtml(i, r) + '</div>';
  }).join('') || '<p class="hint">Nenhum registro ainda.</p>';
  $('btnAddPesquisa').innerHTML = '<i class="fa-solid fa-plus"></i>' + (state.pesquisa.length ? 'Adicionar' : 'Informar') + ' Grupo ou Projeto Isolado';
  renderNav();
}`
  );

  html = html.replace(
    `  else if (b.dataset.act === 'bols') setBols(b.dataset.col, i, b.dataset.v);\n});`,
    `  else if (b.dataset.act === 'bols') {
    if (b.dataset.col === 'pesquisa' && b.dataset.v !== 'Sim') {
      state.pesquisa[i].qtdBolsistas = '';
      state.pesquisa[i].nomesBolsistas = '';
    }
    setBols(b.dataset.col, i, b.dataset.v);
  }
  else if (b.dataset.act === 'tipo-pesq') { state.pesquisa[i].tipoPesquisa = b.dataset.v; drawPesquisa(); tocar(); }
  else if (b.dataset.act === 'qtd-bols') { state.pesquisa[i].qtdBolsistas = b.dataset.v; drawPesquisa(); tocar(); }
  else if (b.dataset.act === 'nao-bols') { state.pesquisa[i].possuiNaoBolsistas = b.dataset.v; if (b.dataset.v !== 'Sim') state.pesquisa[i].qtdNaoBolsistas = ''; drawPesquisa(); tocar(); }
  else if (b.dataset.act === 'qtd-nao-bols') { state.pesquisa[i].qtdNaoBolsistas = b.dataset.v; drawPesquisa(); tocar(); }
});`
  );

  // 9. Prefill support in aplicarDados()
  html = html.replace(
    `  const o = d.optativas || {};`,
    `  const dispAtivo = typeof estaDispensado === 'function' ? estaDispensado() : !!state.dispensadoChefia;
  if (!dispAtivo && $('discDias')) {
    const g0 = (d.disciplinasGraduacao || [])[0] || {};
    const diasSalvos = g0.criterioComissao ? [CRITERIO_COMISSAO_LBL] : (Array.isArray(g0.diasPreferenciais) ? g0.diasPreferenciais : []);
    setPillValue($('discDias'), diasSalvos, true);
  } else if ($('discDias')) {
    setPillValue($('discDias'), [], true);
  }
  const o = d.optativas || {};`
  );
  html = html.replace(
    `  setPillValue($('optTurno'), o.turno || '');`,
    `  setPillValue($('optTurno'), o.turno || '');
  if ($('optDias')) setPillValue($('optDias'), Array.isArray(o.diasSemana) ? o.diasSemana : [], true);`
  );
  html = html.replace(
    `  else state.pesquisa = (d.pesquisa || []).map(p => Object.assign(novaPesq(), {\n    nucleo: p.nucleo || '', pesq: dividir(p.pesquisadores).filter(n => norm(n) !== eu), externos: p.docentesExternos || '',\n    linhas: p.linhas || '', possuiBolsistas: p.possuiBolsistas || '', tipoBolsa: p.tipoBolsa || '' }));`,
    `  else state.pesquisa = (d.pesquisa || []).map(p => Object.assign(novaPesq(), {\n    tipoPesquisa: p.tipoPesquisa === 'Projeto Isolado' ? 'Projeto Isolado' : 'Grupo',\n    nucleo: p.nucleo || '', pesq: dividir(p.pesquisadores).filter(n => norm(n) !== eu), externos: p.docentesExternos || '',\n    linhas: p.linhas || '', possuiBolsistas: p.possuiBolsistas || '', tipoBolsa: p.tipoBolsa || '',\n    qtdBolsistas: p.qtdBolsistas || '', nomesBolsistas: p.nomesBolsistas || '',\n    possuiNaoBolsistas: p.possuiNaoBolsistas || '', qtdNaoBolsistas: p.qtdNaoBolsistas || '' }));`
  );

  // 10. Update collect() payload with PT-BR casing normalization + Pesquisa extra fields + .2 empty licenca
  html = html.replace(
    `    identificacao: { email: $('email').value.trim(), nome: nomeSel.value, nivel: $('nivel').value,
      substNome: $('substNome').value.trim(), substSiape: $('substSiape').value.trim(), cress: $('cress').value.trim(),
      cargo: $('cargo').value, cargoOutro: $('cargoOutro').value.trim(), cargoFuncao: $('cargoFuncao').value,
      licencaProxSem: $('licencaProxSem') ? $('licencaProxSem').value : '' },
    disciplinasDispensado: dispensado,
    disciplinasDispensaMotivo: motivoDisp,
    disciplinasGraduacao: dispensado ? [] : Object.keys(state.disciplinas).map(cod => {
      const f = DISCIPLINAS_GRAD.find(d => d[1] === cod);
      return { codigo: cod, nome: f ? f[0] : cod, turno: state.disciplinas[cod].turno };
    }),
    optativas: { nucleo: getPillValue($('optNucleo'), false), outro: $('optOutro').value.trim(), disciplina: $('optDisciplina').value.trim(),
      turno: getPillValue($('optTurno'), false), confirmado: optConfirmed },
    orientacao: { possibilidades: getPillValue($('oriQtd'), false), justificativa: $('oriJustif').value.trim(),
      orientandosAtual: getPillValue($('oriAtual'), false), temasInteresse: state.temas.slice(),
      orientandosPosAtual: getPillValue($('oriPosAtual'), false) },
    pesquisa: state.pesquisa.filter(r => r.nucleo.trim() || r.pesq.length || r.externos.trim() || r.linhas.trim()).map(r => ({
      nucleo: r.nucleo.trim(), pesquisadores: r.pesq.join('; '), docentesExternos: r.externos.trim(), linhas: r.linhas.trim(),
      possuiBolsistas: r.possuiBolsistas, tipoBolsa: r.tipoBolsa })),
    extensao: state.extensao.filter(r => r.titulo.trim()).map(r => ({
      tipo: r.tipo, titulo: r.titulo.trim(), coordenacao: r.coordenacao.filter(Boolean), docentesExternos: r.externos.trim(),
      periodo: r.periodo, possuiBolsistas: r.possuiBolsistas, tipoBolsa: r.tipoBolsa })),
    licenca: { resposta: lic, ano: LIC_YEAR, outro: lic === 'Outro' ? $('licencaOutro').value.trim() : '' },
    sugestoes: $('sugestoesTxt').value.trim()`,
    `    identificacao: { email: $('email').value.trim(), nome: nomeSel.value, nivel: $('nivel').value,
      substNome: ptTitleCase($('substNome').value), substSiape: $('substSiape').value.trim(), cress: $('cress').value.trim(),
      cargo: $('cargo').value, cargoOutro: ptTitleCase($('cargoOutro').value), cargoFuncao: $('cargoFuncao').value,
      licencaProxSem: $('licencaProxSem') ? $('licencaProxSem').value : '' },
    disciplinasDispensado: dispensado,
    disciplinasDispensaMotivo: motivoDisp,
    disciplinasGraduacao: dispensado ? [] : Object.keys(state.disciplinas).map(cod => {
      const f = DISCIPLINAS_GRAD.find(d => d[1] === cod);
      const discDiasSel = $('discDias') ? getPillValue($('discDias'), true) : [];
      const discCrit = discDiasSel.indexOf(CRITERIO_COMISSAO_LBL) >= 0;
      const discDiasPref = discDiasSel.filter(v => v !== CRITERIO_COMISSAO_LBL);
      return { codigo: cod, nome: f ? f[0] : cod, turno: state.disciplinas[cod].turno, diasPreferenciais: discDiasPref, criterioComissao: discCrit };
    }),
    optativas: { nucleo: getPillValue($('optNucleo'), false), outro: ptTitleCase($('optOutro').value), disciplina: ptTitleCase($('optDisciplina').value),
      turno: getPillValue($('optTurno'), false), diasSemana: $('optDias') ? getPillValue($('optDias'), true) : [], confirmado: optConfirmed },
    orientacao: { possibilidades: getPillValue($('oriQtd'), false), justificativa: ptSentCase($('oriJustif').value),
      orientandosAtual: getPillValue($('oriAtual'), false), temasInteresse: state.temas.map(ptTitleCase),
      orientandosPosAtual: getPillValue($('oriPosAtual'), false) },
    pesquisa: state.pesquisa.filter(r => r.nucleo.trim() || r.pesq.length || r.externos.trim() || r.linhas.trim()).map(r => ({
      tipoPesquisa: r.tipoPesquisa === 'Projeto Isolado' ? 'Projeto Isolado' : 'Grupo',
      nucleo: ptTitleCase(r.nucleo), pesquisadores: r.pesq.join('; '), docentesExternos: ptTitleCase(r.externos), linhas: ptSentCase(r.linhas),
      possuiBolsistas: r.possuiBolsistas, tipoBolsa: ptTitleCase(r.tipoBolsa),
      qtdBolsistas: r.possuiBolsistas === 'Sim' ? (r.qtdBolsistas || '') : '',
      nomesBolsistas: r.possuiBolsistas === 'Sim' ? ptTitleCase(String(r.nomesBolsistas || '').slice(0, 100)) : '',
      possuiNaoBolsistas: r.possuiNaoBolsistas || '',
      qtdNaoBolsistas: r.possuiNaoBolsistas === 'Sim' ? (r.qtdNaoBolsistas || '') : '' })),
    extensao: state.extensao.filter(r => r.titulo.trim()).map(r => ({
      tipo: r.tipo, titulo: ptTitleCase(r.titulo), coordenacao: r.coordenacao.filter(Boolean), docentesExternos: ptTitleCase(r.externos),
      periodo: r.periodo, possuiBolsistas: r.possuiBolsistas, tipoBolsa: ptTitleCase(r.tipoBolsa) })),
    licenca: IS_SEMESTRE_2 ? { resposta: '', ano: LIC_YEAR, outro: '' } : { resposta: lic, ano: LIC_YEAR, outro: lic === 'Outro' ? ptSentCase($('licencaOutro').value) : '' },
    sugestoes: ptSentCase($('sugestoesTxt').value)`
  );

  // 11. Skip #licenca validation in .2 semesters + validate Pesquisa modalidade title
  html = html.replace(
    `  if (!getPillValue($('licencaPills'), false)) e('licenca', 'Escolha uma opção em Programação de Licença.');`,
    `  if (!IS_SEMESTRE_2 && !getPillValue($('licencaPills'), false)) e('licenca', 'Escolha uma opção em Programação de Licença.');`
  );

  // 12. Update buildReviewHtml to show days / Pesquisa details / omit Licenca in .2
  html = html.replace(
    `    h += d.disciplinasGraduacao.length ? '<table class="review-table"><thead><tr><th style="width:110px">Código</th><th>Disciplina</th><th style="width:110px">Turno</th></tr></thead><tbody>' +`,
    `    const gFirst = d.disciplinasGraduacao[0] || {};
    const prefDiscTxt = gFirst.criterioComissao ? CRITERIO_COMISSAO_LBL : (gFirst.diasPreferenciais && gFirst.diasPreferenciais.length ? gFirst.diasPreferenciais.join(', ') : '');
    if (prefDiscTxt) h += row('Dias preferenciais', esc(prefDiscTxt));
    h += d.disciplinasGraduacao.length ? '<table class="review-table"><thead><tr><th style="width:110px">Código</th><th>Disciplina</th><th style="width:110px">Turno</th></tr></thead><tbody>' +`
  );
  html = html.replace(
    `if (d.optativas.turno) h += row('Turno', esc(d.optativas.turno));`,
    `if (d.optativas.turno) h += row('Turno', esc(d.optativas.turno));
  if (d.optativas.diasSemana && d.optativas.diasSemana.length) h += row('Dias preferenciais', esc(d.optativas.diasSemana.join(', ')));`
  );
  html = html.replace(
    `  h += d.pesquisa.length ? '<table class="review-table"><thead><tr><th>Núcleo/Grupo</th><th>Pesquisadoras/es (SSN)</th><th>Externos</th><th>Bolsistas</th></tr></thead><tbody>' +
    d.pesquisa.map(p => '<tr><td>' + esc(p.nucleo || '—') + '</td><td>' + esc(p.pesquisadores || 'só você') + '</td><td>' + esc(p.docentesExternos || '—') + '</td><td>' + esc(bols(p)) + '</td></tr>').join('') + '</tbody></table>' : '<div class="review-empty">Nenhum projeto informado.</div>';`,
    `  h += d.pesquisa.length ? '<table class="review-table"><thead><tr><th>Modalidade / Núcleo</th><th>Pesquisadoras/es (SSN)</th><th>Externos</th><th>Bolsistas &amp; Não-bolsistas</th></tr></thead><tbody>' +
    d.pesquisa.map(p => {
      const bTxt = (p.possuiBolsistas === 'Sim' ? ('Sim' + (p.qtdBolsistas ? ' (' + p.qtdBolsistas + ')' : '') + (p.tipoBolsa ? ' — ' + p.tipoBolsa : '') + (p.nomesBolsistas ? ' · Crédito: ' + p.nomesBolsistas : '')) : (p.possuiBolsistas || '—')) +
        (p.possuiNaoBolsistas === 'Sim' ? ' · Não-bolsistas: ' + (p.qtdNaoBolsistas || 'Sim') : '');
      return '<tr><td><strong>' + esc(p.tipoPesquisa || 'Grupo') + ':</strong> ' + esc(p.nucleo || '—') + '</td><td>' + esc(p.pesquisadores || 'só você') + '</td><td>' + esc(p.docentesExternos || '—') + '</td><td>' + esc(bTxt) + '</td></tr>';
    }).join('') + '</tbody></table>' : '<div class="review-empty">Nenhum projeto informado.</div>';`
  );
  html = html.replace(
    `  h += '</div><div class="review-section"><h4><i class="fa-solid fa-plane-departure"></i>Programação de Licença — ' + LIC_YEAR + '</h4>' + row('Resposta', esc(d.licenca.resposta)) + (d.licenca.outro ? row('Especificação', esc(d.licenca.outro)) : '') + '</div>';`,
    `  h += '</div>';\n  if (!IS_SEMESTRE_2) { h += '<div class="review-section"><h4><i class="fa-solid fa-plane-departure"></i>Programação de Licença — ' + LIC_YEAR + '</h4>' + row('Resposta', esc(d.licenca.resposta)) + (d.licenca.outro ? row('Especificação', esc(d.licenca.outro)) : '') + '</div>'; }`
  );

  // 13. Update embedded htmlManualFormulario() WITHOUT mentioning the .2 license-hiding rule anywhere
  html = html.replace(
    `    '<div>Guia passo a passo das 8 etapas para preenchimento antes ou durante o envio (' + esc(PERIODO) + ')</div></div>' +`,
    `    '<div>Guia passo a passo das ' + TOTAL_ETAPAS + ' etapas para preenchimento antes ou durante o envio (' + esc(PERIODO) + ')</div></div>' +`
  );
  html = html.replace(
    `    '<li><strong>Optativas:</strong> Escolha o núcleo ou "Não tenho interesse.". Se houver interesse, informe disciplina, turno e clique em <strong>Estou ciente e confirmo</strong>.</li>' +`,
    `    '<li><strong>Optativas:</strong> Escolha o núcleo ou "Não tenho interesse.". Se houver interesse, informe disciplina, turno, dias preferenciais opcionais e clique em <strong>Estou ciente e confirmo</strong>. Use <em>Ver Fila &amp; Critérios</em> para acompanhar a fila definida pelo Departamento SSN e pela Comissão de Planejamento.</li>' +`
  );
  html = html.replace(
    `    '<div class="mf-step">5. Pesquisa, 6. Extensão, 7. Licença &amp; 8. Sugestões</div>' +
    '<ul class="mf-list"><li><strong>Pesquisa e Extensão:</strong> Você já é incluído(a) automaticamente; adicione apenas colegas SSN, separe externos por ponto e vírgula (;) e informe se há bolsistas (até 50 caracteres).</li>' +
    '<li><strong>Programação de Licença:</strong> Escolha uma opção para ' + LIC_YEAR + ' (se "Outro", especifique em até 20 caracteres).</li>' +
    '<li><strong>Revisão e Envio:</strong> Use <em>Revisar e enviar</em> para conferir tudo e confirmar; o comprovante em PDF será exibido na tela e enviado por <em>ssn.ess@id.uff.br</em>.</li></ul>';`,
    `    '<div class="mf-step">' + (IS_SEMESTRE_2 ? '5. Pesquisa, 6. Extensão &amp; 7. Sugestões' : '5. Pesquisa, 6. Extensão, 7. Licença &amp; 8. Sugestões') + '</div>' +
    '<ul class="mf-list"><li><strong>Pesquisa e Extensão:</strong> Em Pesquisa, escolha entre <em>Grupo / Núcleo de Pesquisa</em> ou <em>Projeto Isolado (individual ou inicial)</em>, informe bolsistas (quantidade, tipo e nome opcional para crédito em até 100 caracteres) e alunos não-bolsistas.</li>' +
    (!IS_SEMESTRE_2 ? '<li><strong>Programação de Licença:</strong> Escolha uma opção para ' + LIC_YEAR + ' (se "Outro", especifique em até 20 caracteres).</li>' : '') +
    '<li><strong>Revisão e Envio:</strong> Use <em>Revisar e enviar</em> para conferir tudo e confirmar; o comprovante em PDF será exibido na tela e enviado por <em>ssn.ess@id.uff.br</em>.</li></ul>';`
  );

  // 14. Exclude inactive docentes and Substitutos (always including Ethiene) from #nome dropdown
  const combinedExcluidos = Array.from(
    new Set([...DEFAULT_SUBST_EXCLUIDOS, ...(options.inactiveDocentes || [])])
  );
  const inactiveJson = JSON.stringify(combinedExcluidos);
  html = html.replace(
    `let OPTATIVAS_CAT = [];`,
    `DISCIPLINAS_GRAD = (typeof DISCIPLINAS_GRAD !== 'undefined' ? DISCIPLINAS_GRAD : []).filter(d => !['SSN00303', 'SSN00304', 'SSN00305'].includes(String(d[1] || '').toUpperCase()));
let OPTATIVAS_CAT = [];`
  );
  html = html.replace(
    'function renderDocentesSelect(listaDocs){',
    `const INATIVOS_SET = new Set(${inactiveJson}.map(n => String(n || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toUpperCase().trim()));
DOCENTES = DOCENTES.filter(n => !INATIVOS_SET.has(String(n || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toUpperCase().trim()));
function renderDocentesSelect(listaDocs){`
  );
  html = html.replace(
    `DOCENTES = (listaDocs || DOCENTES).slice().sort((a, b) => a.localeCompare(b, 'pt-BR'));`,
    `DOCENTES = (listaDocs || DOCENTES).filter(n => !INATIVOS_SET.has(String(n || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toUpperCase().trim())).sort((a, b) => a.localeCompare(b, 'pt-BR'));`
  );

  // 15. Optional sandbox preview overrides (forceOpen, target semestre)
  if (options.semestreAlvo) {
    html = html.replace(
      'const PERIODO = getPeriodo();',
      `const PERIODO = ${JSON.stringify(options.semestreAlvo)};`
    );
  }
  if (options.forceOpen) {
    html = html.replace(
      "const PRAZO_ENCERRADO = PERIODO.split('.')[1] === '1' ? !PRAZO_SEMESTRE1_ABERTO : !PRAZO_SEMESTRE2_ABERTO;",
      'const PRAZO_ENCERRADO = false;'
    );
  }

  return html;
}
