import type { DocenteUnificado } from './types';

export const DOMINIOS_EMAIL_ACEITOS = ['uff.br', 'id.uff.br'];
export const CARGOS_SEM_CHEFIA = ['', 'Não exercendo cargo'];
export const CARGOS_PRO_REITORIA = [
  'Na Proad (Administração)',
  'Na Proaes (Assuntos Estudantis)',
  'Na Proex (Extensão)',
  'Na Progepe (Gestão de Pessoas)',
  'Na Prograd (Graduação)',
  'Na Proppi (Pesquisa, Pós-graduação e Inovação)',
  'Na Proplan (Planejamento)'
];
export const CARGOS_COM_ESPECIFICACAO = [
  'Na Reitoria (Eleito ou Indicado para...)',
  'Outro Cargo UFF limitante de hora em Sala de Aula'
];
export const CARGO_FUNCAO_OPCOES = [
  'Pró-Reitor(a)',
  'Pró-Reitor(a) adjunto(a)',
  'Coordenador(a)',
  'Secretária(o) Administrativa(o)'
];
export const CARGOS_FORM_OPCOES = [
  'Não exercendo cargo',
  'Direção ESS',
  'Vice-Direção ESS',
  'Chefia de Departamento SSN',
  'Subchefia de Departamento SSN',
  'Coordenação de Curso ESS',
  'Subcoordenação de Curso ESS',
  'Coordenação de Estágio',
  'Coordenação de Extensão',
  'Coordenação de Pós-Graduação',
  'Vice-Coordenação de Pós-Graduação',
  ...CARGOS_PRO_REITORIA,
  ...CARGOS_COM_ESPECIFICACAO
];

export function formatCargoCompleto(cargo?: string, cargoFuncao?: string, cargoOutro?: string): string {
  const c = String(cargo || '').trim();
  if (!c) return 'Não exercendo cargo';
  if (CARGOS_PRO_REITORIA.includes(c) && cargoFuncao) {
    return `${c} — ${cargoFuncao}`;
  }
  if (CARGOS_COM_ESPECIFICACAO.includes(c) && cargoOutro) {
    return `${c} — ${cargoOutro}`;
  }
  return c;
}

export const APELIDOS_DOCENTES: Record<string, string> = {
  'ADRIANA RAMOS': 'Adriana Ramos',
  'ADRIANA SOARES DUTRA': 'Adriana Dutra',
  'ADRIANYCE ANGELICA SILVA DE SOUSA': 'Adrianyce Angélica',
  'ANA CAROLINA BRANDAO VAZQUEZ': 'Ana Carolina Vazquez',
  'ANA CRISTINA OLIVEIRA DE OLIVEIRA': 'Ana Cristina Oliveira',
  'ANA LIVIA ADRIANO': 'Ana Lívia Adriano',
  'ANA PAULA ORNELLAS MAURIEL': 'Ana Paula Mauriel',
  'ANDRE AUGUSTO PEREIRA BRANDAO': 'André Brandão',
  'ANDREA ARAUJO DO VALE': 'Andréa Vale',
  'ANGELA MAGALHAES VASCONCELOS': 'Ângela Vasconcelos',
  'ANTONIO CESAR PIMENTEL CALDEIRA': 'César Caldeira',
  'AUREA CRISTINA SANTOS DIAS': 'Áurea Dias',
  'CAMILA CARDUZ ROCHA': 'Camila Carduz',
  'DOUGLAS RIBEIRO BARBOZA': 'Douglas Barboza',
  'EBE CAMPINHA DOS SANTOS': 'Ebe Campinha',
  'EBLIN JOSEPH FARAGE': 'Eblin Farage',
  'ELIANE MARTINS DE SOUZA GUIMARAES': 'Eliane Guimarães',
  'EMILIE FAEDO DELLA GIUSTINA': 'Emilie Faedo',
  'ETHIENE DA PURIFICACAO DOS ANJOS SANTOS': 'Ethiene Santos',
  'FABIO DO NASCIMENTO SIMAS': 'Fábio Simas',
  'FRANCINE HELFREICH COUTINHO DOS SANTOS': 'Francine Helfreich',
  'FRANCISCO HENRIQUE DA COSTA ROZENDO': 'Henrique Rozendo',
  'GLEYCE FIGUEIREDO DE LIMA': 'Gleyce Figueiredo',
  'GUSTAVO FRANCA GOMES': 'Gustavo Gomes',
  'IVAN DUCATTI': 'Ivan Ducatti',
  'JACQUELINE ALINE BOTELHO LIMA': 'Jacqueline Botelho',
  'JACQUELINE ALINE BOTELHO LIMA BARBOZA': 'Jacqueline Botelho',
  'JANAINA ALBUQUERQUE DE CAMARGO': 'Janaína Camargo',
  'JAVIER BLANK': 'Javier Blank',
  'JOAO BOSCO HORA GOIS': 'João Bosco',
  'JULIA APARECIDA SOARES DE PAULA': 'Júlia de Paula',
  'JULIANO ZANCANELO REZENDE': 'Juliano Zancanelo',
  'JUSSARA FRANCISCA DE ASSIS DOS SANTOS': 'Jussara Assis',
  'KATIA REGINA DE SOUZA LIMA': 'Kátia Lima',
  'LARISSA DAHMER PEREIRA': 'Larissa Dahmer',
  'LENAURA DE VASCONCELOS COSTA LOBATO': 'Lenaura Lobato',
  'LENAUA DE VASCONCELOS COSTA LOBATO': 'Lenaura Lobato',
  'LETICIA BATISTA DA SILVA': 'Letícia Batista',
  'LUCI FARIA PINHEIRO': 'Luci Faria',
  'LUCIA MARIA DA SILVA SOARES': 'Lúcia Soares',
  'LUCILIA CARVALHO DA SILVA': 'Lucília Carvalho',
  'LUIZ MARCOS DE LIMA JORGE': 'Luiz Marcos',
  'LUZIA HELENA GALAXE DE LIMA': 'Luzia Galaxe',
  'LUZIA HELENA GALAXE DE LIMA TAVARES': 'Luzia Galaxe',
  'MARCO MARQUES PESTANA DE AGUIAR GUEDES': 'Marco Pestana',
  'MARIA CRISTINA PAULO RODRIGUES': 'Maria Cristina',
  'MONICA DE CASTRO MAIA SENNA': 'Mônica Senna',
  'PAULA DOS SANTOS KROPF': 'Paula Kropf',
  'PRISCILA KEIKO COSSUAL SAKURADA': 'Priscila Keiko',
  'ROBSON ROBERTO DA SILVA': 'Robson Roberto',
  'RODRIGO SILVA LIMA': 'Rodrigo Silva Lima',
  'SANDRA REGINA VAZ DA SILVA': 'Sandra Vaz',
  'SULAMITA BEZERRA DE LIMA': 'Sulamita Bezerra',
  'TATHIANA MEYRE DA SILVA GOMES': 'Tathiana Meyre',
  'TATIANA DAHMER PEREIRA': 'Tatiana Dahmer',
  'TATIANA RANGEL REIS': 'Tatiana Reis',
  'VALERIA ROSA BICUDO': 'Valéria Bicudo'
};

export function stripDiacritics(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function chaveNormalizada(input: unknown): string {
  return stripDiacritics(String(input ?? ''))
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function limparTexto(input: unknown, maxLen = 500): string {
  return String(input ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function escapeHtml(input: unknown): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const SIGLAS_PRESERVADAS_PT = new Set([
  'UFF', 'SSN', 'ESS', 'PROGRAD', 'PROEX', 'PROGEPE', 'PROPPI', 'PROAD', 'PROAES', 'PROPLAN',
  'PIBIC', 'PIBITI', 'PIBID', 'CAPES', 'CNPQ', 'FAPERJ', 'FIOCRUZ', 'UERJ', 'UFRJ', 'USP',
  'TCC', 'SAE', 'OTP', 'NETESS', 'UFFESPA', 'CRESS', 'SUAS', 'SUS', 'LOAS', 'ECA', 'HDMI',
  'AC', 'EV', 'OP', 'EX', 'PDF', 'LGPD', 'MEC', 'CEP', 'GT', 'ONG', 'ONGs', 'LGBTQIA',
  'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'IA', 'IIA', 'IIIA'
]);

const PREPOSICOES_PT = new Set([
  'a', 'o', 'e', 'as', 'os', 'ao', 'aos', 'à', 'às',
  'da', 'de', 'do', 'das', 'dos', 'em', 'na', 'no', 'nas', 'nos',
  'para', 'por', 'pela', 'pelo', 'pelas', 'pelos', 'com', 'sem', 'sob', 'sobre', 'entre', 'até',
  'ou', 'um', 'uma', 'uns', 'umas', 'c/', 's/'
]);

function looksAllCapsPt(str: string): boolean {
  const letters = str.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '');
  if (letters.length < 3) return false;
  const upperCount = (letters.match(/[A-ZÀ-ÖØ-Þ]/g) || []).length;
  return upperCount / letters.length >= 0.72;
}

function capitalizeWordPt(word: string, isFirstWord: boolean): string {
  if (!word) return '';
  const m = word.match(/^([^A-Za-zÀ-ÖØ-öø-ÿ0-9]*)(.+?)([^A-Za-zÀ-ÖØ-öø-ÿ0-9]*)$/);
  if (!m) return word;
  const [, pre, core, post] = m;
  const upperCore = core.toUpperCase();
  if (SIGLAS_PRESERVADAS_PT.has(upperCore)) {
    return `${pre}${upperCore === 'CNPQ' ? 'CNPq' : upperCore}${post}`;
  }
  const lowerCore = core.toLowerCase();
  if (!isFirstWord && PREPOSICOES_PT.has(lowerCore)) {
    return `${pre}${lowerCore}${post}`;
  }
  // Hyphenated or slash-separated compounds (e.g., Sócio-Ocupacionais, SSN/UFF, Teórico-Prática)
  for (const sep of ['-', '/'] as const) {
    if (lowerCore.includes(sep)) {
      const joined = lowerCore
        .split(sep)
        .map((part, idx) => {
          if (!part) return '';
          const up = part.toUpperCase();
          if (SIGLAS_PRESERVADAS_PT.has(up)) return up === 'CNPQ' ? 'CNPq' : up;
          if (idx > 0 && PREPOSICOES_PT.has(part)) return part;
          return part.charAt(0).toUpperCase() + part.slice(1);
        })
        .join(sep);
      return `${pre}${joined}${post}`;
    }
  }
  return `${pre}${lowerCore.charAt(0).toUpperCase() + lowerCore.slice(1)}${post}`;
}

/**
 * Normalizes ALL-CAPS Portuguese free-text responses (titles, research lines, suggestions, themes)
 * into readable PT-BR casing while preserving academic acronyms and keeping prepositions lowercase.
 * Mixed-case strings supplied by the user are gently tidied without mangling intentional casing.
 */
export function formatarTextoPadraoPt(input: unknown, maxLen = 600): string {
  const clean = limparTexto(input, maxLen);
  if (!clean) return '';
  if (!looksAllCapsPt(clean)) {
    // Preserve deliberate mixed casing while normalizing isolated ALL-CAPS acronyms/prepositions only if full-sentence uppercase
    return clean;
  }
  const tokens = clean.split(/(\s+)/);
  let seenWord = false;
  let afterSentenceBreak = true;
  return tokens
    .map(tok => {
      if (!tok || /^\s+$/.test(tok)) return tok;
      const out = capitalizeWordPt(tok, !seenWord || afterSentenceBreak);
      seenWord = true;
      afterSentenceBreak = /[.!?;:\n]$/.test(tok);
      return out;
    })
    .join('')
    .trim();
}

/**
 * Formats proper names or discipline/project titles into standard PT-BR title case
 * (always normalizing ALL-CAPS inputs, keeping prepositions lowercase and siglas preserved).
 */
export function formatarNomeProprioPt(input: unknown, maxLen = 200): string {
  const clean = limparTexto(input, maxLen);
  if (!clean) return '';
  const shouldNormalize = looksAllCapsPt(clean) || clean === clean.toLowerCase();
  if (!shouldNormalize) return clean;
  const tokens = clean.split(/(\s+)/);
  let first = true;
  return tokens
    .map(tok => {
      if (!tok || /^\s+$/.test(tok)) return tok;
      const out = capitalizeWordPt(tok, first);
      first = false;
      return out;
    })
    .join('')
    .trim();
}

/**
 * Neutralizes spreadsheet/CSV formula injection (CWE-1236)
 * Any cell beginning with =, +, -, @, \t or \r is prefixed with an apostrophe before quoting.
 */
export function sanitizeCsvCell(value: unknown): string {
  const raw = String(value ?? '').replace(/\r?\n/g, ' ');
  const safe = /^[=+\-@\t\r]/.test(raw) ? "'" + raw : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Canonical discipline code converter across Project 1 (SSN00298) and Project 2 (298)
 */
export function toCodCurto(cod: string): string {
  const clean = String(cod || '').trim().toUpperCase();
  if (!clean) return '';
  if (clean === 'DISPENSADO' || clean === 'EV' || clean === 'PLEN' || clean === 'ESPAV') return clean;
  const m = clean.match(/^SSN0*(\d+)$/i);
  if (m) return m[1];
  if (/^\d+$/.test(clean)) return String(parseInt(clean, 10));
  return clean;
}

export function toCodCompleto(cod: string): string {
  const clean = String(cod || '').trim().toUpperCase();
  if (!clean) return '';
  if (clean === 'DISPENSADO' || clean === 'EV' || clean === 'PLEN' || clean === 'ESPAV') return clean;
  if (/^\d+$/.test(clean)) return 'SSN' + clean.padStart(5, '0');
  const m = clean.match(/^SSN0*(\d+)$/i);
  if (m) return 'SSN' + m[1].padStart(5, '0');
  return clean;
}

export const DISCIPLINAS_OCULTAS_TCC = new Set(['SSN00303', 'SSN00304', 'SSN00305']);

/**
 * Checks whether a discipline code is one of the hidden TCC supervision codes
 * (SSN00303, SSN00304, SSN00305). Never pass classroom numbers here.
 */
export function isDisciplinaOcultaTcc(codigo: string): boolean {
  const clean = String(codigo || '').trim().toUpperCase();
  if (!clean) return false;
  return DISCIPLINAS_OCULTAS_TCC.has(toCodCompleto(clean));
}

/**
 * Generates UFF-compliant class codes for Optativas (never 'OP' / 'OP1'):
 * - Regular docente: canonical initial + digit (e.g. A1..A9, B3...), spilling to unused letters when exhausted.
 * - Substituto: starts with 'S' (S1..S9, S0).
 * - Excess / overflow: starts with 'X' (X1..X99).
 */
export function gerarCodigoTurmaOptativa(
  docenteNome: string,
  docentes: DocenteUnificado[],
  existingGrade: Array<{ cod: string; turma: string; per?: string }> = [],
  codDisciplina?: string
): string {
  const targetCod = codDisciplina ? toCodCurto(codDisciplina) : '';
  const usedSameCod = new Set(
    existingGrade
      .filter(g => !targetCod || toCodCurto(g.cod) === targetCod)
      .map(g => String(g.turma || '').trim().toUpperCase())
      .filter(Boolean)
  );
  const usedGlobalOp = new Set(
    existingGrade
      .filter(
        g =>
          String(g.per || '').toUpperCase() === 'OP' ||
          !targetCod ||
          toCodCurto(g.cod) === targetCod
      )
      .map(g => String(g.turma || '').trim().toUpperCase())
      .filter(Boolean)
  );
  const isTaken = (code: string) => usedSameCod.has(code) || usedGlobalOp.has(code);

  const canon = encontrarDocenteCanonico(docenteNome, docentes);
  const isSubstituto =
    canon?.tipo === 'Substituto' || /\bsubstitut/i.test(String(docenteNome || ''));
  const baseName = stripDiacritics(canon?.nome || docenteNome || '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
  const initialLetter = isSubstituto ? 'S' : baseName[0] || 'A';

  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
  for (const d of digits) {
    const code = `${initialLetter}${d}`;
    if (!isTaken(code)) return code;
  }

  if (!isSubstituto) {
    const fallbackLetters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
      .split('')
      .filter(l => l !== initialLetter && l !== 'S' && l !== 'X');
    for (const l of fallbackLetters) {
      for (const d of digits) {
        const code = `${l}${d}`;
        if (!isTaken(code)) return code;
      }
    }
  }

  for (let i = 1; i <= 99; i++) {
    const code = `X${i}`;
    if (!isTaken(code)) return code;
  }
  return 'X1';
}

export function parsePtBrDate(s: string): Date | null {
  const raw = String(s || '').trim();
  const m = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(year, month - 1, day);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function normSemestre(v: unknown): string {
  if (!v) return '';
  const s = String(v).trim().replace(',', '.');
  let m = s.match(/^(\d{4})\s*[.\-/]\s*([12])/);
  if (m) return `${m[1]}.${m[2]}`;
  m = s.match(/^([12])\s*[.\-/]\s*(\d{4})/);
  if (m) return `${m[2]}.${m[1]}`;
  m = s.match(/^(\d{4})\s*([12])$/);
  if (m) return `${m[1]}.${m[2]}`;
  return '';
}

export function emailInstitucionalValido(email: string): boolean {
  const em = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return false;
  const dom = em.split('@')[1];
  return DOMINIOS_EMAIL_ACEITOS.some(d => dom === d || dom.endsWith('.' + d));
}

export function nomeTokens(s: string): string[] {
  const stop = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);
  return stripDiacritics(String(s || '').replace(/\s*[·(].*$/, ''))
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 2 && !stop.has(w));
}

export function similaridadeNomes(a: string, b: string): number {
  const ta = new Set(nomeTokens(a));
  const tb = new Set(nomeTokens(b));
  const m = Math.max(ta.size, tb.size);
  if (!m) return 0;
  let inter = 0;
  ta.forEach(t => {
    if (tb.has(t)) inter++;
  });
  return inter / m;
}

/**
 * Matches a faculty name across both projects (full name, nickname, minor typos)
 */
export function encontrarDocenteCanonico(
  busca: string,
  docentes: DocenteUnificado[]
): DocenteUnificado | null {
  const limpo = String(busca || '')
    .replace(/\s*\(substituto\/a\)\s*$/i, '')
    .replace(/\s*[·(].*$/, '')
    .trim();
  if (!limpo) return null;

  const k = chaveNormalizada(limpo);
  if (!k) return null;

  // 1. Exact canonical or nickname match
  for (const d of docentes) {
    if (chaveNormalizada(d.nome) === k || chaveNormalizada(d.apelido) === k) {
      return d;
    }
  }

  // 2. All query tokens included in canonical name tokens
  const qTokens = nomeTokens(limpo);
  if (qTokens.length > 0) {
    const tokenMatch = docentes.find(d => {
      const dTokens = new Set(nomeTokens(d.nome));
      const aTokens = new Set(nomeTokens(d.apelido));
      return qTokens.every(qt => dTokens.has(qt) || aTokens.has(qt));
    });
    if (tokenMatch) return tokenMatch;
  }

  // 3. Similarity fallback
  let melhor: DocenteUnificado | null = null;
  let m1 = 0;
  let m2 = 0;
  for (const d of docentes) {
    const score = Math.max(similaridadeNomes(limpo, d.nome), similaridadeNomes(limpo, d.apelido));
    if (score > m1) {
      m2 = m1;
      m1 = score;
      melhor = d;
    } else if (score > m2) {
      m2 = score;
    }
  }
  return melhor && m1 >= 0.55 && m1 - m2 >= 0.08 ? melhor : null;
}

export function getApelidoDocente(nome: string): string {
  const normUpper = stripDiacritics(nome)
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return APELIDOS_DOCENTES[normUpper] || nome;
}

/**
 * Deep PII stripper: Guarantees sensitive server-only columns (SIAPE, Email, CRESS) never leak
 * into public JSON/CSV exports or client tables.
 */
const CAMPOS_SENSIVEIS_RE = /^(siape|substitutosiape|email|e-mail|cress|cressrj|datavalidacao)$/i;

export function redactSensitiveFields<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map(item => redactSensitiveFields(item)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      const keyNorm = stripDiacritics(k).replace(/[^a-zA-Z0-9]/g, '');
      if (CAMPOS_SENSIVEIS_RE.test(keyNorm)) continue;
      out[k] = redactSensitiveFields(v);
    }
    return out as T;
  }
  return input;
}

/**
 * Progressive chunk helper to prevent main-thread blocking on large lists
 */
export function sliceProgressive<T>(items: T[], limit: number): { visible: T[]; hasMore: boolean; remaining: number } {
  const safeLimit = Math.max(1, limit);
  return {
    visible: items.slice(0, safeLimit),
    hasMore: items.length > safeLimit,
    remaining: Math.max(0, items.length - safeLimit)
  };
}

const ptBRCollator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });

/**
 * Natural pt-BR alphabetical and numeric sorter shared across UI tables and A4 prints
 */
export function sortRecords<T>(
  items: T[],
  accessor: (item: T) => string | number | boolean | undefined | null,
  dir: 'asc' | 'desc' = 'asc'
): T[] {
  const factor = dir === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => {
    const va = accessor(a);
    const vb = accessor(b);
    if (va == null && vb == null) return 0;
    if (va == null || va === '') return 1;
    if (vb == null || vb === '') return -1;
    if (typeof va === 'number' && typeof vb === 'number') {
      return (va - vb) * factor;
    }
    if (typeof va === 'boolean' && typeof vb === 'boolean') {
      return ((va === vb ? 0 : va ? -1 : 1) as number) * factor;
    }
    return ptBRCollator.compare(String(va), String(vb)) * factor;
  });
}

